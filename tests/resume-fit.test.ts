import { expect, it } from "vitest";
import { resumeFit, compareFit } from "../src/core/resume-fit";
import { mentions } from "../src/core/skills";

const skills = mentions(
  [
    "Python developer",
    "Preferred skills: Docker, SQL",
    "Required skills: Python, C++, Figma",
  ].map((excerpt) => ({
    source: "manual_text",
    field: "description",
    path: "listing",
    excerpt,
  })),
  ["Figma"],
);

it("uses the strongest explicit requirement and its evidence", () => {
  expect(skills[0].importance).toBe("required");
  expect(skills[0].evidence.excerpt).toContain("Required skills");
  expect(
    compareFit(resumeFit(skills, "Python"), resumeFit(skills, "Docker SQL")),
  ).toBeLessThan(0);
});
it("matches custom skills, ignores partial matches and counts repeats once", () => {
  const fit = resumeFit(skills, "Figma FIGMA C NoSQL");
  expect(fit.matched.map((skill) => skill.name)).toEqual(["Figma"]);
  expect(fit.missing.map((skill) => skill.name)).toContain("C++");
  expect(compareFit(fit, resumeFit(skills, "C++"))).toBe(0);
});
