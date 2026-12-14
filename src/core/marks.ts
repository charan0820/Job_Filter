import {
  clean,
  markLabels,
  type CandidateProfile,
  type Evidence,
  type FilterResult,
  type MarkLevel,
} from "./model";

interface Cutoff {
  level: MarkLevel;
  minimum: number;
  strict: boolean;
}

function parseCutoffs(raw: string): Cutoff[] | null | undefined {
  const text = raw
    .replace(
      /\b(?:(?:class(?:es)?|grades?)\s+)?x\s*(?:,|\/|and|&)\s*xii\b/g,
      "class10 and class12",
    )
    .replace(
      /\b(?:class(?:es)?|grades?)\s+10\s*(?:,|\/|and|&)\s*12\b/g,
      "class10 and class12",
    )
    .replace(
      /\b(?:(?:class|grade|std\.?|standard)\s*(?:10(?:th)?|x)|10th|ssc|sslc)\b/g,
      "class10",
    )
    .replace(
      /\b(?:(?:class|grade|std\.?|standard)\s*(?:12(?:th)?|xii)|12th|hsc)\b/g,
      "class12",
    )
    .replace(
      /\b(?:undergraduation|undergraduate degree|bachelor['’]?s degree|ug)\b/g,
      "graduation",
    )
    .replace(/\bpercent\b/g, "%");
  if (
    !text.includes("%") ||
    !/\b(?:class10|class12|graduation|academics?|marks)\b/.test(text)
  )
    return;
  const body = text
    .replace(
      /^(?:academic (?:criteria|requirements|marks)|eligibility|marks|minimum marks)\s*:\s*/,
      "",
    )
    .replace(/\b(?:or above|and above|or more|and higher|or higher)\b/g, "")
    .replace(
      /\b(?:minimum|min|at least|aggregate|percentage|marks|of)\b\.?/g,
      " ",
    )
    .replace(/>=|≥/g, " ")
    .replace(/%\s*\+/g, "%")
    .replace(/\s+/g, " ")
    .trim();
  if (/\b(?:or|cgpa|gpa|equivalent|respectively)\b/.test(body)) return null;
  const parts =
    (body.match(/%/g)?.length ?? 0) > 1
      ? body.split(/\s*(?:,\s*(?:and\s+)?|\band\b|&)\s*/)
      : [body];
  const cutoffs: Cutoff[] = [];
  for (const part of parts) {
    const score = /(?:(above|more than|>)\s*)?(\d{1,3}(?:\.\d+)?)\s*%/.exec(
      part,
    );
    if (!score || Number(score[2]) > 100) return null;
    const stages =
      score.index === 0
        ? part
            .slice(score[0].length)
            .trim()
            .replace(/^(?:in|across|at)\s+/, "")
        : part
            .slice(0, score.index)
            .trim()
            .replace(/[:–-]$/, "")
            .trim();
    if (score.index && score.index + score[0].length !== part.length)
      return null;
    const levels = stages.split(/\s*(?:,\s*(?:and\s+)?|\band\b|&|\/)\s*/);
    for (const level of levels) {
      if (!Object.hasOwn(markLabels, level)) return null;
      cutoffs.push({
        level: level as MarkLevel,
        minimum: Number(score[2]),
        strict: !!score[1],
      });
    }
  }
  return cutoffs;
}

export function marksResults(
  p: CandidateProfile,
  lines: { text: string; e: Evidence }[],
): FilterResult[] {
  const filter = "marks";
  const mode = p.modes.marks;
  if (mode === "ignored")
    return [
      {
        filter,
        mode,
        status: "not_applicable",
        reasonCode: "FILTER_IGNORED",
        explanation: "Ignored in your profile.",
        evidence: [],
      },
    ];
  const findings: {
    cutoffs: Cutoff[] | null;
    preferred: boolean;
    evidence: Evidence[];
  }[] = [];
  let heading: Evidence | undefined;
  for (const { text, e } of lines) {
    if (!["description", "education", "qualifications"].includes(e.field))
      continue;
    if (
      heading &&
      (heading.source !== e.source ||
        heading.path !== e.path ||
        heading.field !== e.field)
    )
      heading = undefined;
    for (const raw of text.split(/[\r\n;]+/)) {
      const line = clean(raw)
        .replace(/^[-*•]\s*/, "")
        .replace(/[.!]$/, "");
      if (
        /^(?:preferred qualifications|desired qualifications|nice to have):?$/.test(
          line,
        )
      ) {
        heading = e;
        continue;
      }
      if (
        /^[a-z ]+:$|^(?:requirements|minimum qualifications|required qualifications|eligibility)$/.test(
          line,
        )
      ) {
        heading = undefined;
        continue;
      }
      const preferred =
        (!!heading || /\b(?:preferred|desirable|optional)\b/.test(line)) &&
        !/\b(?:required|mandatory|must)\b/.test(line);
      const body = line
        .replace(/^(?:required|mandatory|preferred|optional)\s*:\s*/, "")
        .replace(
          /\s+(?:(?:is|are) )?(?:required|mandatory|preferred|desirable|optional)$/,
          "",
        );
      const cutoffs = parseCutoffs(body);
      if (cutoffs !== undefined)
        findings.push({
          cutoffs,
          preferred,
          evidence: preferred && heading ? [heading, e] : [e],
        });
    }
  }
  if (!findings.length)
    return [
      {
        filter,
        mode,
        status: "unknown",
        reasonCode: "MARKS_MISSING",
        explanation: "No academic percentage cutoff was identified.",
        evidence: [],
      },
    ];
  const results: FilterResult[] = [];
  for (const preferred of [false, true]) {
    const group = findings.filter((item) => item.preferred === preferred);
    if (!group.length) continue;
    const byLevel = new Map<MarkLevel, Cutoff>();
    const conflicts = new Set<MarkLevel>();
    let unclear = false;
    for (const { cutoffs } of group) {
      if (!cutoffs) {
        unclear = true;
        continue;
      }
      for (const cutoff of cutoffs) {
        const prior = byLevel.get(cutoff.level);
        if (
          prior &&
          (prior.minimum !== cutoff.minimum || prior.strict !== cutoff.strict)
        )
          conflicts.add(cutoff.level);
        byLevel.set(cutoff.level, cutoff);
      }
    }
    const details: string[] = [];
    let failed = false;
    for (const [level, { minimum, strict }] of byLevel) {
      const score = p.marks[level];
      if (conflicts.has(level)) {
        details.push(markLabels[level] + " has conflicting cutoffs.");
        unclear = true;
        continue;
      }
      if (score === null) unclear = true;
      else if (strict ? score <= minimum : score < minimum) failed = true;
      details.push(
        markLabels[level] +
          " · " +
          (score === null ? "score missing" : score + "%") +
          " · " +
          (strict ? "above " : "minimum ") +
          minimum +
          "%.",
      );
    }
    if (group.some((item) => !item.cutoffs))
      details.push(
        "Verify how the employer applies the percentage requirement.",
      );
    results.push({
      filter,
      mode: preferred ? "preferred" : mode,
      status: failed ? "fail" : unclear ? "unknown" : "pass",
      reasonCode: failed
        ? "MARKS_BELOW_MINIMUM"
        : unclear
          ? "MARKS_UNCLEAR"
          : "MARKS_MATCH",
      explanation: details.join(" "),
      evidence: [...new Set(group.flatMap((item) => item.evidence))],
    });
  }
  return results;
}
