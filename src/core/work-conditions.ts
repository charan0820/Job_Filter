import { clean, type CandidateProfile, type Shift } from "./model";

const agreementName =
  /\b(?:(?:(?:service|training|employment) )?bond(?: period| duration)?|service agreement(?: period)?|minimum service(?: period| commitment)?|service commitment)\b/;
export const agreementHeading = new RegExp("^" + agreementName.source + ":?$");

export function serviceAgreement(text: string, maximum: number) {
  // A normal employment contract, probation or internship duration isn't a bond.
  const clause = text.replace(
    /^(?:(?:candidates?|applicants?|employees?|you) )?(?:must|will have to|are required to|need to) (?:serve|commit to|stay for|work for) (?:a )?(?:minimum of |at least )/,
    "minimum service: ",
  );
  if (!agreementName.test(clause)) return;
  const body = clause
    .replace(agreementName, "bond")
    .replace(/^bond\s*[:–-]\s*/, "bond ")
    .replace(/^there is no bond$/, "no bond");
  if (
    /^(?:no bond(?: (?:is )?(?:required|needed|applicable))?|bond (?:no|none|nil|n\/a|not applicable|(?:is )?not (?:required|needed|mandatory))|bond[- ]free)$/.test(
      body,
    )
  )
    return {
      pass: true,
      limit: 0,
      detail:
        "The listing explicitly states there is no mandatory service agreement.",
    };

  const normalized = body
    .replace(/^(?:required|mandatory|preferred|optional):? /, "")
    .replace(
      /^(?:(?:candidates?|applicants?|employees?|you) )?(?:must|will have to|are required to|need to) sign (?:an? )?/,
      "",
    )
    .replace(/ (?:is )?(?:mandatory|required|preferred|optional)$/, "")
    .replace(
      /^bond (?:(?:for|of|is) )?(?:(?:a )?minimum (?:period )?of |at least |a period of )?/,
      "",
    )
    .replace(/ bond$/, "");
  if (normalized === "bond" || normalized === "yes") {
    if (maximum !== 0) return null;
    return {
      pass: false,
      detail:
        "You accept no service agreement. The listing specifies one without a duration.",
    };
  }
  const term =
    /^(\d{1,3}(?:\.5)?|one|two|three|six|twelve)[ -]?(years?|yrs?|months?|mos?)$/.exec(
      normalized,
    );
  if (!term) return null;
  const words: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    six: 6,
    twelve: 12,
  };
  const months =
    (words[term[1]] ?? Number(term[1])) * (term[2].startsWith("y") ? 12 : 1);
  if (!Number.isInteger(months) || months === 0) return null;
  return {
    pass: months <= maximum,
    limit: months,
    detail:
      "The service commitment is " +
      months +
      (months === 1 ? " month." : " months.") +
      " Your maximum is " +
      maximum +
      (maximum === 1 ? " month." : " months.") +
      " Check early exit terms separately.",
  };
}

export function noticePeriod(text: string, days: number) {
  const body = text
    .replace(
      /^(?:candidates? |applicants? |you )?(?:must |should )?(?:be able to )?/,
      "",
    )
    .replace(/ are$/, "")
    .replace(
      /^immediate joiners? or (?:candidates? (?:who can )?)?(?:join )?within /,
      "join within ",
    )
    .replace(/^notice period\s*[:–-]\s*/, "notice period: ")
    .replace(/^notice period: immediate or /, "notice period: ");
  if (
    !/\b(?:notice period|days? notice|weeks? notice|months? notice|immediate join(?:ers?|ing)|join immediately|join within|start within|immediate start|no notice)\b/.test(
      body,
    )
  )
    return;
  const immediate =
    /^(?:notice period\s*:\s*)?(?:immediate(?: join(?:ers?|ing)| start)?|join immediately|no notice(?: period)?|none)$/;
  const limit =
    /^(?:(?:maximum |max\.? )?notice period\s*(?::|-|of|is|should not exceed|must not exceed|cannot exceed)?\s*|(?:join|start) within |(?:maximum |up to )?)(?:(?:up to|maximum(?: of)?|max\.?|within|<=|≤)\s*)?(?:(?:immediate|0)\s*(?:-|–|to)\s*)?(\d{1,4}|one|two|three)[ -]?(days?|weeks?|months?)(?: notice(?: period)?)?(?: (?:maximum|max))?$/;
  let maximum = 0;
  if (!immediate.test(body)) {
    const match = limit.exec(body);
    if (!match) return null;
    const words: Record<string, number> = { one: 1, two: 2, three: 3 };
    const amount = words[match[1]] ?? Number(match[1]);
    const unit = match[2];
    maximum =
      amount *
      (unit.startsWith("week") ? 7 : unit.startsWith("month") ? 30 : 1);
  }
  return {
    pass: days <= maximum,
    limit: maximum,
    detail:
      "Your remaining notice is " +
      days +
      " days. " +
      (maximum === 0
        ? "The employer asks for an immediate start."
        : "The employer allows up to " + maximum + " days."),
  };
}

const shiftNames = new Map<string, Shift>([
  ["day", "day"],
  ["morning", "day"],
  ["daytime", "day"],
  ["evening", "evening"],
  ["night", "night"],
  ["overnight", "night"],
  ["nights", "night"],
  ["rotating", "rotating"],
  ["rotational", "rotating"],
  ["weekends", "weekend"],
  ["weekend", "weekend"],
]);

export function shiftRequirement(text: string, accepted: Shift[]) {
  if (!/\b(?:shifts?|weekends?|work nights|24x7|24\/7)\b/.test(text)) return;
  const body = text
    .replace(/ are$/, "")
    .replace(/^(?:work )?(?:shifts?|shift timings?|schedule)\s*:\s*/, "")
    .replace(
      /^(?:(?:applicants|candidates|you) )?(?:must |should )?(?:be (?:willing|able|comfortable) to )?work (?:in |on )?/,
      "",
    )
    .replace(/^(?:fixed |permanent )/, "")
    .replace(/\s+shifts?\b/g, "")
    .replace(/\s+including\s+/g, " and ");
  if (body.includes("/") || (/\bor\b/.test(body) && /,|\band\b|&/.test(body)))
    return null;
  const shifts = body
    .split(/\s*(?:,\s*(?:and )?|\band\b|\bor\b|&)\s*/)
    .map((word) => shiftNames.get(word));
  if (!shifts.length || shifts.some((shift) => !shift)) return null;
  const missing = shifts.filter((shift) => !accepted.includes(shift!));
  if (/\bor\b/.test(body) && missing.length && missing.length < shifts.length)
    return null;
  return {
    pass: !missing.length,
    detail: missing.length
      ? "Outside your selected shifts · " + missing.join(", ") + "."
      : "Your availability covers the stated shifts · " +
        shifts.join(", ") +
        ".",
  };
}

export function relocationRequirement(text: string, p: CandidateProfile) {
  if (!/\b(?:relocat(?:e|ing|ion)|move to)\b/.test(text)) return;
  text = text
    .replace(/^relocation:\s*/, "relocation ")
    .replace(/^(?:mandatory|required|preferred):\s*/, "");
  if (
    /^(?:no relocation(?: is)? (?:required|necessary|needed)|relocation (?:is )?not (?:required|necessary|needed)|relocation no)$/.test(
      text,
    )
  )
    return {
      pass: true,
      moveRequired: false,
      detail: "The employer explicitly says no move is needed.",
    };
  const match =
    /^(?:relocation(?: (?:is )?(?:required|mandatory|yes))?|(?:(?:candidates?|applicants?|you) )?(?:must |should )?(?:be )?(?:willing(?:ness)?|ready|open) to (?:relocate|move)|(?:(?:candidates?|applicants?|you) )?must (?:relocate|move))(?: to (.+?))?(?: (?:is )?(?:required|mandatory|preferred))?$/.exec(
      text,
    );
  if (
    !match ||
    text === "relocation" ||
    /\b(?:if|unless|may|possible|assistance|support|package|reimbursement|optional|negotiable|provided|available|within|depending|benefits?|expenses?|costs?|allowance|covered)\b/.test(
      text,
    )
  )
    return null;
  const destination = match[1];
  if (
    destination &&
    /\b(?:remote(?:ly)?|work|instead|travel|not|only if|hybrid)\b/.test(
      destination,
    )
  )
    return null;
  if (p.relocation === "no")
    return {
      pass: false,
      moveRequired: true,
      detail: "This role requests relocation and you cannot move.",
    };
  if (p.relocation === "yes")
    return {
      pass: true,
      moveRequired: true,
      detail: "You are willing to relocate as requested.",
    };
  if (
    !destination ||
    !/^[\p{L} .'-]+$/u.test(destination) ||
    /\b(?:anywhere|any|other|across|locations?|city|office|and|or|before|after|the|our)\b/.test(
      destination,
    )
  )
    return null;
  const city = p.relocationCities.find((value) => clean(value) === destination);
  return {
    pass: !!city,
    moveRequired: true,
    detail: city
      ? "You selected " + city + " for relocation."
      : "The stated relocation destination is outside your selected cities.",
  };
}
