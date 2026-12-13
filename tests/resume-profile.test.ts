import { it, expect } from "vitest";
import { resumeSections, resumeSuggestions } from "../src/resume-profile";
const now = new Date(2026, 5, 15);
it("groups evidence by explicit headings and stops at unrelated sections", () => {
  const text =
    "Experience\nDeveloper Jan 2023 - Dec 2023\nInternship Experience:\nAnalyst Intern\nJan 2022 - Dec 2022\nTechnical Projects\nDashboard\nCertificates\nVendor credential\nSkills\nSQL";
  expect(resumeSections(text)).toEqual([
    {
      heading: "Professional experience",
      lines: ["Developer Jan 2023 - Dec 2023"],
    },
    {
      heading: "Internships",
      lines: ["Analyst Intern", "Jan 2022 - Dec 2022"],
    },
    { heading: "Projects", lines: ["Dashboard"] },
    { heading: "Certifications", lines: ["Vendor credential"] },
  ]);
  expect(values(text).experienceYears).toBe("1");
});
it("reads a college date range before the degree and ignores school ranges", () => {
  expect(
    values(
      "Education\nWest University | Aug 2021 - Jun 2025\nB.Sc in Data Science\nHigher Secondary School\n2019 - 2021",
    ),
  ).toEqual({ degree: "B.Sc", branch: "Data Science", graduationYear: "2025" });
});
it("accepts explicit whole years plus months without guessing from a technical skill", () => {
  expect(values("Total experience: 2 years 6 months")).toEqual({
    experienceYears: "2.5",
  });
  expect(values("3 years of professional experience")).toEqual({
    experienceYears: "3",
  });
  expect(values("Total experience: 1.5 years 6 months")).toEqual({});
});
const values = (text: string) =>
  Object.fromEntries(
    resumeSuggestions(text, now).map((s) => [s.field, s.value]),
  );
it("uses degree-linked dates, branch and graduation labels", () => {
  expect(
    values(
      "EDUCATION\nBachelor of Technology in Computer Science and Engineering\nAug 2021 – May 2025\nCGPA: 8.31/10",
    ),
  ).toEqual({
    degree: "B.Tech",
    branch: "Computer Science and Engineering",
    graduationYear: "2025",
    cgpa: "8.31",
  });
  expect(values("B.E. (ECE)\nExpected Graduation: June 2027")).toEqual({
    degree: "B.E.",
    branch: "ECE",
    graduationYear: "2027",
  });
});
it("keeps distinct education options and evidence", () => {
  const result = resumeSuggestions(
    "Education\nB.Tech CSE 2019-2023\nCGPA 8.1\nM.Tech CSE 2023-2025\nCGPA 9.1",
  );
  expect(
    result.filter((s) => s.field === "degree").map((s) => s.value),
  ).toEqual(["B.Tech", "M.Tech"]);
  expect(result.find((s) => s.value === "9.1")?.evidence).toContain("M.Tech");
});
it.each([
  "GPA: 3.6/4",
  "CGPA: 3.99",
  "CGPA: 8.8/9",
  "CGPA: 9%",
  "CGPA: 11/10",
  "CGPA 88%",
  "CGPA 10.5",
  "CGPA: 3.7 out of 4",
])("skips unsupported grades %s", (line) =>
  expect(values(line)).not.toHaveProperty("cgpa"),
);
it("does not treat projects, graduation dates or internships as professional experience", () => {
  expect(
    values(
      "Education\nB.Tech 2021-2025\nWork experience\nSummer Intern\nMay 2022 – Aug 2022\nProjects\nJan 2024 - Present\nInternships\nJan 2020 - Dec 2021",
    ),
  ).not.toHaveProperty("experienceYears");
});
it("unions overlapping work months and excludes gaps, future and reversed intervals", () => {
  const text =
    "Professional Experience\nDeveloper Jan 2023 - Dec 2023\nEngineer Jul 2023 – Jun 2024\nContractor 01/2026 to Present\n2020 - 2021\nFeb 2027 - Mar 2028\nOct 2025 - Jan 2024";
  expect(values(text)).toEqual({ experienceYears: "2" });
  expect(resumeSuggestions(text, now)[0].note).toContain("24 distinct");
});
it("separates a stated total from estimated months", () => {
  const found = resumeSuggestions(
    "Total work experience: 2 years and 6 months\nEmployment History\nEngineer January 2024 - December 2024",
    now,
  );
  expect(found.map((s) => s.value)).toEqual(["2.5", "1"]);
  expect(values("3 years of Python experience\nProjects\n2022 - 2025")).toEqual(
    {},
  );
});
it("bounds input and suggestion counts", () => {
  expect(() => resumeSuggestions("x".repeat(64001))).toThrow();
  expect(
    resumeSuggestions(
      Array.from(
        { length: 20 },
        (_, i) => "Graduation year: " + (2020 + i),
      ).join("\n"),
    ),
  ).toHaveLength(6);
});
