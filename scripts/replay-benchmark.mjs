import { readFile } from "node:fs/promises";
import { createServer } from "vite";

const directory = new URL("../docs/benchmarks/2026-12-08/", import.meta.url);
const read = async (name) =>
  JSON.parse(await readFile(new URL(name + ".json", directory), "utf8"));
const [cases, profiles, baseline] = await Promise.all(
  ["reference", "profiles", "observations"].map(read),
);
const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: "custom",
});
try {
  const { evaluate } = await server.ssrLoadModule("/src/core/evaluate.ts");
  const { emptyProfile } = await server.ssrLoadModule("/src/profile.ts");
  let correct = 0,
    hardFalsePasses = 0,
    newHardFalsePasses = 0;
  for (const row of cases) {
    const spec = profiles[row.profile];
    const profile = Object.assign(emptyProfile(), spec.settings);
    for (const key of spec.hard) profile.modes[key] = "required";
    for (const key of spec.preferred) profile.modes[key] = "preferred";
    const values = { ...row.fields, description: row.excerpt };
    const evidence = Object.entries(values).map(([field, excerpt]) => ({
      field,
      excerpt,
      source: "user_correction",
      path: field,
    }));
    const result = evaluate(profile, {
      values,
      evidence,
      source: "manual_text",
      corrections: {},
    });
    const old = baseline.find((x) => x.id === row.id).matcher;
    const changes = [];
    for (const [i, key] of [...spec.hard, ...spec.preferred].entries()) {
      const current = result.results.find((x) => x.filter === key);
      if (current.status !== old.filters[key].status)
        changes.push(
          key + " " + old.filters[key].status + " → " + current.status,
        );
      if (
        i < spec.hard.length &&
        current.status === "pass" &&
        row.expected[i] !== "P"
      ) {
        hardFalsePasses++;
        if (old.filters[key].status !== "pass") newHardFalsePasses++;
      }
    }
    const hard = row.expected.slice(0, spec.hard.length);
    const expected = hard.includes("F")
      ? "incompatible"
      : hard.includes("U")
        ? "needs_verification"
        : "meets_requirements";
    if (result.verdict === expected) correct++;
    if (old.verdict !== result.verdict)
      changes.push("verdict " + old.verdict + " → " + result.verdict);
    console.log(row.id, changes.join(", ") || "unchanged");
  }
  console.log({
    cases: cases.length,
    correct,
    hardFalsePasses,
    newHardFalsePasses,
  });
  if (newHardFalsePasses) process.exitCode = 1;
} finally {
  await server.close();
}
