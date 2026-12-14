import { it, expect } from "vitest";
import {
  instant,
  wallTime,
  validateRound,
  formats,
  types,
  outcomes,
  offsets,
} from "../src/interviews";
const round = {
  id: "round",
  jobId: "a",
  name: "Technical",
  at: Date.now(),
  zone: "UTC",
  type: "Other",
  format: "Video",
  outcome: "Scheduled",
  minutes: 60,
  link: "",
  interviewer: "",
  location: "",
  feedback: "",
  prep: "",
};
it.each([
  "UTC",
  "Asia/Kolkata",
  "America/New_York",
  "Australia/Sydney",
  "Europe/Berlin",
  "Asia/Kathmandu",
])("converts and preserves %s", (zone) => {
  const time = "2030-03-02T18:30";
  expect(wallTime(instant(time, zone), zone)).toBe(time);
});
it.each([
  "2026-03-08T02:30",
  "2026-11-01T01:30",
  "2026-02-30T03:00",
  "invalid",
])("rejects ambiguous or invalid %s", (v) =>
  expect(() => instant(v, "America/New_York")).toThrow(),
);
it.each(types)("allows %s", (type) =>
  expect(validateRound({ ...round, type }, "a").type).toBe(type),
);
it.each(formats)("accepts %s", (format) =>
  expect(validateRound({ ...round, format }, "a").format).toBe(format),
);
it.each(outcomes)("tracks %s", (outcome) =>
  expect(validateRound({ ...round, outcome }, "a").outcome).toBe(outcome),
);
it.each([
  { minutes: 0 },
  { minutes: 1441 },
  { minutes: 1.5 },
  { jobId: "other" },
  { name: "" },
  { link: "https://user@example.org" },
  { link: "data:text/plain,meeting" },
  { zone: "nowhere" },
  { outcome: "unknown" },
  { id: "" },
  { at: NaN },
  { feedback: 2 },
])("rejects invalid round %j", (obj) =>
  expect(() => validateRound({ ...round, ...obj }, "a")).toThrow(),
);
it.each([-1, 1.1, 43201, Infinity, "1"])("rejects offset %s", (v) =>
  expect(() => offsets([v])).toThrow(),
);
