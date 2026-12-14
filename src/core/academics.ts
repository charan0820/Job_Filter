import {
  clean,
  studentStatuses,
  type eligibilityFilters,
  type CandidateProfile,
  type Evidence,
  type FilterResult,
} from "./model";

import { duration, joining } from "./timing";
import {
  serviceAgreement,
  agreementHeading,
  noticePeriod,
  shiftRequirement,
  relocationRequirement,
} from "./work-conditions";
type Key = (typeof eligibilityFilters)[number];
type Claim = { text: string; e: Evidence };
type Finding = {
  pass: boolean;
  detail: string;
  limit?: number;
  moveRequired?: boolean;
};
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
const branches = [
  ["cse", "computer science and engineering", "computer science engineering"],
  ["cs", "computer science"],
  ["it", "information technology"],
  [
    "ece",
    "electronics and communication engineering",
    "electronics and communications engineering",
  ],
  ["eee", "electrical and electronics engineering"],
  ["ee", "electrical engineering"],
  ["me", "mechanical engineering"],
  ["civil engineering"],
  ["aiml", "artificial intelligence and machine learning"],
  ["ai", "artificial intelligence"],
  ["ds", "data science"],
];
function branchCode(value: string) {
  const name = clean(value)
    .replace(/\./g, "")
    .replace(/\s*&\s*/g, " and ");
  return branches.find((group) => group.includes(name))?.[0];
}
const combined =
  /^(?:(?:degrees?|education|qualifications?)\s*:\s*)?(?<degree>(?:b\.?tech|m\.?tech|b\.?e\.?|b\.?sc|m\.?sc|bachelor['’]?s degree|master['’]?s degree)(?:\s*(?:\/|or)\s*(?:b\.?tech|m\.?tech|b\.?e\.?|b\.?sc|m\.?sc))?)\s+(?:in\s+(.+)|\(([^()]+)\))$/;
function branch(text: string, p: CandidateProfile): Finding | null | undefined {
  const match = combined.exec(text);
  const label =
    /^(?:eligible )?(?:branch(?:es)?|speciali[sz]ations?|disciplines?|streams?|majors?|fields? of study)\s*:\s*/;
  const body = match?.[2] ?? match?.[3] ?? text.replace(label, "");
  if (
    /^(?:any (?:branch|discipline|stream)|all (?:branches|disciplines|streams))(?: (?:are )?(?:eligible|allowed))?$/.test(
      body,
    )
  )
    return { pass: true, detail: "The listing accepts all branches." };
  if (!match && !label.test(text)) return;
  const options = body.split(/\s*(?:,|\/|\bor\b)\s*/);
  const mine = branchCode(p.branch);
  const pass = options.some(
    (v) => clean(p.branch) === v || (mine && mine === branchCode(v)),
  );
  if (
    !pass &&
    ["cs", "cse"].includes(mine ?? "") &&
    options.some((v) => ["cs", "cse"].includes(branchCode(v) ?? ""))
  )
    return null;
  if (!pass && (!mine || options.some((v) => !branchCode(v)))) return null;
  return {
    pass,
    detail:
      "Your field (" +
      p.branch +
      ") " +
      (pass ? "matches" : "does not match") +
      " the listed branches (" +
      body +
      ").",
  };
}
function backlog(
  text: string,
  p: CandidateProfile,
): Finding | null | undefined {
  if (!/\b(?:backlogs?|arrears?)\b/.test(text)) return;
  const active = p.backlogs!;
  if (
    /^(?:no (?:history of|past or present|active or cleared) (?:backlogs?|arrears?)|(?:backlogs?|arrears?) (?:are )?not allowed at any time)$/.test(
      text,
    )
  ) {
    if (!active && p.clearedBacklogs === null) return null;
    return {
      pass: !active && !p.clearedBacklogs,
      detail:
        "The listing excludes both active and previously cleared backlogs.",
    };
  }
  const zero =
    /^(?:(?:candidates |students )?(?:must|should) have )?(?:no|zero|0) (?:(?:active|pending|standing|current|live) )?(?:backlogs?|arrears?)(?: (?:are )?(?:allowed|permitted))?$/.test(
      text,
    );
  const cap =
    /^(?:up to|at most|maximum(?: of)?|max\.?|no more than) (\d{1,3}) (?:active|pending|standing|current|live) (?:backlogs?|arrears?)(?: (?:are )?(?:allowed|permitted))?$/.exec(
      text,
    ) ??
    /^(?:active|pending) (?:backlogs?|arrears?)\s*(?:<=|≤|:)\s*(\d{1,3})$/.exec(
      text,
    );
  if (!zero && !cap) return null;
  if (
    zero &&
    !/\b(?:active|pending|standing|current|live)\b/.test(text) &&
    !active &&
    p.clearedBacklogs !== false
  )
    return null;
  const limit = cap ? Number(cap[1]) : 0;
  return {
    pass: active <= limit,
    detail:
      "You have " +
      active +
      " active backlogs. The listing allows up to " +
      limit +
      ".",
  };
}
function student(
  text: string,
  p: CandidateProfile,
): Finding | null | undefined {
  if (!/\b(?:students?|enrolled|graduates?|graduated|studying)\b/.test(text))
    return;
  if (
    /^students (?:must|should) have (?:no|zero|0) /.test(text) &&
    /\b(?:backlogs?|arrears?)\b/.test(text)
  )
    return;
  const body = text
    .replace(/^(?:student status|eligibility|eligible candidates):\s*/, "")
    .replace(/^only /, "")
    .replace(/ (?:can apply|may apply|are eligible)$/, "")
    .replace(/-/g, " ");
  const status = p.studentStatus!;
  let pass: boolean;
  if (
    /^(?:final year students?|students? in (?:their )?final year)$/.test(body)
  )
    pass = status === "final";
  else if (
    /^(?:(?:current|currently enrolled|enrolled) students?|students?|(?:candidates )?must be (?:currently )?enrolled|currently enrolled)$/.test(
      body,
    )
  )
    pass = status !== "graduated";
  else if (
    /^(?:graduates?|(?:candidates )?must have graduated|graduated candidates)$/.test(
      body,
    )
  )
    pass = status === "graduated";
  else if (/^final year students? (?:or|and) graduates?$/.test(body))
    pass = status !== "enrolled";
  else return null;
  if (
    !pass &&
    !text.startsWith("only ") &&
    / (?:can apply|may apply|are eligible)$/.test(text)
  )
    return null;
  return {
    pass,
    detail:
      studentStatuses[status] +
      ". Your status " +
      (pass ? "matches" : "does not match") +
      " the listing’s eligibility rule.",
  };
}
const educationBreak =
  /\b(?:(?:academic|education(?:al)?|study) (?:gaps?|breaks?)|(?:gaps?|breaks?) (?:in|during) (?:your |the )?(?:education|academics|studies|academic career))\b/g;

function educationGap(
  text: string,
  months: number,
): Finding | null | undefined {
  const normalized = text.replace(educationBreak, "gap");
  if (normalized === text) return;
  const allowed =
    /\s+(?:(?:is|are|will be) )?(?:allowed|permitted|acceptable|accepted)$/;
  const body = normalized
    .replace(/^a maximum /, "maximum ")
    .replace(/^(?:a |an )?(?:total |cumulative )?gap(?:\s*:\s*|\s+)/, "gap ")
    .replace(allowed, "")
    .replace(/\s+in total$/, "");
  let limit = 0;
  let strict = false;
  const prohibited =
    /^gap (?:is |are )?not$/.test(body) && allowed.test(normalized);
  if (
    !prohibited &&
    !/^(?:no gap|gap none|gap no gap|gap 0(?: months?| years?)?|zero gap|(?:candidates? )?must have no gap)$/.test(
      body,
    )
  ) {
    const amount =
      /\b(\d{1,3}(?:\.\d+)?|one|two|three|six|twelve)[ -]?(years?|yrs?|months?)\b/.exec(
        body,
      );
    if (!amount) return null;
    const rule = body
      .replace(amount[0], "duration")
      .replace(
        /\b(?:maximum(?: of)?|max\.?|up to|upto|at most|no more than|not more than|not exceeding)\s+/g,
        "max ",
      )
      .replace(/\b(?:a |an )?max (?:total |cumulative )?gap\b/, "max gap")
      .replace(/^no gap (?:of )?more than /, "no gap above ")
      .replace(/^gap (?:must|should) not exceed /, "gap max ")
      .replace(/^gap (?:of )?(?:a )?max /, "gap max ");
    strict = /^gap (?:must be )?(?:less than|below|<) ?duration$/.test(rule);
    const statedAllowance =
      allowed.test(normalized) &&
      /^(?:gap (?:of )?duration|duration gap)$/.test(rule);
    if (
      !strict &&
      !statedAllowance &&
      !/^(?:max gap(?: of|:| is)? duration|gap (?:max|cannot exceed|<=|≤) ?duration|max duration (?:of )?gap|no gap (?:above|over|exceeding) duration|gap of duration (?:maximum|max))$/.test(
        rule,
      )
    )
      return null;
    const words: Record<string, number> = {
      one: 1,
      two: 2,
      three: 3,
      six: 6,
      twelve: 12,
    };
    limit =
      (words[amount[1]] ?? Number(amount[1])) *
      (amount[2].startsWith("y") ? 12 : 1);
    if (!Number.isSafeInteger(limit)) return null;
  }
  return {
    pass: strict ? months < limit : months <= limit,
    limit: strict ? limit - 1 : limit,
    detail:
      "Your total education gap is " +
      months +
      (months === 1 ? " month." : " months.") +
      (strict
        ? " The listing requires less than "
        : " The listing allows up to ") +
      limit +
      (limit === 1 ? " month." : " months."),
  };
}

function check(
  key: Exclude<Key, "duration" | "joining">,
  text: string,
  p: CandidateProfile,
  structured: boolean,
): Finding | null | undefined {
  if (key === "notice") return noticePeriod(text, p.notice!);
  if (key === "agreement") return serviceAgreement(text, p.agreement!);
  if (key === "shifts") return shiftRequirement(text, p.shifts);
  if (key === "relocation") return relocationRequirement(text, p);
  if (key === "branch") return branch(text, p);
  if (key === "educationGap") return educationGap(text, p.educationGap!);
  if (key === "backlogs") return backlog(text, p);
  if (key === "studentStatus") return student(text, p);
  if (key === "degree") {
    const combinedDegree = combined.exec(text);
    if (combinedDegree && p.modes.branch !== "ignored")
      return degree(combinedDegree[1], p, true);
    if (
      !combinedDegree &&
      /^(?:eligible )?(?:branch(?:es)?|speciali[sz]ations?|student status|active backlogs?)\s*:/.test(
        text,
      )
    )
      return;
    return degree(text, p, structured);
  }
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

export function eligibilityResults(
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
  let heading = "";
  for (const { text, e } of lines) {
    if (
      !["description", "education", "qualifications"].includes(e.field) &&
      !(filter === "joining" && e.field === "startDate")
    )
      continue;
    if (
      e.field !== previous?.field ||
      e.source !== previous.source ||
      e.path !== previous.path
    ) {
      preferred = false;
      heading = "";
    }
    previous = e;
    for (const raw of text.split(/[\r\n;]+/)) {
      let line = clean(raw)
        .replace(/^[-*•]\s*/, "")
        .replace(/[.;]$/, "");
      const prior = heading;
      heading = "";
      if (
        (filter === "notice" && /^notice period:?$/.test(line)) ||
        (filter === "agreement" && agreementHeading.test(line)) ||
        (filter === "shifts" && /^shifts?:?$/.test(line)) ||
        (filter === "relocation" && /^relocation:?$/.test(line)) ||
        (filter === "educationGap" &&
          /^(?:education(?:al)?|academic|study) gaps?:$/.test(line)) ||
        (filter === "duration" && /^(?:internship )?duration:?$/.test(line)) ||
        (filter === "joining" && /^(?:start date|joining date):?$/.test(line))
      ) {
        heading = raw.trim();
        continue;
      }
      if (prior) line = clean(prior).replace(/:$/, "") + ": " + line;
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
      const result =
        filter === "duration"
          ? duration(body, p)
          : filter === "joining"
            ? joining(body, p, e.field === "startDate")
            : check(
                filter,
                filter === "relocation" || filter === "agreement" ? line : body,
                p,
                e.field === "education",
              );
      if (result !== undefined)
        found.push({
          optional,
          result,
          e: {
            ...e,
            excerpt: prior
              ? prior + "\n" + raw.trim()
              : raw.trim() || e.excerpt,
          },
        });
    }
  }
  const name = {
    degree: "degree",
    graduationYear: "graduation year",
    cgpa: "CGPA",
    branch: "branch or specialization",
    backlogs: "academic backlog",
    studentStatus: "student status",
    duration: "internship duration",
    educationGap: "education gap",
    joining: "joining date",
    notice: "notice period",
    shifts: "shift",
    relocation: "relocation",
    agreement: "service agreement",
  }[filter];
  const prefix = [
    "duration",
    "joining",
    "notice",
    "shifts",
    "relocation",
    "agreement",
  ].includes(filter)
    ? filter.toUpperCase()
    : "ACADEMIC";
  if (!found.length)
    return [
      {
        filter,
        mode,
        status: "unknown",
        reasonCode: prefix + "_MISSING",
        explanation: "No explicit " + name + " requirement was identified.",
        evidence: [],
      },
    ];
  return [false, true].flatMap((optional): FilterResult[] => {
    const group = found.filter((f) => f.optional === optional);
    if (!group.length) return [];
    const first = group[0].result;
    const conflict =
      filter !== "shifts" &&
      group.some(
        (g) =>
          g.result?.pass !== first?.pass ||
          g.result?.limit !== first?.limit ||
          g.result?.moveRequired !== first?.moveRequired,
      );
    let result = conflict ? null : first;
    if (filter === "shifts") {
      result =
        group.find((g) => g.result?.pass === false)?.result ??
        (group.some((g) => !g.result)
          ? null
          : {
              pass: true,
              detail: [...new Set(group.map((g) => g.result?.detail))].join(
                " ",
              ),
            });
    }
    return [
      {
        filter,
        mode: optional ? "preferred" : mode,
        status: result ? (result.pass ? "pass" : "fail") : "unknown",
        reasonCode: conflict
          ? prefix + "_CONFLICT"
          : !result
            ? prefix + "_UNCLEAR"
            : result.pass
              ? prefix + "_MATCH"
              : prefix + "_OUTSIDE",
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
