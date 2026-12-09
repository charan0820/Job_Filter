import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import { manual, posting } from "../src/extraction";
import { emptyProfile, parseProfile } from "../src/profile";
import type { CandidateProfile } from "../src/core/model";

function candidate() {
  const p = emptyProfile();
  p.branch = "CSE";
  p.backlogs = 0;
  p.clearedBacklogs = true;
  p.studentStatus = "final";
  for (const key of ["branch", "backlogs", "studentStatus"] as const)
    p.modes[key] = "required";
  return p;
}
function screen(text: string, overrides: Partial<CandidateProfile> = {}) {
  return evaluate(
    { ...candidate(), ...overrides },
    { ...manual(text), corrections: {} },
  );
}
it.each([
  ["Eligible branches: ECE / Computer Science & Engineering", "branch", "pass"],
  ["B.Tech (CSE)", "branch", "pass"],
  ["Specialisation: IT", "branch", "fail"],
  ["Branch: Computer Science", "branch", "unknown"],
  ["Branches: IT or related fields", "branch", "unknown"],
  ["Any branch", "branch", "pass"],
  ["Work in our branch office", "branch", "unknown"],
  ["No standing arrears", "backlogs", "pass"],
  ["No backlogs", "backlogs", "unknown"],
  ["No history of backlogs", "backlogs", "fail"],
  ["No active backlogs at joining", "backlogs", "unknown"],
  ["Final-year students only", "studentStatus", "pass"],
  ["Must be currently enrolled", "studentStatus", "pass"],
  ["Graduates only", "studentStatus", "fail"],
  ["Graduates can apply", "studentStatus", "unknown"],
  ["Recent graduates", "studentStatus", "unknown"],
  ["Final year students or graduates", "studentStatus", "pass"],
  ["Final year students only\nGraduates only", "studentStatus", "unknown"],
] as const)("%s", (text, key, status) => {
  expect(screen(text).hardFilters.find((r) => r.filter === key)?.status).toBe(
    status,
  );
});
it("uses active limits and verifies unspecified history", () => {
  const check = (
    text: string,
    backlogs: number,
    clearedBacklogs: boolean | null,
  ) => screen(text, { backlogs, clearedBacklogs }).hardFilters[1].status;
  expect(check("Up to 2 active backlogs allowed", 2, true)).toBe("pass");
  expect(check("Maximum of 2 active backlogs", 3, false)).toBe("fail");
  expect(check("No backlogs", 0, false)).toBe("pass");
  expect(check("No history of backlogs", 0, null)).toBe("unknown");
  expect(check("No active backlogs", 1, null)).toBe("fail");
});
it("handles alternatives, preferences and structured evidence", () => {
  const p = candidate();
  p.degree = ["B.Tech"];
  p.modes.degree = "required";
  const r = evaluate(p, {
    ...posting({
      educationRequirements: "B.Tech in CSE",
      description: "No active backlogs\nGraduates preferred",
    }),
    corrections: {},
  });
  expect(r.verdict).toBe("meets_requirements");
  expect(r.preferences[0]).toMatchObject({
    filter: "studentStatus",
    status: "fail",
  });
  expect(
    r.hardFilters.find((f) => f.filter === "branch")?.evidence[0],
  ).toMatchObject({ path: "educationRequirements", excerpt: "B.Tech in CSE" });
  expect(
    screen("Final year students only", { studentStatus: "enrolled" })
      .hardFilters[2].status,
  ).toBe("fail");
  expect(
    screen("Current students only", { studentStatus: "graduated" })
      .hardFilters[2].status,
  ).toBe("fail");
});
it("validates saved values and preserves older academic profiles", () => {
  expect(parseProfile(candidate())).toEqual(candidate());
  const old = JSON.parse(JSON.stringify(candidate()));
  for (const k of ["studentStatus", "backlogs", "branch", "clearedBacklogs"]) {
    delete old[k];
    delete old.modes[k];
  }
  expect(parseProfile(old)).toEqual(emptyProfile());
  for (const bad of [
    { branch: " " },
    { backlogs: -1 },
    { backlogs: 1.2 },
    { backlogs: null },
    { clearedBacklogs: "false" },
    { studentStatus: "constructor" },
    { studentStatus: null },
  ])
    expect(() => parseProfile({ ...candidate(), ...bad })).toThrow();
});
it("checks a shared branch restriction without treating a backlog rule as a student rule", () => {
  const p = candidate();
  p.degree = ["B.Tech"];
  p.modes.degree = "required";
  const listing = manual(
    "B.E. / B.Tech in IT or CSE\nStudents must have no active backlogs\nFinal-year students only",
  );
  expect(evaluate(p, { ...listing, corrections: {} }).verdict).toBe(
    "meets_requirements",
  );
});
