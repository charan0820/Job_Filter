import {
  clean,
  type academicFilters,
  type CandidateProfile,
  type Evidence,
  type FilterResult,
} from "./model";

type Key = (typeof academicFilters)[number];
type Claim = { text: string; e: Evidence };
type Finding = { pass: boolean; detail: string };
const degreeNames: Record<string, string> = {
  bacheloroftechnology: "btech",
  bachelorofengineering: "be",
  bachelorofscience: "bsc",
  bachelorofcomputerapplications: "bca",
  bachelorofcommerce: "bcom",
  bachelorofarts: "ba",
  masteroftechnology: "mtech",
  masterofengineering: "me",
  masterofscience: "msc",
  masterofcomputerapplications: "mca",
  masterofbusinessadministration: "mba",
};
function credential(s: string) {
  const id = clean(s).replace(/[.\s’']/g, "");
  return Object.hasOwn(degreeNames, id) ? degreeNames[id] : id;
}
const bachelors = ["btech", "be", "bsc", "bca", "bcom", "ba", "bba", "bs"];
const masters = ["mtech", "me", "msc", "mca", "mba", "ma", "ms"];
function degree(
  text: string,
  p: CandidateProfile,
  structured: boolean,
): Finding | null | undefined {
  const label =
    /^(?:eligible degrees?|degrees?|education(?:al qualification)?|qualifications?|eligibility)\s*:\s*/;
  const body = text.replace(label, "").replace(/^(?:a |an )/, "");
  const options = body.split(/\s*(?:,|\/|\bor\b)\s*/).map(credential);
  const known = [
    ...bachelors,
    ...masters,
    "phd",
    "diploma",
    "bachelorsdegree",
    "mastersdegree",
    "anygraduate",
    "anydegree",
  ];
  const explicit =
    label.test(text) ||
    structured ||
    /^[bm]\.[eas]$/.test(body) ||
    /\b(?:degree|b\.?tech|m\.?tech|mca|bca|mba|b\.?sc|m\.?sc)\b/.test(text);
  if (
    !explicit &&
    !options.some(
      (id) =>
        known.includes(id) &&
        !["be", "me", "ma", "ms", "ba", "bs"].includes(id),
    )
  )
    return;
  if (
    /\b(?:cgpa|batch|graduation year)\b/.test(text) &&
    !/\b(?:degree|b\.?tech|m\.?tech|mca|bca|mba|b\.?sc|m\.?sc)\b/.test(text)
  )
    return;
  const mine = p.degree.map(credential);
  if (!options.every((id) => known.includes(id))) return null;
  const pass = options.some(
    (id) =>
      mine.includes(id) ||
      (id === "bachelorsdegree" && mine.some((v) => bachelors.includes(v))) ||
      (id === "mastersdegree" && mine.some((v) => masters.includes(v))) ||
      (["anygraduate", "anydegree"].includes(id) &&
        mine.some((v) => [...bachelors, ...masters, "phd"].includes(v))),
  );
  if (
    !pass &&
    (!mine.every((id) => known.includes(id)) ||
      options.some((id) => id.endsWith("degree") || id === "anygraduate") ||
      mine.some((id) => id.endsWith("degree")))
  )
    return null;
  return {
    pass,
    detail:
      "Your degrees (" +
      p.degree.join(", ") +
      ") " +
      (pass ? "match" : "do not match") +
      " the listed options (" +
      body +
      ").",
  };
}
function check(
  key: Key,
  text: string,
  p: CandidateProfile,
  structured: boolean,
): Finding | null | undefined {
  if (key === "degree") return degree(text, p, structured);
  if (key === "graduationYear") {
    if (
      !/\b(?:batches|batch|graduation year|year of (?:passing|graduation)|graduating (?:in|class)|class of)\b/.test(
        text,
      )
    )
      return;
    const years = text
      .replace(
        /^(?:eligible )?(?:batches|batch|graduation year|year of (?:passing|graduation)|graduating (?:in|class)|class of)\s*(?:of|:)?\s*/,
        "",
      )
      .replace(/\s+(?:batches|batch|graduates)$/, "");
    if (
      !/^(?:19|20)\d{2}(?:\s*(?:-|–|to|,|\/|or|and)\s*(?:19|20)\d{2})*$/.test(
        years,
      )
    )
      return null;
    const values = years.match(/\d{4}/g)!.map(Number);
    const range = /-|–|to/.test(years);
    if (range && (values.length !== 2 || values[0] > values[1])) return null;
    const y = p.graduationYear!;
    return {
      pass: range ? y >= values[0] && y <= values[1] : values.includes(y),
      detail:
        "Your graduation year is " +
        y +
        ". Eligible batches are " +
        years +
        ".",
    };
  }
  if (!/\bcgpa\b/.test(text)) return;
  const match =
    /^(?:(?:minimum|min\.?|at least)\s+)?cgpa\s*:?\s*(?:of\s+)?(?:(?:minimum|min\.?|at least|>=|≥)\s*)?(\d{1,2}(?:\.\d+)?)(?:\s*(?:\/|out of)\s*10)?(?:\s*(?:\+|or above|and above))?$/.exec(
      text,
    ) ??
    /^(?:(?:minimum|at least)\s+)?(\d{1,2}(?:\.\d+)?)(?:\/10)?\+?\s+cgpa$/.exec(
      text,
    );
  if (!match || Number(match[1]) > 10) return null;
  const min = Number(match[1]);
  if (min <= 4 && !/(?:\/|out of)\s*10\b/.test(text)) return null;
  return {
    pass: p.cgpa! >= min,
    detail: "Your CGPA is " + p.cgpa + "/10. The minimum is " + min + "/10.",
  };
}

export function academicResults(
  p: CandidateProfile,
  filter: Key,
  lines: Claim[],
): FilterResult[] {
  const mode = p.modes[filter];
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
  const found: { optional: boolean; result: Finding | null; e: Evidence }[] =
    [];
  let preferred = false,
    previous: Evidence | undefined;
  for (const { text, e } of lines) {
    if (!["description", "education", "qualifications"].includes(e.field))
      continue;
    if (
      e.field !== previous?.field ||
      e.source !== previous.source ||
      e.path !== previous.path
    )
      preferred = false;
    previous = e;
    for (const raw of text.split(/[\r\n;]+/)) {
      const line = clean(raw)
        .replace(/^[-*•]\s*/, "")
        .replace(/[.;]$/, "");
      if (
        /^(?:preferred qualifications|nice to have|desired qualifications|requirements|minimum qualifications|required qualifications|qualifications|eligibility|education):?$/.test(
          line,
        )
      ) {
        preferred = /^(preferred|nice|desired)/.test(line);
        continue;
      }
      if (/^[a-z ]+:$/.test(line)) {
        preferred = false;
        continue;
      }
      const optional =
        (preferred ||
          /\b(?:preferred|desirable|optional|nice to have)\b/.test(line)) &&
        !/\b(?:required|mandatory|must)\b/.test(line);
      const body = line
        .replace(/^(?:preferred|required|mandatory|optional)\s*:?\s+/, "")
        .replace(
          /\s+(?:is )?(?:preferred|required|mandatory|optional|only)$/,
          "",
        );
      const result = check(filter, body, p, e.field === "education");
      if (result !== undefined)
        found.push({
          optional,
          result,
          e: { ...e, excerpt: raw.trim() || e.excerpt },
        });
    }
  }
  const name = {
    degree: "degree",
    graduationYear: "graduation year",
    cgpa: "CGPA",
  }[filter];
  if (!found.length)
    return [
      {
        filter,
        mode,
        status: "unknown",
        reasonCode: "ACADEMIC_MISSING",
        explanation: "No explicit " + name + " requirement was identified.",
        evidence: [],
      },
    ];
  return [false, true].flatMap((optional): FilterResult[] => {
    const group = found.filter((f) => f.optional === optional);
    if (!group.length) return [];
    const first = group[0].result;
    const conflict = group.some((g) => g.result?.pass !== first?.pass);
    const result = conflict ? null : first;
    return [
      {
        filter,
        mode: optional ? "preferred" : mode,
        status: result ? (result.pass ? "pass" : "fail") : "unknown",
        reasonCode: conflict
          ? "ACADEMIC_CONFLICT"
          : !result
            ? "ACADEMIC_UNCLEAR"
            : result.pass
              ? "ACADEMIC_MATCH"
              : "ACADEMIC_OUTSIDE",
        explanation:
          result?.detail ??
          "Verify the " +
            name +
            " criterion. The listing is ambiguous or uses an unsupported format.",
        evidence: group.map((g) => g.e),
      },
    ];
  });
}
