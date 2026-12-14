import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import { manual } from "../src/extraction";
import { emptyProfile, parseProfile } from "../src/profile";
import type { Mode } from "../src/core/model";

const marks = { class10: 80, class12: 65, graduation: 70.5 };
function run(text: string, mode: Mode = "required") {
  const p = emptyProfile();
  p.marks = { ...marks };
  p.modes.marks = mode;
  return evaluate(parseProfile(p), { ...manual(text), corrections: {} });
}
it.each([
  ["Minimum 80% marks in Class 10", "pass"],
  ["Class XII: 65% and above", "pass"],
  ["12th percentage >= 65.01%", "fail"],
  ["At least 70.5% in graduation", "pass"],
  ["Above 70.5% in graduation", "fail"],
  ["Graduation: 70.51%", "fail"],
  ["Minimum 60% in 10th, 12th and graduation", "pass"],
  ["Minimum of 70% in X and XII", "fail"],
  ["70% or higher in Class 10 and 12", "fail"],
  ["Class X and XII: 65%", "pass"],
  ["Class 10: 75%, Class 12: 65% and Graduation: 70%", "pass"],
  ["Class 10: 85%, Class 12: 60%", "fail"],
  ["Class 10: 90%\nClass 10: 60%", "unknown"],
  ["Graduation: 75% or 7 CGPA", "unknown"],
  ["Graduation: 101%", "unknown"],
  ["Minimum 70% in 12th or graduation", "unknown"],
  ["Minimum 60% throughout academics", "unknown"],
  ["75% travel required", "unknown"],
  ["CGPA: 7.5/10", "unknown"],
] as const)("checks %s", (text, status) => {
  expect(run(text).hardFilters[0].status).toBe(status);
});
it("preserves mandatory and preferred evidence", () => {
  const r = run("10th: 75%\nPreferred qualifications:\nGraduation: 85%");
  expect(r.verdict).toBe("meets_requirements");
  expect(r.preferences[0].status).toBe("fail");
  expect(r.preferences[0].evidence.map((e) => e.excerpt)).toEqual([
    "Preferred qualifications:",
    "Graduation: 85%",
  ]);
  expect(run("12th: 90%", "preferred").preferences[0].status).toBe("fail");
  expect(run("12th: 90%", "ignored").hardFilters).toEqual([]);
});
it("checks disclosed stages only and distinguishes unknown from zero", () => {
  const p = emptyProfile();
  p.modes.marks = "required";
  p.marks.class10 = 0;
  const verdict = (text: string) =>
    evaluate(parseProfile(p), { ...manual(text), corrections: {} }).verdict;
  expect(verdict("Class 10: 0%")).toBe("meets_requirements");
  expect(verdict("12th: 60%")).toBe("needs_verification");
  expect(verdict("Minimum 60% in 10th and 12th")).toBe("incompatible");
});
it("loads older profiles and rejects invalid percentage values", () => {
  const { marks: defaults, ...old } = emptyProfile();
  const { marks: mode, ...modes } = old.modes;
  expect(parseProfile({ ...old, modes })).toMatchObject({
    marks: defaults,
    modes: { marks: mode },
  });
  for (const value of [-1, 100.1, NaN, Infinity, "80", null])
    expect(() =>
      parseProfile({
        ...old,
        modes: { ...modes, marks: "required" },
        marks: { class10: value },
      }),
    ).toThrow();
});
