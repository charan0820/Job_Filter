import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import { manual } from "../src/extraction";
import { emptyProfile, parseProfile } from "../src/profile";
import type { Mode } from "../src/core/model";

function screen(
  text: string,
  certifications = ["PMP"],
  complete = true,
  mode: Mode = "required",
) {
  const p = emptyProfile();
  p.modes.certifications = mode;
  p.certifications = certifications;
  p.certificationsComplete = complete;
  return evaluate(parseProfile(p), { ...manual(text), corrections: {} });
}
it.each([
  ["PMP certification is required.", "pass"],
  ["Must hold a valid PMP certification.", "pass"],
  ["Required certification: Project Management Professional (PMP)", "pass"],
  ["Required certifications:\n• PMP", "pass"],
  ["PMP or CISSP required", "pass"],
  ["PMP and CISSP required", "fail"],
  ["Required certifications: PMP, CCNA", "fail"],
  ["No certifications required.", "pass"],
  ["Certification not required.", "pass"],
  ["CISSP required.", "fail"],
  ["PMP or equivalent certification required", "unknown"],
  ["PMP certification required within 90 days", "unknown"],
  ["Candidates must be certified in cloud computing", "unknown"],
  ["Certifications: PMP", "unknown"],
  ["No eligibility details", "unknown"],
] as const)("evaluates %s", (text, status) => {
  expect(screen(text).hardFilters[0].status).toBe(status);
});
it("uses exact credentials and keeps levels distinct", () => {
  expect(
    screen(
      "Required certification: AWS Certified Solutions Architect – Professional",
      ["AWS Certified Solutions Architect - Associate"],
    ).verdict,
  ).toBe("incompatible");
  expect(
    screen(
      "Required certification: AWS Certified Solutions Architect – Associate",
      ["AWS Certified Solutions Architect - Associate"],
    ).verdict,
  ).toBe("meets_requirements");
});
it("keeps preferred credentials and their evidence separate", () => {
  const result = screen("PMP required.\nPreferred certifications:\nCCNA");
  expect(result.verdict).toBe("meets_requirements");
  expect(result.preferences[0].status).toBe("fail");
  expect(result.preferences[0].evidence.map((e) => e.excerpt)).toEqual([
    "Preferred certifications:",
    "CCNA",
  ]);
  expect(screen("PMP preferred").hardFilters).toEqual([]);
  expect(
    screen("PMP required", [], true, "preferred").preferences[0].status,
  ).toBe("fail");
  expect(screen("PMP required", [], true, "ignored").hardFilters).toEqual([]);
});
it("distinguishes a partial list from confirmed absence", () => {
  expect(screen("CCNA required", ["PMP"], false).verdict).toBe(
    "needs_verification",
  );
  expect(screen("CCNA required", [], true).verdict).toBe("incompatible");
  expect(screen("PMP required", ["pmp"], false).verdict).toBe(
    "meets_requirements",
  );
});
it("ends the credential list before unrelated requirements and recognizes optional wording", () => {
  const result = screen(
    "Required certifications:\nPMP\nLocation: Pune\n3 years of Java required.\nCCNA certification preferred, but not required.",
  );
  expect(result.verdict).toBe("meets_requirements");
  expect(result.hardFilters).toHaveLength(1);
  expect(result.preferences[0].status).toBe("fail");
});
it("accepts legacy profiles and rejects invalid certification data", () => {
  const { certifications, certificationsComplete, ...legacy } = emptyProfile();
  const { certifications: mode, ...modes } = legacy.modes;
  expect(parseProfile({ ...legacy, modes })).toMatchObject({
    certifications,
    certificationsComplete,
    modes: { certifications: mode },
  });
  expect(() =>
    parseProfile({ ...emptyProfile(), certificationsComplete: "true" }),
  ).toThrow();
  expect(() =>
    parseProfile({ ...emptyProfile(), certifications: [""] }),
  ).toThrow();
});
