import { test, expect } from "vitest";
import { emptyProfile, demoProfile, parseProfile } from "../src/profile";
test("clean start and explicit demo", () => {
  expect(emptyProfile().skills).toHaveLength(0);
  expect(parseProfile(demoProfile())).toEqual(demoProfile());
});
test("storage parsing rejects malformed and unsupported data", () => {
  for (const v of [
    null,
    {},
    [],
    { ...emptyProfile(), version: 2 },
    { ...emptyProfile(), modes: {} },
    { ...emptyProfile(), skills: ["x".repeat(101)] },
  ])
    expect(() => parseProfile(v)).toThrow();
});
test("profile persistence allowlists fields and normalizes duplicates", () => {
  const p = parseProfile({
    ...demoProfile(),
    skills: [" Java ", "java", "SQL"],
    resume: "private",
  });
  expect(p.skills).toEqual(["java", "SQL"]);
  expect(p).not.toHaveProperty("resume");
});
