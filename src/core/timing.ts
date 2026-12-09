import { localDay, validDate } from "../follow-up";
import type {
  CandidateProfile,
  RawListingCapture,
  NormalizedListing,
} from "./model";

const months =
  "january february march april may june july august september october november december".split(
    " ",
  );
export function calendarDate(raw: string) {
  const s = raw.trim().toLowerCase();
  if (validDate(s)) return s;
  const match = /^(\d{1,2})(?:st|nd|rd|th)?[ -]([a-z]+),?[ -](\d{4})$/.exec(s);
  if (!match) return;
  const month =
    months.findIndex((m) => m === match[2] || m.slice(0, 3) === match[2]) + 1;
  const iso =
    match[3] +
    "-" +
    String(month).padStart(2, "0") +
    "-" +
    match[1].padStart(2, "0");
  if (validDate(iso)) return iso;
}
export function duration(text: string, p: CandidateProfile) {
  const label = /^(?:internship )?duration\s*(?::|of|is|-)\s*/;
  const suffix = /\s+internship$/;
  if (!label.test(text) && !(/^\d/.test(text) && suffix.test(text))) return;
  const body = text.replace(label, "").replace(suffix, "");
  const m =
    /^(\d{1,3})(?:\s*(?:-|–|to)\s*(\d{1,3}))?[ -]?(weeks?|months?)$/.exec(body);
  if (!m || !p.duration || !p.durationUnit.startsWith(m[3])) return null;
  const low = Number(m[1]),
    high = Number(m[2] ?? m[1]);
  if (!low || high < low || (low <= p.duration && high > p.duration))
    return null;
  return {
    pass: high <= p.duration,
    detail:
      "The internship lasts " +
      body +
      ". Your maximum is " +
      p.duration +
      " " +
      p.durationUnit +
      ".",
  };
}
export function joining(
  text: string,
  p: CandidateProfile,
  structured: boolean,
  today = localDay(),
) {
  const label =
    /^(?:joining date|start date|job start date|internship start date|(?:must |can )?(?:join|start)(?: the internship)? (?:by|on|between))\s*:?\s*/;
  const immediate =
    /^(?:(?:must |can )?(?:join|start) immediately|immediate (?:joining|start|joiners?))$/;
  if (!structured && !label.test(text) && !immediate.test(text)) return;
  const body = text.replace(label, "");
  if (
    immediate.test(text) ||
    /^(?:immediate|immediately|as soon as possible)$/.test(body)
  ) {
    return {
      pass: p.joining <= today,
      detail: "Immediate start requested. You can join from " + p.joining + ".",
    };
  }
  const parts = body.replace(/^between /, "").split(/\s+(?:and|to|–|-)\s+/);
  const first = calendarDate(parts[0]),
    last = calendarDate(parts.at(-1)!);
  if (!first || !last || first > last || parts.length > 2 || last < today)
    return null;
  return {
    pass: p.joining <= last,
    detail:
      "You can join from " +
      p.joining +
      ". The listing gives " +
      last +
      " as the latest start.",
  };
}

function deadlineDate(value: string) {
  const date = calendarDate(value);
  if (date) return date;
  if (
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)$/i.test(
      value,
    ) &&
    validDate(value.slice(0, 10)) &&
    Number.isFinite(Date.parse(value))
  )
    return value;
}
export function applicationWindow(
  capture: RawListingCapture,
  corrections: NormalizedListing["corrections"] = {},
  fallback?: string,
  now = Date.now(),
) {
  const values = { ...capture.values, ...corrections };
  const dates = new Set<string>();
  let unclear = false,
    closed = false;
  function add(value: string) {
    const date = deadlineDate(value.trim());
    if (date) dates.add(date);
    else unclear = true;
  }
  const explicit = values.deadline ?? fallback;
  if (explicit) add(explicit);
  let pending = false;
  for (const line of (values.description ?? "").split(/[\r\n;]+/)) {
    const text = line
      .trim()
      .replace(/^[-•*]\s*/, "")
      .replace(/\.$/, "");
    if (!text) continue;
    if (
      /^(?:applications (?:are )?closed|no longer accepting applications|this (?:job|position) has expired)$/i.test(
        text,
      )
    )
      closed = true;
    if (corrections.deadline !== undefined) continue;
    if (pending) {
      add(text);
      pending = false;
    }
    const match =
      /^(?:apply by|(?:application )?deadline|last date to apply|applications close(?: on)?)(?:\s*:\s*|\s+|$)(.*)$/i.exec(
        text,
      );
    if (match) {
      if (match[1]) add(match[1]);
      else pending = true;
    }
  }
  if (pending) unclear = true;
  const deadline = dates.size === 1 && !unclear ? [...dates][0] : undefined;
  const expired =
    !!deadline &&
    (validDate(deadline)
      ? deadline < localDay(new Date(now))
      : Date.parse(deadline) < now);
  const message = closed
    ? "Applications closed"
    : deadline
      ? (expired ? "Application deadline passed · " : "Apply by ") + deadline
      : unclear || dates.size
        ? "Verify the application deadline"
        : "";
  return { deadline, closed: closed || expired, message };
}
