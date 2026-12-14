import { countryNames } from "./countries";
import {
  clean,
  type CandidateProfile,
  type Evidence,
  type Status,
} from "./model";
import { escapePattern } from "./skills";

type Claim = { text: string; e: Evidence };
type Outcome = [Status, string, string, Claim[]];
const aliases = new Map([
  ["us", "united states"],
  ["u.s", "united states"],
  ["usa", "united states"],
  ["u.s.a", "united states"],
  ["united states of america", "united states"],
  ["u.k", "united kingdom"],
  ["uk", "united kingdom"],
  ["united kingdom of great britain and northern ireland", "united kingdom"],
  ["uae", "united arab emirates"],
]);
function countryKey(value: string) {
  const name = clean(value);
  return aliases.get(name) ?? name;
}
const countries = new RegExp(
  "\\b(?:" +
    [...countryNames]
      .sort((a, b) => b.length - a.length)
      .map(escapePattern)
      .join("|") +
    ")\\b",
  "gi",
);
const relevant =
  /\b(?:authori[sz](?:ed|ation) to work|work authori[sz]ation|right to work|eligible to work|work permit|sponsor(?:ship|ing|ed|s)?|citizens? only|citizenship required|permanent residents? only)\b/i;
const restricted =
  /\b(?:without (?:the need for )?(?:any )?(?:employer |visa )?sponsorship|no (?:visa |work visa |employer |immigration )?sponsorship|(?:cannot|can't|unable to|will not|do not|does not|won't) (?:offer |provide )?(?:visa )?sponsor(?:ship)?|(?:visa )?sponsorship (?:is |will be )?(?:not (?:available|provided|offered|supported)|unavailable))\b/i;
const available =
  /\b(?:(?<!no )visa sponsorship (?:is )?(?:available|provided|offered)|(?:we |company )(?:will |can )?(?:provide|offer) (?:work )?visa sponsorship|we (?:will |can )?sponsor (?:work )?visas?)\b/i;
const required =
  /\b(?:must (?:already |currently )?(?:be (?:legally )?(?:authori[sz]ed|eligible) to work|have (?:the )?(?:legal )?(?:right to work|work authori[sz]ation|a valid work permit))|(?:work authori[sz]ation|right to work|work permit)(?: in [\w .]+)? (?:is )?required)\b/i;
const uncertain =
  /\b(?:h-?1b|opt|cpt|f-?1|j-?1|permanent residents?|citizens?|may|might|case.by.case|depending|unless|exceptions?|preferred|optional|if|only|select(?:ed)?|subject to|limited to|not required|no (?:visa )?sponsorship (?:is )?(?:needed|required)|citizenship|citizens? only|permanent residents? only)\b|\?/i;

export function workAuthorization(
  profile: CandidateProfile["authorization"],
  lines: Claim[],
): Outcome {
  const policies = lines.filter(
    ({ e, text }) =>
      (e.field === "description" || e.field === "qualifications") &&
      relevant.test(text) &&
      !/\b(?:sponsor(?:ing)? (?:an? |the )?(?:events?|conferences?|meetups?|hackathons?)|(?:event|conference|meetup|hackathon) sponsorship)\b/i.test(
        text,
      ),
  );
  if (!policies.length)
    return [
      "unknown",
      "AUTHORIZATION_MISSING",
      "The listing gives no clear work authorization policy.",
      [],
    ];
  const evidence = [...policies];
  const places = new Set<string>();
  for (const claim of [
    ...policies,
    ...lines.filter(({ e }) => e.field === "location" || e.field === "region"),
  ]) {
    for (const [name] of claim.text.matchAll(countries)) {
      // Lowercase "us" is usually a pronoun.
      if (name === "us") continue;
      places.add(countryKey(name));
      if (!evidence.includes(claim)) evidence.push(claim);
    }
  }
  if (places.size !== 1 || !places.has(countryKey(profile.country)))
    return [
      "unknown",
      "AUTHORIZATION_COUNTRY",
      "Verify the country of work against your authorization profile.",
      evidence,
    ];
  const denies = policies.some((c) => restricted.test(c.text));
  const offers = policies.some((c) => available.test(c.text));
  const needsAuth = policies.some((c) => required.test(c.text));
  if (
    (denies && offers) ||
    policies.some(
      ({ text }) =>
        uncertain.test(text) ||
        !(restricted.test(text) || available.test(text) || required.test(text)),
    )
  )
    return [
      "unknown",
      "AUTHORIZATION_UNCLEAR",
      "Verify the employer’s conditions for work authorization and sponsorship.",
      evidence,
    ];
  if (denies && profile.status !== "independent")
    return [
      "fail",
      "SPONSORSHIP_UNAVAILABLE",
      "You need sponsorship and the employer excludes it.",
      evidence,
    ];
  if (
    needsAuth &&
    profile.status === "now" &&
    policies.some((c) => /\b(already|currently)\b/i.test(c.text))
  )
    return [
      "fail",
      "AUTHORIZATION_REQUIRED",
      "The employer requires existing work authorization. You need sponsorship to start.",
      evidence,
    ];
  if (profile.status === "independent")
    return [
      "pass",
      "AUTHORIZATION_CONFIRMED",
      "You reported authorization to work without sponsorship in the stated country.",
      evidence,
    ];
  if (offers && !(needsAuth && profile.status === "now"))
    return [
      "pass",
      "SPONSORSHIP_AVAILABLE",
      "The employer explicitly offers visa sponsorship in the stated country.",
      evidence,
    ];
  return [
    "unknown",
    "SPONSORSHIP_UNCONFIRMED",
    "Confirm that sponsorship is available when you need it.",
    evidence,
  ];
}
