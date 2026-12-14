import { readableDescription } from "../extraction";
import { clean } from "./model";
import type {
  CandidateProfile,
  Evidence,
  FilterResult,
  NormalizedListing,
} from "./model";

interface Requirement {
  skill?: string;
  months: number | null;
  upperMonths?: number;
  independentScoped?: boolean;
  preferred: boolean;
  evidence: Evidence;
}

const words = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
];
const quantity = "(?:\\d+(?:\\.\\d+)?|" + words.join("|") + ")";
const duration = new RegExp(
  "^(" + quantity + ")\\s*(\\+)?\\s*(years?|yrs?|months?)\\b(.*)$",
  "i",
);
const optional =
  /\b(?:preferred|desired|desirable|nice[- ]to[- ]have|a plus|optional)\b/i;
const sections =
  /^(preferred (?:qualifications|requirements|experience)|desired qualifications|nice[- ]to[- ]haves?|(?:minimum |mandatory )?requirements|required qualifications|minimum qualifications|qualifications|experience requirements|(?:professional |total |required |minimum )?experience)\s*:?\s*$/i;

function parseLine(
  line: string,
  field: boolean,
  section: string,
  skills: Map<string, string>,
): number | { skill: string; months: number } | null | undefined {
  const text = line
    .toLowerCase()
    .replace(/\byears? of exp\.?$/i, (match) =>
      match.replace(/exp\.?$/i, "experience"),
    )
    .replace(/\bpreferred\s*,?\s*(?:but\s+)?not required\b/g, "preferred")
    .replace(/^[-•*\s]+/, "")
    .replace(/[.!;:]$/, "")
    .trim();
  if (
    /^(?:no (?:prior |professional |work )*experience (?:is )?(?:needed|required|necessary)|(?:prior |work |professional )?experience (?:is )?not required)$/.test(
      text,
    )
  )
    return 0;
  const candidate = text
    .replace(
      /^(?:(?:professional |work |preferred |minimum )?experience(?: requirements?| required)?|preferred qualifications|required qualifications|preferred|required|minimum qualifications)\s*:\s*/,
      "",
    )
    .replace(
      /^(?:(?:this|the) (?:role|position) requires|requires?|we require|(?:you |candidates )?must have|you should have)\s+/,
      "",
    )
    .replace(/^(?:at least|a minimum of|minimum(?: of)?)\s+/, "");
  const prefix = /^(.+?)(?: experience)?\s*:\s*(.+)$/.exec(candidate);
  const scoped = prefix ? skills.get(clean(prefix[1])) : undefined;
  const match = duration.exec(scoped && prefix ? prefix[2] : candidate);
  const relevant =
    field ||
    /\bexperience\b/.test(text) ||
    (!!section && /\b(?:years?|months?)\b/.test(text));
  if (!match) {
    if (field) return null;
    if (/^(?:our (?:team|company)|we have)\b/.test(text)) return undefined;
    return relevant && /\b(?:years?|months?|required|must)\b/.test(text)
      ? null
      : undefined;
  }
  const tail = match[4].trim();
  const count = words.includes(match[1])
    ? words.indexOf(match[1])
    : Number(match[1]);
  const months = count * (match[3].startsWith("month") ? 1 : 12);
  const sectionSkill =
    section && !sections.test(section)
      ? skills.get(clean(section.replace(/\s+experience\s*:$/i, "")))
      : undefined;
  const subject = tail
    .replace(
      /\s*(?:(?:is|are) )?(?:required|preferred|desired|necessary|minimum|a plus|optional)$/,
      "",
    )
    .trim();
  const specific =
    /^(?:(?:of )?(?:hands-on |professional )?experience (?:in|with|using)|of|in|with|using)\s+(.+?)(?: experience)?$/.exec(
      subject,
    );
  if (specific && !scoped && (!section || sections.test(section))) {
    const skill = skills.get(clean(specific[1]));
    if (skill && !/\b(?:or|and|unless|equivalent|experience)\b/i.test(skill))
      return { skill, months };
  }
  if ((scoped || sectionSkill) && (!subject || subject === "of experience"))
    return { skill: scoped ?? sectionSkill!, months };
  if (
    !relevant &&
    !/\b(?:required|preferred|minimum)$/.test(tail) &&
    !/^(?:of|in|with)\s/.test(tail)
  )
    return undefined;
  // Compare only unqualified totals. Domain-specific, alternative and range
  // expressions need information that a single career total cannot establish.
  if (
    !/^(?:(?:of\s+)?(?:(?:total|overall|professional|work|prior|working)\s+)*experience)?\s*(?:(?:is |are )?(?:required|preferred|desired|necessary|minimum|a plus|optional))?$/.test(
      tail,
    )
  )
    return null;
  return months;
}

export function experienceResults(
  p: CandidateProfile,
  listing: NormalizedListing,
): FilterResult[] {
  const mode = p.modes.experience;
  const base = { filter: "experience" as const, mode };
  if (mode === "ignored")
    return [
      {
        ...base,
        status: "not_applicable",
        reasonCode: "FILTER_IGNORED",
        explanation: "Ignored in your profile.",
        evidence: [],
      },
    ];
  const requirements: Requirement[] = [];
  const skills = new Map(p.skills.map((skill) => [clean(skill), skill]));
  const source = listing.evidence.slice();
  for (const field of [
    "description",
    "experience",
    "qualifications",
  ] as const) {
    const excerpt = listing.corrections[field];
    if (excerpt)
      source.push({ source: "user_correction", field, path: field, excerpt });
  }
  for (const e of source) {
    if (!["description", "experience", "qualifications"].includes(e.field))
      continue;
    if (
      e.source === "json_ld" &&
      e.field === "experience" &&
      e.path.endsWith(".monthsOfExperience")
    ) {
      requirements.push({
        months: Number(e.excerpt),
        preferred: false,
        evidence: e,
      });
      continue;
    }
    const text =
      e.source === "json_ld" ? readableDescription(e.excerpt) : e.excerpt;
    let section = "";
    for (const raw of text.split(/[\r\n;]+|(?<=[.!?])\s+(?=[A-Z0-9])/u)) {
      const line = raw.trim();
      if (!line) continue;
      const advertised =
        /^Advertised experience range:\s*(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)\s*years?$/i.exec(
          line,
        );
      if (advertised) {
        const min = Number(advertised[1]) * 12;
        const max = Number(advertised[2]) * 12;
        requirements.push({
          months: min <= max ? min : null,
          upperMonths: max,
          preferred: false,
          evidence: { ...e, excerpt: line },
        });
        continue;
      }
      if (sections.test(line)) {
        section = line;
        continue;
      }
      if (/^[\w /+#.-]+:$/.test(line)) {
        section = /\bexperience\b/i.test(line) ? line : "";
        continue;
      }
      const continuation =
        requirements.length > 0 && /^(?:or\b|alternatively\b)/i.test(line);
      if (continuation) {
        const prior = requirements[requirements.length - 1];
        if (prior.skill) {
          prior.months = null;
          prior.skill = undefined;
        }
      }
      const parsed = continuation
        ? null
        : parseLine(line, e.field === "experience", section, skills);
      if (parsed === undefined) continue;
      const inherited =
        optional.test(section) && !/\b(?:required|must)\b/i.test(line);
      const preferred = inherited || optional.test(line);
      // A mixed required/preferred clause cannot safely be demoted to a preference.
      const mixed =
        preferred &&
        /\brequired\b/i.test(line.replace(/\bnot required\b/gi, "")) &&
        optional.test(line);
      const scopedSection = section !== "" && !sections.test(section);
      const specific =
        !mixed && parsed !== null && typeof parsed === "object"
          ? parsed
          : undefined;
      requirements.push({
        skill: specific?.skill,
        months:
          specific?.months ??
          (!mixed && !scopedSection && typeof parsed === "number"
            ? parsed
            : null),
        independentScoped:
          !mixed &&
          !continuation &&
          !/\b(?:or|instead|equivalent|unless|may|might|if|suffice|waived|not)\b/i.test(
            line,
          ) &&
          (scopedSection ||
            /\b(?:years?|months?)\s+(?:of|in|with|as)\s+\w/i.test(line)),
        preferred: preferred && !mixed,
        evidence: {
          ...e,
          excerpt:
            !inherited && !scopedSection && e.excerpt.includes(line)
              ? line
              : e.excerpt,
        },
      });
    }
  }
  if (!requirements.length)
    return [
      {
        ...base,
        status: "unknown",
        reasonCode: "EXPERIENCE_MISSING",
        explanation: "No explicit experience minimum was identified.",
        evidence: [],
      },
    ];
  const results: FilterResult[] = [];
  for (const preferred of [false, true]) {
    const tier = requirements.filter((r) => r.preferred === preferred);
    const group = tier.filter((r) => !r.skill);
    for (const skill of new Set(tier.map((r) => r.skill))) {
      if (!skill) continue;
      const scoped = tier.filter((r) => r.skill === skill);
      const years = p.skillExperience.find(
        (item) => clean(item.skill) === clean(skill),
      )?.years;
      const minimum = scoped[0].months!;
      const conflict = scoped.some((item) => item.months !== minimum);
      const meets = years !== undefined && years * 12 >= minimum;
      const unknown = years === undefined || conflict;
      results.push({
        ...base,
        mode: preferred ? "preferred" : mode,
        status: unknown ? "unknown" : meets ? "pass" : "fail",
        reasonCode: conflict
          ? "SKILL_EXPERIENCE_CONFLICT"
          : years === undefined
            ? "SKILL_EXPERIENCE_UNKNOWN"
            : meets
              ? "SKILL_EXPERIENCE_MET"
              : "SKILL_EXPERIENCE_BELOW_MINIMUM",
        explanation: conflict
          ? "Verify the conflicting experience minimums for " + skill + "."
          : "The listing " +
            (preferred ? "prefers " : "requires ") +
            minimum +
            (minimum === 1 ? " month" : " months") +
            " of " +
            skill +
            " experience. " +
            (years === undefined
              ? "Enter years for " + skill + " under Skills."
              : "Your profile records " +
                years +
                (years === 1 ? " year." : " years.")),
        evidence: scoped.map((item) => item.evidence),
      });
    }
    if (!group.length) continue;
    const evidence = group.map((r) => r.evidence);
    const common = {
      ...base,
      mode: preferred ? ("preferred" as const) : mode,
      evidence,
    };
    const thresholds = new Set(
      group.map((r) => r.months).filter((n) => n !== null),
    );
    const [months] = thresholds;
    const unresolved = group.filter((r) => r.months === null);
    const missedIndependentMinimum =
      months !== undefined &&
      p.experienceYears !== null &&
      p.experienceYears * 12 < months &&
      unresolved.every((r) => r.independentScoped);
    if (thresholds.size > 1)
      results.push({
        ...common,
        status: "unknown",
        reasonCode: "EXPERIENCE_CONFLICT",
        explanation:
          "The listing gives different experience minimums. Verify which applies.",
      });
    else if (
      months === undefined ||
      (unresolved.length > 0 && !missedIndependentMinimum) ||
      p.experienceYears === null
    )
      results.push({
        ...common,
        status: "unknown",
        reasonCode: "EXPERIENCE_UNVERIFIED",
        explanation:
          "Total career experience alone cannot verify the stated experience criterion.",
      });
    else if (
      group.some(
        (r) =>
          r.upperMonths !== undefined &&
          p.experienceYears! * 12 > r.upperMonths,
      )
    ) {
      results.push({
        ...common,
        status: "unknown",
        reasonCode: "EXPERIENCE_ABOVE_RANGE",
        explanation:
          "Your experience exceeds the advertised range. Verify whether the employer accepts more experienced applicants.",
      });
    } else {
      const meets = p.experienceYears * 12 >= months;
      results.push({
        ...common,
        status: meets ? "pass" : "fail",
        reasonCode: meets
          ? "EXPERIENCE_MEETS_MINIMUM"
          : "EXPERIENCE_BELOW_MINIMUM",
        explanation:
          "Your profile records " +
          p.experienceYears +
          " years. The listing " +
          (preferred ? "prefers " : "requires ") +
          (months % 12 === 0
            ? months / 12 + (months === 12 ? " year" : " years")
            : months + (months === 1 ? " month" : " months")) +
          " of experience.",
      });
    }
  }
  return results;
}
