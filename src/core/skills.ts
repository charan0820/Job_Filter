import { clean, type Evidence, type SkillMention } from "./model";
export const vocabulary = [
  "Python",
  "JavaScript",
  "TypeScript",
  "Java",
  "C++",
  "C#",
  "C",
  ".NET",
  "Node.js",
  "PostgreSQL",
  "NoSQL",
  "SQL",
  "React Native",
  "React",
  "HTML",
  "CSS",
  "Git",
  "Docker",
  "Kubernetes",
  "TensorFlow",
  "PyTorch",
  "Go",
  "Rust",
];
export const escapePattern = (s: string) =>
  s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function mentions(
  evidence: Evidence[],
  profile: string[] = [],
  displayText?: string[],
): SkillMention[] {
  const names = new Map([...vocabulary, ...profile].map((s) => [clean(s), s]));
  const terms = [...names.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escapePattern);
  const pattern = new RegExp(
    "(?<![\\p{L}\\p{N}_+#.])(" +
      terms.join("|") +
      ")(?![\\p{L}\\p{N}_+#]|\\.[\\p{L}\\p{N}])",
    "giu",
  );
  const found = new Map<string, SkillMention>();
  for (const [index, e] of evidence.entries()) {
    const text = displayText?.[index] ?? e.excerpt;
    for (const match of text.matchAll(pattern)) {
      const key = clean(match[0]);
      const importance = /^(?:required skills|skills required)\s*:/i.test(text)
        ? "required"
        : /^preferred skills\s*:/i.test(text)
          ? "preferred"
          : "mentioned";
      const prior = found.get(key);
      if (!prior || skillPriority[importance] > skillPriority[prior.importance])
        found.set(key, { name: names.get(key)!, importance, evidence: e });
    }
  }
  return [...found.values()];
}

const skillPriority = { required: 2, preferred: 1, mentioned: 0 };
