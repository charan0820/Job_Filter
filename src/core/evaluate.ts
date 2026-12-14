import {
  clean,
  eligibilityFilters,
  filters,
  plainRecord,
  type CandidateProfile,
  type Evidence,
  type EvaluationResult,
  type Field,
  type Filter,
  type FilterResult,
  type NormalizedListing,
  type Status,
} from "./model";
import { mentions, escapePattern } from "./skills";
import { readableDescription } from "../extraction";
import { experienceResults } from "./experience";
import { eligibilityResults } from "./academics";
import { countryNames } from "./countries";
import { minimumPay } from "./minimum-pay";
import { workAuthorization } from "./work-authorization";
import { certificationResults } from "./certifications";
import { marksResults } from "./marks";
import { screenSafety } from "./safety";

interface Claim {
  e: Evidence;
  text: string;
}
export function claims(listing: NormalizedListing): Claim[] {
  const result: Claim[] = [];
  function include(e: Evidence) {
    if (e.field !== "description") {
      result.push({ e, text: e.excerpt.trim() });
      return;
    }
    const html = e.source === "json_ld" && /<[^>]+>/.test(e.excerpt);
    const description = html ? readableDescription(e.excerpt) : e.excerpt;
    for (const line of description.split(/[\r\n;]+|(?<=[.!?])\s+(?=[A-Z])/u)) {
      if (line.trim())
        result.push({
          text: line.trim(),
          e: {
            ...e,
            excerpt: e.excerpt.includes(line.trim()) ? line.trim() : e.excerpt,
          },
        });
    }
  }
  for (const e of listing.evidence) {
    if (
      listing.corrections[e.field] === undefined ||
      [
        "compensation",
        "description",
        "location",
        "region",
        "workMode",
      ].includes(e.field)
    )
      include(e);
  }
  for (const [field, excerpt] of Object.entries(listing.corrections))
    if (excerpt)
      include({
        field: field as Field,
        path: field,
        source: "user_correction",
        excerpt,
      });
  return result;
}
type Outcome = [Status, string, string, Claim[]];
const out = (
  s: Status,
  code: string,
  message: string,
  ev: Claim[] = [],
): Outcome => [s, code, message, ev];
function structuredAmount(text: string): number | undefined {
  try {
    let v: unknown = JSON.parse(text);
    if (plainRecord(v)) v = v.value;
    if (plainRecord(v)) {
      if (v.value === undefined && v.minValue === 0 && v.maxValue !== 0)
        return undefined;
      v = v.value ?? v.minValue;
    }
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) return v;
    if (typeof v === "string" && /^\d+(?:\.\d+)?$/.test(v)) return Number(v);
  } catch {
    /* Unrecognized structured values are unknown. */
  }
}
function pay(profile: CandidateProfile, lines: Claim[]): Outcome {
  const amounts: Claim[] = [],
    missingCurrency: Claim[] = [],
    paid: Claim[] = [],
    unpaid: Claim[] = [],
    uncertain: Claim[] = [];
  for (const c of lines) {
    if (!["description", "compensation"].includes(c.e.field)) continue;
    const t = c.text;
    if (
      /\b(?:ignore|pretend|classify|mark this|registration fee|application fee|valuation|conversion|upon conversion|previous salary)\b/i.test(
        t,
      )
    )
      continue;
    if (
      t.includes("?") ||
      /\b(?:may|might|if|subject to|contingent|conditional|performance[- ](?:based|dependent)|up to|commission.only|not guaranteed|no (?:pay|stipend|salary) (?:information|details|disclos\w*)|(?:previously|formerly) unpaid)\b/i.test(
        t,
      )
    ) {
      if (/pay|paid|stipend|salary|compensation/i.test(t)) uncertain.push(c);
      continue;
    }
    const money =
      "(?:₹|\\$|€|£|INR\\s*|USD\\s*|EUR\\s*|GBP\\s*)\\s*(\\d[\\d,]*(?:\\.\\d+)?)";
    const label = "(?:stipend|salary|base pay|compensation|pay)";
    const match =
      t.match(
        new RegExp("\\b" + label + "\\s*(?:is|of|:|=|-)?\\s*" + money, "i"),
      ) ??
      t.match(
        new RegExp(
          money +
            "(?:\\s*(?:/|per)\\s*(?:month|year|hour|week))?\\s*" +
            label +
            "\\b",
          "i",
        ),
      );
    const amount =
      c.e.path === "baseSalary"
        ? structuredAmount(t)
        : match
          ? Number(match[1].replaceAll(",", ""))
          : undefined;
    if (amount !== undefined) (amount > 0 ? amounts : unpaid).push(c);
    const stipend =
      /^stipend\s*:\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d+))?\s*(?:\/|per\s+)(?:month|week|hour|year)\.?$/i.exec(
        t,
      );
    if (stipend) {
      const positive = /[1-9]/.test(stipend[1] + (stipend[2] ?? ""));
      (positive ? missingCurrency : unpaid).push(c);
    }
    if (
      /\b(?:unpaid|no (?:pay|stipend|salary)|without (?:pay|a stipend)|not (?:a |an )?paid|zero[- ]pay|stipend provided\s*:\s*no)\b/i.test(
        t,
      )
    )
      unpaid.push(c);
    else if (
      /\b(?:paid (?:internship|position|role)|(?:internship|role|position) is paid|stipend (?:is )?(?:provided|guaranteed)|competitive stipend)\b/i.test(
        t,
      ) ||
      (/^paid$/i.test(t) && c.e.field === "compensation")
    )
      paid.push(c);
  }
  if (
    unpaid.length &&
    (amounts.length || paid.length || missingCurrency.length)
  )
    return out(
      "unknown",
      "PAY_CONFLICTING",
      "The listing makes both paid and unpaid claims.",
      [...unpaid, ...paid, ...amounts, ...missingCurrency],
    );
  if (profile.compensation === "minimum" && profile.minimumPay) {
    const result = minimumPay(profile.minimumPay, lines);
    if (!unpaid.length) return result;
    if (
      result[0] === "pass" ||
      unpaid.some((c) =>
        /^(?:salary|stipend|pay|compensation).*0\s*[-–—]/i.test(c.text),
      )
    )
      return out(
        "unknown",
        "PAY_CONFLICTING",
        "Verify the guaranteed pay before relying on this amount.",
        [...unpaid, ...result[3]],
      );
  }
  if (unpaid.length)
    return out(
      "fail",
      "PAY_EXPLICITLY_UNPAID",
      "The role explicitly offers zero pay or unpaid work.",
      unpaid,
    );
  if (amounts.length)
    return out(
      "pass",
      "PAY_AMOUNT_DISCLOSED",
      "Positive compensation is disclosed for this role.",
      amounts,
    );
  if (missingCurrency.length && profile.compensation === "amount_required")
    return out(
      "unknown",
      "PAY_CURRENCY_UNSPECIFIED",
      "The stipend has a figure and pay period. Its currency is unspecified.",
      missingCurrency,
    );
  paid.push(...missingCurrency);
  if (paid.length)
    return profile.compensation === "must_be_paid"
      ? out("pass", "PAY_CONFIRMED", "The listing confirms pay.", paid)
      : out(
          "unknown",
          "PAY_AMOUNT_MISSING",
          "Pay is confirmed, but the amount is missing.",
          paid,
        );
  return out(
    "unknown",
    "PAY_INFORMATION_MISSING",
    uncertain.length
      ? "The wording does not confirm current compensation."
      : "No explicit role compensation was identified.",
    uncertain,
  );
}
function modes(lines: Claim[]) {
  const found: { value: string; c: Claim }[] = [];
  for (const c of lines) {
    if (c.e.field !== "workMode" && c.e.field !== "description") continue;
    const t = clean(c.text);
    const re =
      c.e.field === "workMode"
        ? /\b(telecommute|remote|hybrid|on[- ]site)\b/g
        : /\b(remote|hybrid|on[- ]site)(?=\s+(?:role|work arrangement|position|within|only|job|internship)\b)|(?:work mode|work arrangement)\s*:\s*(remote|hybrid|on[- ]site)\b/g;
    if (
      /\b(?:may|might|future|temporarily|occasionally|not|never)\b/.test(t) ||
      t.includes("?")
    )
      continue;
    for (const m of t.matchAll(re)) {
      const v = m[1] ?? m[2];
      found.push({
        value: v === "telecommute" ? "remote" : v.replace("on site", "on-site"),
        c,
      });
    }
  }
  return found;
}
function location(p: CandidateProfile, lines: Claim[]): Outcome {
  const cities: { v: string; c: Claim }[] = [];
  const coarse: Claim[] = [];
  const regions: Claim[] = [];
  const assignments = new Set<string>();
  const accepted = p.location.map(clean);
  let unresolvedAlternative = false;
  const countryName = (v: string) =>
    countryNames.has(v) || countryNames.has(v.replace(/\band\b/g, "&"));
  for (const c of lines) {
    const match = c.text.match(
      /^(?:work location|location|assigned location|assignment (?:may be|is)|possible (?:assignments|locations))\s*:?\s+(.+)$/i,
    );
    const text =
      c.e.field === "location"
        ? c.text
        : c.e.field === "description"
          ? match?.[1]
          : undefined;
    if (!text) continue;
    const countryField = /\.addressCountry(?:\.name)?$/.test(c.e.path);
    const whole = clean(text.replace(/[.!]$/, ""));
    assignments.add(whole);
    const groups = whole.split(/\s*\bor\b\s*/);
    for (const group of groups) {
      const district =
        /^([^,]+\b(?:division|district)),\s*[^,]+,\s*india$/.exec(group);
      if (district) {
        if (accepted.includes(district[1]) || accepted.includes(group))
          cities.push({ v: accepted.includes(group) ? group : district[1], c });
        else regions.push(c);
        continue;
      }
      const tokens =
        countryField || countryName(group)
          ? [group]
          : group.split(/\s*(?:,|\band\b)\s*/);
      let hasCity = false,
        hasCountry = false;
      for (const v of tokens.filter(Boolean)) {
        if ((countryField || countryName(v)) && !accepted.includes(v)) {
          coarse.push(c);
          hasCountry = true;
        } else {
          cities.push({ v, c });
          hasCity = true;
        }
      }
      if (hasCountry && !hasCity && groups.length > 1)
        unresolvedAlternative = true;
      if (
        hasCountry &&
        hasCity &&
        /^(?:assignment may be|possible (?:assignments|locations))\b/i.test(
          c.text,
        )
      )
        unresolvedAlternative = true;
    }
  }
  const hits = cities.filter((entry) => accepted.includes(entry.v));
  const evidence = [...new Set([...cities.map((entry) => entry.c), ...coarse])];
  if (regions.length)
    return out(
      "unknown",
      "LOCATION_REGION_ONLY",
      "The posting names a district or division. Verify the assignment city.",
      [...new Set([...regions, ...evidence])],
    );
  // Distinct structured addresses are alternative assignments. A country
  // qualifier on the same explicit city is just supporting context.
  const separateCountryAssignment = coarse.some(
    (c) =>
      c.e.path.startsWith("jobLocation[") &&
      cities.some(
        (city) => city.c.e.path.startsWith("jobLocation[") && city.c !== c,
      ),
  );
  if (
    coarse.length &&
    (!cities.length || unresolvedAlternative || separateCountryAssignment)
  )
    return out(
      "unknown",
      "LOCATION_COUNTRY_ONLY",
      "A country is given for at least one possible assignment. Its city still needs verification.",
      evidence,
    );
  if (cities.length && hits.length === cities.length)
    return out(
      "pass",
      "LOCATION_CONFIRMED",
      "All stated assignments meet your location requirement.",
      evidence,
    );
  if (hits.length)
    return out(
      "unknown",
      "LOCATION_ASSIGNMENT_AMBIGUOUS",
      "Only some stated locations meet your requirement.",
      evidence,
    );
  if (
    new Set(cities.map((x) => x.v)).size > 1 &&
    assignments.size > 1 &&
    cities.some((x) => x.c.e.field === "description")
  )
    return out(
      "unknown",
      "LOCATION_CONFLICT",
      "The stated assignment locations disagree.",
      evidence,
    );
  const mode = modes(lines);
  const restrictions = lines.filter(
    (c) =>
      c.e.field === "region" || /\bremote (?:within|only|in)\b/i.test(c.text),
  );
  if (mode.some((m) => m.value === "remote") && p.remoteAnywhere) {
    if (
      !restrictions.length &&
      mode.every((m) => m.value === "remote") &&
      !cities.length &&
      lines.some((c) =>
        /\b(?:worldwide|work from anywhere|globally remote)\b/i.test(c.text),
      )
    )
      return out(
        "pass",
        "LOCATION_REMOTE_ACCEPTED",
        "Your profile accepts explicitly worldwide remote work.",
        mode.map((m) => m.c),
      );
    return out(
      "unknown",
      "LOCATION_REMOTE_RESTRICTION",
      "Verify your eligibility for the stated remote arrangement.",
      [...restrictions, ...evidence, ...mode.map((m) => m.c)],
    );
  }
  // Only an explicit unqualified place name can establish a different assignment.
  if (
    cities.length &&
    cities.every(
      (x) =>
        /^[\p{L}][\p{L} .'-]*$/u.test(x.v) &&
        !/\b(?:or|possible|depending|near|tbd|office|remote|multiple|various|negotiable|flexible|unknown|anywhere|not|unspecified|undisclosed|worldwide|pending|determined|confirmed|hybrid|to be announced)\b/.test(
          x.v,
        ),
    )
  )
    return out(
      "fail",
      "LOCATION_OUTSIDE_REQUIREMENT",
      "The stated assignment is outside your accepted locations.",
      evidence,
    );
  return out(
    "unknown",
    "LOCATION_INFORMATION_MISSING",
    "An accepted assignment could not be confirmed.",
    [...evidence, ...restrictions],
  );
}
const roleAliases: Record<string, string[]> = {
  backend: ["backend", "back-end", "back end"],
  "full-stack": ["full stack", "fullstack", "full-stack"],
  "applied ml": ["applied ml", "applied machine learning"],
  sales: ["sales"],
  marketing: ["marketing"],
};
function role(
  p: CandidateProfile,
  key: "target" | "excluded",
  lines: Claim[],
): Outcome {
  const candidates = lines.filter(
    (c) =>
      c.e.field === "title" ||
      (c.e.field === "description" &&
        /^(?:(?:job )?title|role|primary responsibility)\s*:/i.test(c.text)),
  );
  const matches = (c: Claim, term: string) =>
    new RegExp(
      "(?:^|[^\\p{L}\\p{N}])" + escapePattern(term) + "(?:$|[^\\p{L}\\p{N}])",
      "iu",
    ).test(c.text.split(/\s[—–|]\s|[,;]/)[0]);
  const hits = candidates.filter((c) =>
    p[key].some((term) => {
      const category = clean(term);
      const aliases = Object.hasOwn(roleAliases, category)
        ? roleAliases[category]
        : [term];
      return aliases.some((alias) => matches(c, alias));
    }),
  );
  const known = candidates.filter((c) =>
    Object.values(roleAliases)
      .flat()
      .some((t) => matches(c, t)),
  );
  if (hits.length && known.some((c) => !hits.includes(c)))
    return out(
      "unknown",
      "ROLE_CONFLICT",
      "The stated roles disagree. Verify the primary role.",
      [...new Set([...hits, ...known])],
    );
  if (hits.length)
    return key === "target"
      ? out(
          "pass",
          "ROLE_TARGET_MATCH",
          "The role matches a target title or category.",
          hits,
        )
      : out(
          "fail",
          "ROLE_EXCLUDED",
          "The role matches an explicit exclusion.",
          hits,
        );
  if (known.length)
    return key === "target"
      ? out(
          "fail",
          "ROLE_TARGET_DIFFERENT",
          "A different recognized role is disclosed.",
          known,
        )
      : out(
          "pass",
          "ROLE_EXCLUSION_CLEAR",
          "The recognized role is outside your exclusions.",
          known,
        );
  return out(
    "unknown",
    "ROLE_CLASSIFICATION_UNKNOWN",
    "The role could not be classified reliably.",
    candidates,
  );
}
function isEligibility(
  key: Filter,
): key is (typeof eligibilityFilters)[number] {
  return eligibilityFilters.some((k) => k === key);
}
function assess(
  p: CandidateProfile,
  key: Exclude<
    Filter,
    | "experience"
    | "certifications"
    | "marks"
    | (typeof eligibilityFilters)[number]
  >,
  lines: Claim[],
): Outcome {
  if (p.modes[key] === "ignored")
    return out("not_applicable", "FILTER_IGNORED", "Ignored in your profile.");
  if (key === "compensation") return pay(p, lines);
  if (key === "authorization") return workAuthorization(p.authorization, lines);
  if (key === "location") return location(p, lines);
  if (key === "target" || key === "excluded") return role(p, key, lines);
  if (key === "workMode") {
    const items = modes(lines),
      values = new Set(items.map((i) => i.value)),
      ev = items.map((i) => i.c);
    if (values.size !== 1)
      return out(
        "unknown",
        values.size ? "WORK_MODE_CONFLICT" : "WORK_MODE_UNKNOWN",
        "A single work arrangement could not be confirmed.",
        ev,
      );
    const ok = p.workMode.includes(items[0].value);
    return out(
      ok ? "pass" : "fail",
      ok ? "WORK_MODE_CONFIRMED" : "WORK_MODE_OUTSIDE",
      "The stated arrangement is " + items[0].value + ".",
      ev,
    );
  }
  const ev = lines.filter(
    (c) => c.e.field === "employment" || /^employment type\s*:/i.test(c.text),
  );
  const normalize = (s: string) =>
    clean(s)
      .replace(/^employment type\s*:\s*/, "")
      .replace(/[_-]/g, " ")
      .replace(/^(full|part) time employee$/, "$1 time")
      .replace(/^intern$/, "internship");
  const prose = lines.filter(
    (c) => c.e.field === "description" || c.e.field === "employment",
  );
  const statedFullTime = prose.filter((c) =>
    /^(?:this (?:role|position) is|this is|initially|currently|starts? as|begins? as)\s+(?:(?:a|an|paid)\s+)*full[- ]time contract\b/i.test(
      c.text,
    ),
  );
  const values = ev.map((c) => normalize(c.text));
  if (statedFullTime.length) {
    values.push("full time contract");
    ev.push(...statedFullTime);
  }
  const accepted = p.employment.map(normalize);
  const internshipTitle = lines.find(
    (c) =>
      c.e.field === "title" &&
      c.e.source === "lever_feed" &&
      /\b(?:intern|internship)\b/i.test(c.text),
  );
  if (
    internshipTitle &&
    ev.every((c) => c.e.source === "lever_feed") &&
    values.every((v) => ["full time", "part time", "internship"].includes(v))
  ) {
    const intern = accepted.includes("internship");
    return out(
      intern ? "pass" : "unknown",
      intern ? "EMPLOYMENT_MATCH" : "EMPLOYMENT_UNKNOWN",
      intern
        ? "The position title identifies an internship."
        : "The title identifies an internship. Verify whether the listed hours meet your employment requirement.",
      [internshipTitle, ...ev],
    );
  }
  const hits = values.filter(
    (v) =>
      accepted.includes(v) ||
      (v === "full time contract" &&
        accepted.some((a) => a === "full time" || a === "contract")),
  );
  const contract = prose.filter((c) =>
    /\b(?:initial(?:ly)?|starts? as|begins? as|starting as)\b[^.!?;]{0,40}\bcontract\b/i.test(
      c.text,
    ),
  );
  const conversion = prose.filter((c) =>
    /\b(?:convert(?:s|ing)?|conversion|transition|potential|possibility|opportunity)\b[^.!?;]{0,50}\bfull[- ]time\b|\bfull[- ]time\s+(?:conversion|transition)\b/i.test(
      c.text,
    ),
  );
  const explicitFullTimeContract = values.includes("full time contract");
  if (
    !explicitFullTimeContract &&
    values.some((v) => /\bfull time\b/.test(v)) &&
    contract.length &&
    conversion.length
  )
    return out(
      "unknown",
      "EMPLOYMENT_CONVERSION_CONFLICT",
      "The listing describes an initial contract and possible future full-time employment. Verify the current terms.",
      [...ev, ...contract, ...conversion],
    );
  if (
    !hits.length &&
    accepted.some((a) => a === "full time" || a === "part time") &&
    values.some((v) => v === "contract")
  )
    return out(
      "unknown",
      "EMPLOYMENT_UNKNOWN",
      "Contract status alone does not specify the working hours.",
      ev,
    );
  if (!values.length || (hits.length > 0 && hits.length < values.length))
    return out(
      "unknown",
      "EMPLOYMENT_UNKNOWN",
      "Employment type requires verification.",
      ev,
    );
  return out(
    hits.length ? "pass" : "fail",
    hits.length ? "EMPLOYMENT_MATCH" : "EMPLOYMENT_DIFFERENT",
    "The listing discloses its employment type.",
    ev,
  );
}
export function evaluate(
  p: CandidateProfile,
  listing: NormalizedListing,
): EvaluationResult {
  const lines = claims(listing);
  const results = filters.flatMap((filter): FilterResult[] => {
    if (filter === "experience") return experienceResults(p, listing);
    if (filter === "certifications") return certificationResults(p, lines);
    if (filter === "marks") return marksResults(p, lines);
    if (isEligibility(filter)) return eligibilityResults(p, filter, lines);
    const [status, reasonCode, explanation, used] = assess(p, filter, lines);
    const evidence = [...new Set(used.map((c) => c.e))];
    return [
      {
        filter,
        mode: p.modes[filter],
        status,
        reasonCode,
        explanation,
        evidence,
      },
    ];
  });
  const hardFilters = results.filter((r) => r.mode === "required"),
    preferences = results.filter((r) => r.mode === "preferred");
  const verdict = hardFilters.some((r) => r.status === "fail")
    ? "incompatible"
    : hardFilters.some((r) => r.status === "unknown")
      ? "needs_verification"
      : hardFilters.length
        ? "meets_requirements"
        : "no_requirements_configured";
  const skillLines = lines.filter((c) =>
    ["description", "skills", "qualifications", "title"].includes(c.e.field),
  );
  const skills = mentions(
    skillLines.map((c) => c.e),
    p.skills,
    skillLines.map((c) => c.text),
  );
  const mine = new Set(p.skills.map(clean));
  return {
    verdict,
    safety: screenSafety(listing),
    hardFilters,
    preferences,
    results,
    technicalFit: {
      matched: skills.filter((s) => mine.has(clean(s.name))),
      unrecorded: skills.filter((s) => !mine.has(clean(s.name))),
    },
  };
}
