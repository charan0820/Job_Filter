import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import { manual, posting } from "../src/extraction";
import { emptyProfile, parseProfile } from "../src/profile";
import { splitListings } from "../src/import-listings";
import { academicFilters } from "../src/core/model";

function profile() {
  const p = emptyProfile();
  p.degree = ["B.Tech"];
  p.graduationYear = 2026;
  p.cgpa = 7.5;
  for (const key of ["degree", "graduationYear", "cgpa"] as const)
    p.modes[key] = "required";
  return p;
}
const screen = (text: string) =>
  evaluate(profile(), { ...manual(text), corrections: {} });
it("checks all three mandatory criteria and cites the original lines", () => {
  const text =
    "Degree: B.E. / Bachelor of Technology\nEligible batches: 2025–2027\nMinimum CGPA: 7.5/10";
  const r = screen(text);
  expect(r.verdict).toBe("meets_requirements");
  expect(r.hardFilters.map((f) => f.evidence[0].excerpt)).toEqual(
    text.split("\n"),
  );
  expect(
    evaluate(profile(), { ...splitListings(text)[0].capture, corrections: {} }),
  ).toEqual(r);
});
it.each([
  ["Degree: MCA or MBA", "degree", "fail"],
  ["Bachelor's degree required", "degree", "pass"],
  ["B.Tech in Computer Science", "degree", "unknown"],
  ["B.Tech or equivalent experience", "degree", "unknown"],
  ["Batch: 2024, 2027", "graduationYear", "fail"],
  ["2026 batch only", "graduationYear", "pass"],
  ["Graduation year: 2025 or 2026", "graduationYear", "pass"],
  ["Applications close in 2026", "graduationYear", "unknown"],
  ["CGPA >= 8", "cgpa", "fail"],
  ["7.5+ CGPA", "cgpa", "pass"],
  ["CGPA: 3.5/4", "cgpa", "unknown"],
  ["CGPA: 3.5", "cgpa", "unknown"],
  ["CGPA: 3.5/10", "cgpa", "pass"],
  ["Minimum CGPA: 7 or 70%", "cgpa", "unknown"],
  ["CGPA: 7\nCGPA: 8", "cgpa", "unknown"],
] as const)("%s", (text, key, status) => {
  expect(screen(text).hardFilters.find((f) => f.filter === key)?.status).toBe(
    status,
  );
});
it("keeps employer preferences separate and reads structured education", () => {
  const r = evaluate(profile(), {
    ...posting({
      educationRequirements: "B.Tech",
      description: "Batch: 2026\nPreferred qualifications:\nCGPA: 9",
    }),
    corrections: {},
  });
  expect(r.verdict).toBe("meets_requirements");
  expect(r.preferences[0]).toMatchObject({ filter: "cgpa", status: "fail" });
  expect(r.hardFilters[0].evidence[0].path).toBe("educationRequirements");
});
it("upgrades older profiles and rejects missing or invalid values", () => {
  const old = JSON.parse(JSON.stringify(emptyProfile()));
  for (const k of academicFilters) {
    delete old[k];
    delete old.modes[k];
  }
  expect(parseProfile(old)).toEqual(emptyProfile());
  for (const bad of [
    { degree: [] },
    { graduationYear: 2025.5 },
    { cgpa: 11 },
    { cgpa: null },
    { cgpa: NaN },
  ])
    expect(() => parseProfile({ ...profile(), ...bad })).toThrow();
});
