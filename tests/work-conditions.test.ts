import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import { emptyProfile, parseProfile } from "../src/profile";
import { manual } from "../src/extraction";
import type { CandidateProfile } from "../src/core/model";

type Key = "notice" | "shifts" | "relocation";
function run(
  key: Key,
  text: string,
  overrides: Partial<CandidateProfile> = {},
) {
  const p = emptyProfile();
  p.modes[key] = "required";
  const profile = parseProfile({
    ...p,
    notice: 15,
    shifts: ["day", "rotating"],
    relocation: "selected",
    relocationCities: ["Pune"],
    ...overrides,
  });
  return evaluate(profile, { ...manual(text), corrections: {} });
}

it.each([
  ["notice", "Immediate joiners only", "fail"],
  ["notice", "Immediate joiners or within 15 days", "pass"],
  ["notice", "Notice period should not exceed 14 days", "fail"],
  ["notice", "Notice period – immediate or 30 days", "pass"],
  ["notice", "Notice period: immediate to 10 days", "fail"],
  ["notice", "Notice period: 0-15 days", "pass"],
  ["notice", "Must join within two weeks", "fail"],
  ["notice", "Notice period:\nOne month", "pass"],
  ["notice", "30 days notice period", "pass"],
  ["notice", "Notice period: negotiable", "unknown"],
  [
    "notice",
    "Maximum notice period: 15 days\nNotice period: 30 days",
    "unknown",
  ],
  ["notice", "Contract duration: 15 days", "unknown"],
  ["shifts", "Day shifts are required", "pass"],
  ["shifts", "Shifts:\nMorning and rotational", "pass"],
  ["shifts", "Must be willing to work night shifts", "fail"],
  ["shifts", "Rotating shifts including weekends", "fail"],
  ["shifts", "Day shift required\nWeekend shifts required", "fail"],
  ["shifts", "Day or night shifts", "unknown"],
  ["shifts", "Evening or night shifts", "fail"],
  ["shifts", "24x7 shifts", "unknown"],
  ["shifts", "No night shifts required", "unknown"],
  ["relocation", "Must relocate to PUNE.", "pass"],
  ["relocation", "Relocation to Chennai is mandatory", "fail"],
  ["relocation", "Relocation required", "unknown"],
  ["relocation", "No relocation required", "pass"],
  ["relocation", "Relocation: Not required", "pass"],
  ["relocation", "Relocation assistance provided", "unknown"],
  ["relocation", "Must relocate to Pune or Mumbai", "unknown"],
  ["relocation", "Location: Mumbai", "unknown"],
  ["relocation", "Must relocate to Pune\nNo relocation required", "unknown"],
] as const)("checks %s for %s", (key, text, status) => {
  expect(run(key, text).hardFilters[0].status).toBe(status);
});
it("checks immediate availability and unrestricted relocation", () => {
  expect(
    run("notice", "Immediate joining", { notice: 0 }).hardFilters[0].status,
  ).toBe("pass");
  expect(
    run("relocation", "Relocation:\nYes", { relocation: "no" }).hardFilters[0]
      .status,
  ).toBe("fail");
  expect(
    run("relocation", "Relocation: required", { relocation: "yes" })
      .hardFilters[0].status,
  ).toBe("pass");
  expect(
    run("relocation", "Must relocate to Pune or work remotely", {
      relocation: "no",
    }).hardFilters[0].status,
  ).toBe("unknown");
});
it.each([
  ["notice", "Immediate joiners preferred"],
  ["shifts", "Night shift preferred"],
  ["relocation", "Relocation to Mumbai preferred"],
] as const)("keeps preferred %s separate", (key, text) => {
  const result = run(key, text);
  expect(result.hardFilters).toEqual([]);
  expect(result.preferences[0].status).toBe("fail");
  expect(result.preferences[0].evidence[0].excerpt).toBe(text);
});
it("preserves legacy defaults and rejects invalid active criteria", () => {
  const p = emptyProfile();
  const old: Partial<CandidateProfile> = { ...p };
  const modes: Partial<CandidateProfile["modes"]> = { ...p.modes };
  for (const key of ["notice", "shifts", "relocation"] as const) {
    delete old[key];
    delete modes[key];
    expect(() =>
      parseProfile({ ...p, modes: { ...p.modes, [key]: "required" } }),
    ).toThrow();
  }
  delete old.relocationCities;
  expect(parseProfile({ ...old, modes })).toEqual(p);
  for (const bad of [
    { notice: -1 },
    { notice: 1.5 },
    { shifts: ["any"] },
    { relocation: "selected", relocationCities: [" "] },
    { relocation: "maybe" },
  ])
    expect(() => parseProfile({ ...p, ...bad })).toThrow();
});
