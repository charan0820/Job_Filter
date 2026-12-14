import {
  clean,
  type CandidateProfile,
  type Evidence,
  type FilterResult,
  type Status,
} from "./model";

const aliases = new Map([
  ["project management professional", "pmp"],
  ["certified information systems security professional", "cissp"],
  ["cisco certified network associate", "ccna"],
  ["certified scrum master", "csm"],
  ["certified scrummaster", "csm"],
  ["certified kubernetes administrator", "cka"],
]);
function credential(name: string) {
  const key = clean(name)
    .replace(/®|™/g, "")
    .replace(/[–—]/g, "-")
    .replace(/\s*-\s*/g, "-")
    .replace(/^(?:an? )?(?:(?:active|valid|current) )?/, "")
    .replace(/\s+certifications?$/, "");
  const expanded = /^(.+?)\s*\((\w+)\)$/.exec(key);
  if (expanded && aliases.get(expanded[1]) === expanded[2]) return expanded[2];
  return aliases.get(key) ?? key;
}
const abbreviations = new Set(aliases.values());
const required = /\b(?:required|mandatory|must|essential|minimum)\b/i;
const preferred = /\b(?:preferred|desirable|optional|nice to have|a plus)\b/i;
const header =
  /^(?:(required|mandatory|preferred|optional) )?certifications?(?: (required|preferred|mandatory))?\s*:\s*(.*)$/i;
const ambiguous =
  /\b(?:equivalent|similar|related|within|obtain|pursuing|eligible|any|one of|such as|either|unless|except|not)\b|\/|\?/i;

export function certificationResults(
  p: CandidateProfile,
  lines: { text: string; e: Evidence }[],
): FilterResult[] {
  const mode = p.modes.certifications;
  const filter = "certifications";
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
  const held = new Set(p.certifications.map(credential));
  const results: FilterResult[] = [];
  let heading: Evidence | undefined;
  for (const { text, e } of lines) {
    if (!["description", "qualifications", "education"].includes(e.field))
      continue;
    if (
      heading &&
      (heading.path !== e.path ||
        heading.source !== e.source ||
        heading.field !== e.field)
    )
      heading = undefined;
    for (const raw of text.split(/[\r\n;]+/)) {
      const line = raw
        .trim()
        .replace(/^[-*•]\s*/, "")
        .replace(/\bpreferred,? (?:but )?not required\b/i, "preferred")
        .replace(/[.!]$/, "");
      if (!line) continue;
      const match = header.exec(line);
      const evidence = {
        ...e,
        excerpt: e.excerpt.includes(raw.trim()) ? raw.trim() : e.excerpt,
      };
      if (
        (match && !match[3]) ||
        /^(?:required|preferred|minimum) qualifications:?$/i.test(line)
      ) {
        heading = evidence;
        continue;
      }
      if (/^[\w ]+:/.test(line)) {
        heading = undefined;
        if (!match && !/^(?:required|preferred|mandatory):/i.test(line))
          continue;
      }
      const body = match ? match[3] : line;
      const explicit = required.test(line) || preferred.test(line);
      const context = !match && heading ? heading : undefined;
      const label = explicit || !context ? line : context.excerpt;
      const optional = preferred.test(label) && !required.test(label);
      const none =
        /^(?:no certifications? (?:is |are )?required|certifications? (?:is |are )?not required)$/i.test(
          line,
        );
      const names = body
        .replace(
          /^(?:candidates? |applicants? |you )?must (?:hold|have|possess) /i,
          "",
        )
        .replace(/^(?:required|preferred|mandatory)\s*:\s*/i, "")
        .replace(
          /\s+(?:(?:is|are) )?(?:required|mandatory|preferred|desirable|optional|essential|a plus|nice to have)$/i,
          "",
        );
      const terms = names.split(/\s*,\s*|\s+(?:and|or)\s+/i).map(credential);
      const known = terms.some(
        (term) => held.has(term) || abbreviations.has(term),
      );
      if (
        context &&
        !known &&
        !/certifi(?:ed|cation)/i.test(line) &&
        /^(?:we |you |the |this |[0-9]+ |responsibilities|benefits|about |skills\b)/i.test(
          line,
        )
      ) {
        heading = undefined;
        continue;
      }
      const labeled = !!match || (!!context && header.test(context.excerpt));
      if (
        !none &&
        !labeled &&
        !(known || /\b(?:certified|certifications?)\b/i.test(line))
      )
        continue;
      const alternatives = /\bor\b/i.test(names);
      const unclear =
        ambiguous.test(line) ||
        (alternatives && /,|\band\b/i.test(names)) ||
        required.test(names) ||
        preferred.test(names) ||
        /^(?:be |have |hold |must |certified in |certified as )/i.test(names) ||
        (!known &&
          !labeled &&
          !/\b(?:certified|certifications?)\b/i.test(names)) ||
        (required.test(line) && preferred.test(line)) ||
        (!required.test(label) && !optional) ||
        terms.some(
          (term) =>
            !term ||
            /^(?:certification|certificate|certifications|none|certified|professional|relevant|industry)$/.test(
              term,
            ),
        );
      let status: Status = "unknown";
      if (none) status = "pass";
      else if (!unclear) {
        const matches = alternatives
          ? terms.some((term) => held.has(term))
          : terms.every((term) => held.has(term));
        if (matches) status = "pass";
        else if (p.certificationsComplete) status = "fail";
      }
      const explanation = none
        ? "The listing explicitly waives certification requirements."
        : status === "pass"
          ? "Your profile covers " + names + "."
          : status === "fail"
            ? "Your confirmed list does not cover " + names + "."
            : unclear
              ? "Verify the credential name, alternatives and timing with the employer."
              : "Check your profile for " +
                names +
                " and confirm your certification list.";
      results.push({
        filter,
        mode: optional ? "preferred" : mode,
        status,
        reasonCode: "CERTIFICATIONS_" + status.toUpperCase(),
        explanation,
        evidence: context ? [context, evidence] : [evidence],
      });
    }
  }
  if (!results.length)
    return [
      {
        filter,
        mode,
        status: "unknown",
        reasonCode: "CERTIFICATIONS_MISSING",
        explanation: "No explicit certification requirement was identified.",
        evidence: [],
      },
    ];
  return results;
}
