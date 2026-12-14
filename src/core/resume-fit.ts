import { clean, type SkillMention } from "./model";
import { mentions } from "./skills";

export function resumeFit(skills: SkillMention[], text: string) {
  const names = skills.map((skill) => skill.name);
  const found = mentions(
    [{ source: "manual_text", field: "skills", path: "résumé", excerpt: text }],
    names,
  );
  const terms = new Set(found.map((skill) => clean(skill.name)));
  const matched = skills.filter((skill) => terms.has(clean(skill.name)));
  const missing = skills.filter((skill) => !terms.has(clean(skill.name)));
  return {
    matched,
    missing,
    required: matched.filter((skill) => skill.importance === "required").length,
    preferred: matched.filter((skill) => skill.importance === "preferred")
      .length,
  };
}

type Fit = ReturnType<typeof resumeFit>;
export function compareFit(a: Fit, b: Fit) {
  return (
    b.required - a.required ||
    b.preferred - a.preferred ||
    b.matched.length - a.matched.length
  );
}
