import { expect, it } from "vitest";
import { applicationWindow, calendarDate, joining } from "../src/core/timing";
import { evaluate } from "../src/core/evaluate";
import { emptyProfile, parseProfile } from "../src/profile";
import { manual, posting } from "../src/extraction";
import { closed, merge } from "../src/opportunity-store";
import { opportunityCsv } from "../src/opportunity-csv";

const p = emptyProfile();
p.duration = 4;
p.joining = "2090-06-15";
p.modes.duration = p.modes.joining = "required";
const assess = (text: string) =>
  evaluate(p, { ...manual(text), corrections: {} });
it("matches copied card headings on separate lines without counting the title as a duration", () => {
  const text =
    "Title: Marketing Internship\nDuration\n4 Months\nStart Date\n20 June 2090\nApply By\n12 Jun 2090";
  expect(assess(text).verdict).toBe("meets_requirements");
  expect(applicationWindow(manual(text)).deadline).toBe("2090-06-12");
});
it.each([
  ["Duration: 4 months", "duration", "pass"],
  ["6-month internship", "duration", "fail"],
  ["Internship duration: 2–5 months", "duration", "unknown"],
  ["Duration: 5 to 6 months", "duration", "fail"],
  ["Duration: 12 weeks", "duration", "unknown"],
  ["Experience: 12 months", "duration", "unknown"],
  ["Start date: 15 June 2090", "joining", "pass"],
  ["Join by 2090-06-14", "joining", "fail"],
  [
    "Can start the internship between 1 Jun 2090 and 20 Jun 2090",
    "joining",
    "pass",
  ],
  ["Start date: 06/12/2090", "joining", "unknown"],
  ["Start date: 2000-01-01", "joining", "unknown"],
  ["Join by 2090-05-01\nJoin by 2090-08-01", "joining", "unknown"],
] as const)("%s", (text, key, status) => {
  expect(assess(text).hardFilters.find((f) => f.filter === key)?.status).toBe(
    status,
  );
});
it("evaluates immediate starts on the current day and preserves employer preferences", () => {
  expect(joining("immediate joining", p, false, "2090-06-14")?.pass).toBe(
    false,
  );
  expect(joining("immediate joining", p, false, "2090-06-15")?.pass).toBe(true);
  const result = evaluate(p, {
    ...posting({
      jobStartDate: "2090-07-01",
      description: "6-month internship preferred",
    }),
    corrections: {},
  });
  expect(result.verdict).toBe("meets_requirements");
  expect(result.preferences[0].status).toBe("fail");
  expect(result.hardFilters[0].evidence[0].path).toBe("jobStartDate");
});
it("validates dates and upgrades profiles without timing criteria", () => {
  expect(calendarDate("29 Feb 2027")).toBeUndefined();
  expect(calendarDate("29th Feb 2028")).toBe("2028-02-29");
  expect(parseProfile(p)).toEqual(p);
  for (const bad of [
    { joining: "2026-02-30" },
    { joining: "" },
    { duration: -1 },
    { duration: 2.2 },
    { durationUnit: "days" },
  ])
    expect(() => parseProfile({ ...p, ...bad })).toThrow();
  const old = JSON.parse(JSON.stringify(emptyProfile()));
  for (const key of ["duration", "durationUnit", "joining"]) {
    delete old[key];
    delete old.modes[key];
  }
  expect(parseProfile(old)).toEqual(emptyProfile());
});
it("keeps date-only deadlines open through the last local day", () => {
  const capture = manual("Apply by 15 Jun 2027");
  expect(
    applicationWindow(
      capture,
      {},
      undefined,
      new Date(2027, 5, 15, 23, 59, 59).getTime(),
    ).closed,
  ).toBe(false);
  expect(
    applicationWindow(capture, {}, undefined, new Date(2027, 5, 16).getTime())
      .closed,
  ).toBe(true);
});
it("handles exact instants, ambiguous dates, closure text and corrections", () => {
  const capture = posting({ validThrough: "2027-06-15T10:00:00+05:30" });
  const instant = Date.parse("2027-06-15T04:30:00Z");
  expect(applicationWindow(capture, {}, undefined, instant).closed).toBe(false);
  expect(applicationWindow(capture, {}, undefined, instant + 1).closed).toBe(
    true,
  );
  expect(
    applicationWindow(capture, { deadline: "2090-01-01" }, undefined, instant)
      .closed,
  ).toBe(false);
  for (const text of [
    "Deadline: 2020-02-31",
    "Apply by 01/02/2000",
    "Apply by 2000-01-01\nDeadline: 2090-01-01",
    "Deadline: 2000-01-01T12:00:00",
  ])
    expect(applicationWindow(manual(text))).toMatchObject({
      closed: false,
      message: "Verify the application deadline",
    });
  expect(
    applicationWindow(manual("No longer accepting applications")).closed,
  ).toBe(true);
});
it("uses the same deadline for saved imports and CSV", () => {
  const job = merge(
    undefined,
    {
      id: "manual:1",
      url: "",
      capture: manual("Title: Dev\nApplication deadline: 1 Jan 2001"),
      detail: false,
    },
    Date.now(),
  );
  expect(closed(job)).toBe(true);
  expect(opportunityCsv([{ job, rank: 1, isClosed: closed(job) }])).toContain(
    '"2001-01-01"',
  );
});
