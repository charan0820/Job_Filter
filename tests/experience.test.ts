import { describe, expect, it } from "vitest";
import { emptyProfile, parseProfile } from "../src/profile";
import { extract, manual } from "../src/extraction";
import { evaluate } from "../src/core/evaluate";
import type { Mode } from "../src/core/model";

function profile(years = 2, mode: Mode = "required") {
  const p = emptyProfile();
  p.experienceYears = years;
  p.modes.experience = mode;
  p.skills = ["Java"];
  return p;
}
function run(text: string, years = 2, mode: Mode = "required") {
  return evaluate(profile(years, mode), { ...manual(text), corrections: {} });
}
describe("professional experience", () => {
  it.each([
    [
      "Entry level\n3+ years of professional experience required",
      2,
      "incompatible",
    ],
    ["Three years of work experience required.", 3, "meets_requirements"],
    ["No prior experience required.", 0, "meets_requirements"],
    ["Experience: 18 months", 1.5, "meets_requirements"],
    ["Advertised experience range: 4 - 9 years", 0, "incompatible"],
    ["Advertised experience range: 0 - 1 years", 0, "meets_requirements"],
    ["Advertised experience range: 4 - 9 years", 10, "needs_verification"],
    ["18 months of experience required.", 1.4, "incompatible"],
    ["3 years of Java required", 8, "needs_verification"],
    ["3 years of experience in Java required", 0, "needs_verification"],
    ["Senior backend developer", 12, "needs_verification"],
    ["A degree or three years of experience required", 5, "needs_verification"],
    ["Work experience: 2–4 years", 4, "needs_verification"],
  ] as const)("evaluates %s", (text, years, verdict) => {
    const r = run(text, years);
    expect(r.verdict).toBe(verdict);
    expect(r.hardFilters[0].filter).toBe("experience");
    if (r.hardFilters[0].reasonCode !== "EXPERIENCE_MISSING")
      expect(
        r.hardFilters[0].evidence.every((e) => text.includes(e.excerpt)),
      ).toBe(true);
  });
  it("keeps explicitly optional wording out of required criteria", () => {
    const r = run("3 years of experience preferred, but not required.");
    expect(r.hardFilters).toHaveLength(0);
    expect(r.preferences[0].status).toBe("fail");
  });
  it("retains skill scope from the preceding heading", () => {
    const r = run("Java experience:\n3 years required", 5);
    expect(r.verdict).toBe("needs_verification");
    expect(r.hardFilters[0].evidence[0].excerpt).toContain("Java experience:");
  });
  it("keeps employer preferences out of the mandatory verdict", () => {
    const r = run("3 years preferred");
    expect(r.hardFilters).toHaveLength(0);
    expect(r.preferences[0]).toMatchObject({
      status: "fail",
      mode: "preferred",
      evidence: [{ excerpt: "3 years preferred" }],
    });
    expect(r.verdict).toBe("no_requirements_configured");
  });
  it("keeps the mandatory minimum and preferred qualification separately", () => {
    const r = run(
      "Required qualifications:\n2 years of experience\nPreferred qualifications:\n5 years of experience",
    );
    expect(r.verdict).toBe("meets_requirements");
    expect(r.preferences[0].status).toBe("fail");
    expect(r.preferences[0].evidence[0].excerpt).toContain(
      "Preferred qualifications:",
    );
  });
  it("respects candidate preferred and ignored modes", () => {
    expect(run("3+ years required", 1, "preferred").preferences[0].status).toBe(
      "fail",
    );
    expect(run("3+ years required", 1, "ignored").preferences).toHaveLength(0);
  });
  it("preserves competing evidence when reviewing a correction", () => {
    const r = evaluate(profile(), {
      ...manual("3 years required"),
      corrections: { experience: "2 years" },
    });
    expect(r.hardFilters[0]).toMatchObject({
      status: "unknown",
      reasonCode: "EXPERIENCE_CONFLICT",
    });
    expect(r.hardFilters[0].evidence.map((e) => e.source)).toEqual([
      "manual_text",
      "user_correction",
    ]);
  });
  it("reads a structured month minimum with original provenance", () => {
    const r = extract(
      [
        JSON.stringify({
          "@type": "JobPosting",
          experienceRequirements: {
            "@type": "OccupationalExperienceRequirements",
            monthsOfExperience: 18,
          },
        }),
      ],
      "",
    );
    if (r.kind !== "success") throw Error("capture failed");
    const result = evaluate(profile(1.5), { ...r.listing, corrections: {} });
    expect(result.hardFilters[0]).toMatchObject({
      status: "pass",
      evidence: [
        { excerpt: "18", path: "experienceRequirements.monthsOfExperience" },
      ],
    });
  });
  it("reads legacy profiles without activating the new rule", () => {
    const { experienceYears, ...old } = profile();
    const { experience, ...modes } = old.modes;
    expect(experienceYears).toBe(2);
    expect(experience).toBe("required");
    expect(parseProfile({ ...old, modes })).toMatchObject({
      experienceYears: null,
      modes: { experience: "ignored" },
      skills: ["Java"],
    });
  });
  it.each([null, -1, Infinity, NaN, 101, "2"])(
    "rejects invalid enabled years %s",
    (years) => {
      expect(() =>
        parseProfile({ ...profile(), experienceYears: years }),
      ).toThrow();
    },
  );
});
