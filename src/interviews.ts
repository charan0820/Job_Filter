import { plainRecord } from "./core/model";
import { validDate } from "./follow-up";
import { linkHint } from "./core/safety-links";
export const types = [
  "Screening",
  "Technical",
  "Coding",
  "Managerial",
  "HR",
  "Final",
  "Other",
];
export const formats = ["Video", "Phone", "In person", "Assessment"];
export const outcomes = [
  "Scheduled",
  "Completed",
  "Passed",
  "Unsuccessful",
  "Cancelled",
];
export const deviceZone = () =>
  Intl.DateTimeFormat().resolvedOptions().timeZone;
export interface Interview {
  id: string;
  jobId: string;
  name: string;
  type: string;
  format: string;
  at: number;
  zone: string;
  minutes: number;
  link: string;
  location: string;
  interviewer: string;
  prep: string;
  feedback: string;
  outcome: string;
  offsets?: number[];
}
export function wallTime(at: number, zone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (name: string) => parts.find((p) => p.type === name)!.value;
  return (
    get("year") +
    "-" +
    get("month") +
    "-" +
    get("day") +
    "T" +
    get("hour") +
    ":" +
    get("minute")
  );
}
export function instant(value: string, zone: string) {
  if (
    !validDate(value.slice(0, 10)) ||
    !/^.{10}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)
  )
    throw Error("Enter a valid interview date and time.");
  const target = Date.parse(value + "Z");
  // Sample offsets on both sides of a possible daylight-saving change.
  const choices = new Set<number>();
  for (const day of [-1, 0, 1]) {
    const sample = target + day * 86400000;
    const at = target + sample - Date.parse(wallTime(sample, zone) + "Z");
    if (wallTime(at, zone) === value) choices.add(at);
  }
  if (choices.size !== 1)
    throw Error(
      "This local time is skipped or repeated. Enter the appointment in UTC instead.",
    );
  return [...choices][0];
}
export function offsets(value: unknown) {
  if (
    !Array.isArray(value) ||
    value.length > 5 ||
    value.some((o) => !Number.isSafeInteger(o) || o < 0 || o > 43200)
  )
    throw Error(
      "Enter up to five reminder offsets between 0 and 43200 minutes.",
    );
  return [...new Set<number>(value)].sort((a, b) => b - a);
}
export function validateRound(value: unknown, jobId: string): Interview {
  if (!plainRecord(value) || value.jobId !== jobId)
    throw Error("Invalid interview reference.");
  function str(key: string, max = 200) {
    const v = (value as Record<string, unknown>)[key];
    if (typeof v !== "string" || v.length > max)
      throw Error("Invalid interview field · " + key);
    return v.trim();
  }
  const id = str("id"),
    name = str("name"),
    zone = str("zone"),
    format = str("format"),
    type = str("type"),
    outcome = str("outcome");
  const { at, minutes } = value;
  if (
    !/^[\w-]{1,100}$/.test(id) ||
    !name ||
    !formats.includes(format) ||
    !types.includes(type) ||
    !outcomes.includes(outcome) ||
    typeof at !== "number" ||
    !Number.isSafeInteger(at) ||
    at < 0 ||
    at > 253402300799999 ||
    typeof minutes !== "number" ||
    !Number.isInteger(minutes) ||
    minutes < 1 ||
    minutes > 1440
  )
    throw Error(
      "Check the round name, date, format and duration (1–1440 minutes).",
    );
  wallTime(at, zone);
  const link = str("link", 4096);
  const hint = linkHint(link);
  if (link && (!/^https?:\/\//i.test(link) || !hint || hint.credentials))
    throw Error(
      "Enter an HTTP or HTTPS meeting URL without embedded credentials.",
    );
  return {
    id,
    jobId,
    name,
    zone,
    format,
    type,
    outcome,
    at,
    minutes,
    link,
    location: str("location", 1000),
    interviewer: str("interviewer"),
    prep: str("prep", 64000),
    feedback: str("feedback", 64000),
    offsets: value.offsets === undefined ? undefined : offsets(value.offsets),
  };
}
export function describeRound(r: Interview, old?: Interview) {
  const action = !old
    ? "Added"
    : old.outcome !== r.outcome
      ? r.outcome
      : old.at !== r.at
        ? "Rescheduled"
        : "Updated";
  return (
    action +
    " · " +
    r.name +
    " · " +
    wallTime(r.at, r.zone).replace("T", " ") +
    " " +
    r.zone
  );
}
