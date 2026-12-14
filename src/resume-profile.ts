import { MAX_TEXT } from "./core/model";

export type ResumeField =
  "degree" | "branch" | "graduationYear" | "cgpa" | "experienceYears";
export interface ResumeSuggestion {
  field: ResumeField;
  value: string;
  evidence: string;
  note?: string;
}
const degrees: Record<string, string> = {
  btech: "B.Tech",
  bacheloroftechnology: "B.Tech",
  be: "B.E.",
  bachelorofengineering: "B.E.",
  bsc: "B.Sc",
  bachelorofscience: "B.Sc",
  bca: "BCA",
  bachelorofcomputerapplications: "BCA",
  bcom: "B.Com",
  bachelorofcommerce: "B.Com",
  bba: "BBA",
  bachelorofbusinessadministration: "BBA",
  ba: "B.A.",
  bachelorofarts: "B.A.",
  mtech: "M.Tech",
  masteroftechnology: "M.Tech",
  me: "M.E.",
  masterofengineering: "M.E.",
  msc: "M.Sc",
  masterofscience: "M.Sc",
  mca: "MCA",
  masterofcomputerapplications: "MCA",
  mba: "MBA",
  masterofbusinessadministration: "MBA",
  phd: "PhD",
};
const degreePattern =
  /\b(?:(?:bachelor|master)(?:['’]s)? of (?:technology|engineering|science|computer applications|commerce|business administration|arts)|[bm]\.?\s*(?:tech|sc|ca|ba|com)|ph\.?\s*d|[bm]\.[ea])\b\.?/i;
const branchPattern =
  /\b(?:computer science(?: (?:and |& )?engineering)?|electronics (?:and|&) communication engineering|electrical (?:and|&) electronics engineering|(?:mechanical|civil|electrical|chemical|computer|software) engineering|information technology|artificial intelligence(?: (?:and|&) machine learning)?|data science|CSE|ECE|EEE|AIML|IT)\b/i;
const monthNames = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
function monthIndex(value: string) {
  const [month, year] = value.toLowerCase().split(/[ ./,-]+/);
  const n = /^\d+$/.test(month)
    ? Number(month) - 1
    : monthNames.indexOf(month.slice(0, 3));
  // Use a fixed century boundary so a future date like Jan 27 stays in 2027.
  const fullYear =
    year.length === 2
      ? Number(year) + (Number(year) < 50 ? 2000 : 1900)
      : Number(year);
  return fullYear * 12 + n;
}
const month =
  "(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.? |(?:0?[1-9]|1[0-2])/)(?:19|20)?\\d{2}";
const range = new RegExp(
  "(?<!\\d/)\\b(" +
    month +
    ")\\s*(?:[-–—]|to)\\s*(" +
    month +
    "|present|current|now)\\b(?!/\\d)",
  "i",
);
const excluded =
  /\b(?:interns?|internships?|projects?|volunteer(?:ing)?|trainee|apprentice(?:ship)?|coursework)\b/i;
const workHeader =
  /^(?:(?:professional|work|industry|relevant) experience|employment(?: history)?|work history|experience)$/i;
const educationHeader =
  /^(?:education(?:al (?:background|qualifications?))?|academics?|academic qualifications?)$/i;
const otherHeader =
  /^(?:awards?|skills|technical skills|achievements?|volunteering|volunteer experience|positions of responsibility|publications|summary|profile|interests|training|languages|activities|references|contact(?: information)?|objective)$/i;
function resumeHeading(line: string) {
  const heading = line.trim().replace(/:$/, "").trim();
  if (workHeader.test(heading)) return "Professional experience";
  if (
    /^(?:(?:personal|academic|selected|key|major|technical) )?projects?$/i.test(
      heading,
    )
  )
    return "Projects";
  if (/^(?:internships?|internship experience)$/i.test(heading))
    return "Internships";
  if (
    /^(?:certifications?|certificates?|licenses (?:and|&) certifications)$/i.test(
      heading,
    )
  )
    return "Certifications";
  if (educationHeader.test(heading)) return "Education";
  if (otherHeader.test(heading)) return "Other";
}
interface ResumeSection {
  heading: string;
  lines: string[];
}

const internshipTitle = /\b(?:intern|internship)\b/i;
const roleTitle =
  /\b(?:engineer|developer|analyst|consultant|designer|manager|associate|scientist|specialist|lead|architect|researcher|coordinator|assistant|executive|officer|contractor|SDE|SWE)\b/i;
function entryKind(line: string) {
  if (
    /^(?:[•*-]\s*)?(?:mentored|managed|supervised|trained|hired|led|guided|supported|built|developed|worked)\b/i.test(
      line,
    ) &&
    !range.test(line)
  )
    return;
  if (internshipTitle.test(line)) return "Internships";
  if (roleTitle.test(line)) return "Professional experience";
}

// A separator can also sit between an employer and its dates. Only split
// between two complete ranges, keeping each title with its own dates.
function experienceLines(line: string) {
  const spans = Array.from(line.matchAll(new RegExp(range.source, "gi")));
  if (spans.length < 2) return [line];
  const parts: string[] = [];
  let start = 0;
  for (let i = 1; i < spans.length; i++) {
    const previous = spans[i - 1];
    const end = previous.index + previous[0].length;
    const separator = /[|;•]/.exec(line.slice(end, spans[i].index));
    if (!separator) continue;
    const boundary = end + separator.index;
    parts.push(line.slice(start, boundary).trim());
    start = boundary + 1;
  }
  parts.push(line.slice(start).trim());
  return parts;
}

function splitExperience(lines: string[]) {
  const groups = new Map<string, string[]>();
  let kind = "Professional experience";
  let pending: string[] = [];
  function flush() {
    if (!pending.length) return;
    const group = groups.get(kind) ?? [];
    group.push(...pending);
    groups.set(kind, group);
    pending = [];
  }
  // A title can precede the company and dates, or follow a date-first header.
  let dated = false;
  let titled = false;
  const entries = lines.flatMap(experienceLines);
  for (const [index, line] of entries.entries()) {
    const title = entryKind(line);
    const span = range.exec(line);
    const date = !!span;
    if (dated && (date || (title && titled))) {
      flush();
      kind = "Professional experience";
      dated = titled = false;
    }
    if (title && kind !== "Internships") {
      kind = title;
      titled = true;
    }
    // "Acme | Jan 22 - Jun 22" can introduce a title on the next line.
    // Keep unrecognized inline titles such as "Copywriter Jan 22 - Jun 22".
    if (span) {
      const prefix = line.slice(0, span.index).trim();
      const next = entries[index + 1];
      const following = entries[index + 2];
      const titleBelow =
        next &&
        entryKind(next) &&
        !range.test(next) &&
        (!following ||
          (range.test(following) && entryKind(entries[index + 3] ?? "")));
      if (prefix && !/[|,·–—-]$/.test(prefix) && !titleBelow) titled = true;
    }
    dated ||= date;
    pending.push(line);
  }
  flush();
  return Array.from(groups, ([heading, lines]) => ({ heading, lines }));
}

export function resumeSections(text: string) {
  if (text.length > MAX_TEXT) throw Error("Résumé exceeds 64,000 characters.");
  const sections: ResumeSection[] = [];
  let current: (typeof sections)[number] | undefined;
  for (const raw of text.split(/\r\n?|\n/)) {
    const line = raw.trim();
    if (
      current?.heading === "Professional experience" &&
      /^internship:?$/i.test(line)
    ) {
      current.lines.push(line);
      continue;
    }
    const heading = resumeHeading(line.replace(/^[•*-]\s*/, ""));
    if (heading) {
      current = undefined;
      if (heading !== "Education" && heading !== "Other") {
        current = { heading, lines: [] };
        sections.push(current);
      }
    } else if (line && current) current.lines.push(line);
  }
  return sections
    .filter((section) => section.lines.length)
    .flatMap((section) =>
      section.heading === "Professional experience"
        ? splitExperience(section.lines)
        : [section],
    );
}
const educationPeriod =
  /\b(?:19|20)\d{2}\s*(?:[-–—]|to)\s*(?:[a-z]{3,9}\.? )?((?:19|20)\d{2})\b/i;
const school =
  /\b(?:school|class (?:x|xii|10|12)|higher secondary|intermediate)\b/i;

export function resumeSuggestions(text: string, now = new Date()) {
  if (text.length > MAX_TEXT) throw Error("Résumé exceeds 64,000 characters.");
  const suggestions: ResumeSuggestion[] = [];
  function add(
    field: ResumeField,
    value: string,
    evidence: string,
    note?: string,
  ) {
    if (
      suggestions.filter((s) => s.field === field).length >= 6 ||
      suggestions.some((s) => s.field === field && s.value === value)
    )
      return;
    suggestions.push({
      field,
      value,
      evidence: field === "experienceYears" ? evidence : evidence.slice(0, 400),
      note,
    });
  }
  const current = now.getFullYear() * 12 + now.getMonth();
  const months = new Set<number>(),
    dates: string[] = [];
  let section = "",
    previous = "",
    credential = "",
    lineNumber = 0,
    degreeLine = -10;
  for (const raw of text.split(/[\r\n]+/)) {
    const line = raw
      .trim()
      .replace(/^[•*-]\s*/, "")
      .replace(/\s+/g, " ");
    if (!line) continue;
    lineNumber++;
    const heading = resumeHeading(line);
    if (heading) {
      section =
        heading === "Professional experience"
          ? "work"
          : heading === "Education"
            ? "education"
            : "other";
      previous = credential = "";
      degreeLine = -10;
      continue;
    }
    if (school.test(line)) degreeLine = -10;
    const degree =
      degreePattern.exec(line) ??
      (section === "education" ? /^(?:BE|ME|BA)\b/.exec(line) : null);
    if (degree && section !== "work" && section !== "other") {
      const key = degree[0]
        .toLowerCase()
        .replace(/['’]s/, "")
        .replace(/[.\s]/g, "");
      if (Object.hasOwn(degrees, key)) {
        credential = degrees[key];
        degreeLine = lineNumber;
        add("degree", credential, line);
      }
    }
    const nearby = lineNumber - degreeLine <= 3;
    const evidence =
      nearby && lineNumber !== degreeLine ? credential + " · " + line : line;
    if (
      (degree && nearby) ||
      /^(?:branch|major|speciali[sz]ation|discipline)\s*:/i.test(line) ||
      lineNumber === degreeLine + 1
    ) {
      const branch = branchPattern.exec(line);
      if (branch && (branch[0].toLowerCase() !== "it" || branch[0] === "IT"))
        add("branch", branch[0], evidence);
    }
    const grade =
      /\bcgpa\s*(?:[:=-]|of)?\s*(10|[0-9])(?:\.(\d{1,3}))?(?![\d.])(?:\s*(?:\/|out of)\s*(\d+(?:\.\d+)?))?/i.exec(
        line,
      );
    if (grade) {
      const score = Number(grade[1] + "." + (grade[2] ?? "0"));
      const tail = line.slice(grade.index + grade[0].length);
      if (
        score <= 10 &&
        (grade[3] ? Number(grade[3]) === 10 : score > 4) &&
        !/^\s*(?:%|\/|out of)/i.test(tail)
      )
        add(
          "cgpa",
          String(score),
          evidence,
          grade[3]
            ? undefined
            : "Assumed a ten-point scale. Confirm before accepting.",
        );
    }
    const explicit =
      /\b(?:expected (?:graduation|completion)|graduation(?: year| date)?|graduated|year of (?:passing|graduation)|class of|passing year)\b[^\d]{0,20}((?:19|20)\d{2})\b/i.exec(
        line,
      );
    const year =
      explicit?.[1] ?? (nearby ? educationPeriod.exec(line)?.[1] : undefined);
    if (year && !school.test(line)) add("graduationYear", year, evidence);
    else if (
      degree &&
      section === "education" &&
      !school.test(previous) &&
      !degreePattern.test(previous)
    ) {
      const prior = educationPeriod.exec(previous);
      if (prior) add("graduationYear", prior[1], previous + " · " + line);
    }
    const total =
      /^(?:(?:total|overall) (?:professional |work )?experience\s*[:=-]\s*(\d{1,2}(?:\.\d{1,2})?)\s*(?:years?|yrs?)(?: (?:and )?(\d{1,2}) months?)?|(\d{1,2}(?:\.\d{1,2})?)\s*(?:years?|yrs?) of (?:professional|work|industry) experience)\.?$/i.exec(
        line,
      );
    if (
      total &&
      Number(total[2] ?? 0) < 12 &&
      !(total[2] && total[1].includes("."))
    )
      add(
        "experienceYears",
        String(Number(total[1] ?? total[3]) + Number(total[2] ?? 0) / 12),
        line,
        "Stated professional experience in years.",
      );
    previous = line;
  }
  for (const block of resumeSections(text)) {
    if (block.heading !== "Professional experience") continue;
    previous = "";
    for (const raw of block.lines) {
      const line = raw.replace(/^[•*-]\s*/, "").replace(/\s+/g, " ");
      const span = range.exec(line);
      if (span) {
        const context =
          line === span[0] && previous && !range.test(previous)
            ? previous + " · " + line
            : line;
        const start = monthIndex(span[1]),
          end = /^(present|current|now)$/i.test(span[2])
            ? current
            : monthIndex(span[2]);
        if (
          !excluded.test(context) &&
          start <= end &&
          end <= current &&
          start >= current - 1199 &&
          dates.length < 80
        ) {
          for (let i = start; i <= end; i++) months.add(i);
          dates.push(context.length > 140 ? span[0] : context);
        }
      }
      previous = line;
    }
  }
  if (months.size && months.size <= 1200) {
    add(
      "experienceYears",
      String(months.size / 12),
      dates.join("\n"),
      "Estimate from " +
        months.size +
        " distinct calendar months of professional experience, including both end months. Review the dates and role labels.",
    );
  }
  return suggestions;
}
