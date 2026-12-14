import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import type { Mode } from "../src/core/model";
import { emptyProfile, parseProfile } from "../src/profile";
import { manual } from "../src/extraction";

function run(text: string, months: number, mode: Mode = "required") {
  const p = emptyProfile();
  p.educationGap = months;
  p.modes.educationGap = mode;
  return evaluate(parseProfile(p), { ...manual(text), corrections: {} });
}
it.each([
  ["No education gaps allowed.", 0, "pass"],
  ["No gaps in education", 1, "fail"],
  ["Education gap: 0 months", 1, "fail"],
  ["Maximum 2 years of gap in education", 24, "pass"],
  ["No gap in education of more than 1 year", 13, "fail"],
  ["Study gap less than 1 year\nMaximum education gap: 11 months", 11, "pass"],
  ["Academic breaks are not permitted.", 6, "fail"],
  ["Maximum education gap: 2 years", 24, "pass"],
  ["Maximum educational gap of 2 years is allowed", 25, "fail"],
  ["A maximum of one year gap in studies is allowed.", 13, "fail"],
  ["Education gap should not exceed 12 months", 12, "pass"],
  ["Academic gap of up to 1.5 years is allowed", 19, "fail"],
  ["Study gap less than 1 year", 12, "fail"],
  ["Education gap:\nUp to 6 months", 6, "pass"],
  ["Gap in education of 2 years allowed", 23, "pass"],
  ["No employment gaps allowed", 1, "unknown"],
  ["Maximum career gap: 6 months", 1, "unknown"],
  ["Maximum gap in education: 12 months per break", 16, "unknown"],
  ["Education gap of 2 years", 12, "unknown"],
  ["No education gap unless medically justified", 4, "unknown"],
  [
    "Maximum education gap: 1 year\nMaximum education gap: 2 years",
    0,
    "unknown",
  ],
  ["Education gap not required", 12, "unknown"],
] as const)("checks %s", (text, months, status) => {
  const row = run(text, months).hardFilters[0];
  expect(row.status).toBe(status);
  for (const e of row.evidence) expect(text).toContain(e.excerpt);
});
it("separates employer and candidate preferences", () => {
  const r = run("Maximum education gap: 1 year\nNo academic gaps preferred", 6);
  expect(r.verdict).toBe("meets_requirements");
  expect(r.preferences[0].status).toBe("fail");
  expect(run("No academic gaps", 3, "preferred").preferences[0].status).toBe(
    "fail",
  );
  expect(run("No academic gaps", 3, "ignored").hardFilters).toEqual([]);
});
it("defaults legacy profiles to ignored and validates whole months", () => {
  const { educationGap, ...old } = emptyProfile();
  const { educationGap: mode, ...modes } = old.modes;
  expect(parseProfile({ ...old, modes })).toMatchObject({
    educationGap,
    modes: { educationGap: mode },
  });
  for (const value of [null, -1, 1.5, NaN, Infinity, "0"])
    expect(() =>
      parseProfile({
        ...old,
        modes: { ...modes, educationGap: "required" },
        educationGap: value,
      }),
    ).toThrow();
});
