import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import type { Mode } from "../src/core/model";
import { emptyProfile, parseProfile } from "../src/profile";
import { manual } from "../src/extraction";

function run(text: string, maximum: number, mode: Mode = "required") {
  const profile = emptyProfile();
  profile.agreement = maximum;
  profile.modes.agreement = mode;
  return evaluate(parseProfile(profile), { ...manual(text), corrections: {} });
}

it.each([
  ["Service bond: 2 years", 12, "fail"],
  ["Service agreement: 1.5 years", 18, "pass"],
  ["Service agreement:\n18 months", 17, "fail"],
  ["Minimum service period of one year", 12, "pass"],
  ["Candidates must sign a two-year service agreement.", 23, "fail"],
  ["You must sign a service bond for a period of 12 months", 12, "pass"],
  ["Employees are required to serve a minimum of 2 years", 12, "fail"],
  ["Must commit to at least six months", 6, "pass"],
  ["1 yr employment bond mandatory", 0, "fail"],
  ["Training bond period - 12 months", 0, "fail"],
  ["Bond required", 0, "fail"],
  ["Service agreement is mandatory", 12, "unknown"],
  ["Bond: yes", 0, "fail"],
  ["No service bond required", 0, "pass"],
  ["There is no bond.", 0, "pass"],
  ["Bond: No", 0, "pass"],
  ["Service agreement is not required", 0, "pass"],
  ["Bond-free", 0, "pass"],
  ["Service bond: 1 year\nBond period: 12 months", 12, "pass"],
  ["No bond\nService agreement: 1 year", 24, "unknown"],
  ["Service bond: 1 year\nService bond: 2 years", 24, "unknown"],
  ["Bond: 1-2 years", 12, "unknown"],
  ["Bond: 6 months if training is provided", 0, "unknown"],
  ["Service agreement: 12 months plus training period", 12, "unknown"],
  ["Bond amount: INR 50,000", 0, "unknown"],
  ["Employment agreement: 1 year", 0, "unknown"],
  ["Probation: 6 months", 0, "unknown"],
  ["Internship duration: 12 months", 0, "unknown"],
  ["Analyze government bond markets", 0, "unknown"],
] as const)("screens %s against %i months", (text, months, status) => {
  const row = run(text, months).hardFilters[0];
  expect(row.status).toBe(status);
  if (status !== "unknown")
    expect(row.evidence.map((e) => e.excerpt).join("\n")).toBe(text);
});

it("separates preferred, required and ignored terms", () => {
  const result = run("Service agreement: 6 months\n2 year bond preferred", 6);
  expect(result.verdict).toBe("meets_requirements");
  expect(result.preferences[0].status).toBe("fail");
  expect(run("Bond: 1 year", 0, "preferred").preferences[0].status).toBe(
    "fail",
  );
  expect(run("Bond: 1 year", 0, "ignored").hardFilters).toEqual([]);
});

it("keeps older profiles opted out and requires whole months when enabled", () => {
  const { agreement, ...old } = emptyProfile();
  const { agreement: mode, ...modes } = old.modes;
  expect(parseProfile({ ...old, modes })).toMatchObject({
    agreement,
    modes: { agreement: mode },
  });
  for (const value of [null, undefined, NaN, Infinity, -1, 0.5, "12"])
    expect(() =>
      parseProfile({
        ...old,
        modes: { ...modes, agreement: "required" },
        agreement: value,
      }),
    ).toThrow();
});
