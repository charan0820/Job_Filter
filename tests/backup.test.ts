import { it, expect } from "vitest";
import { serialize, deserialize } from "../src/backup-crypto";
import { validate, preview, portable } from "../src/backup";
import { merge } from "../src/opportunity-store";
import { manual } from "../src/extraction";
function fixture() {
  const job = merge(
    undefined,
    {
      id: "example",
      url: "https://example.com/job",
      detail: true,
      capture: manual("Developer"),
    },
    100,
  );
  return {
    format: "job-lens",
    version: 1,
    jobs: [{ ...job, notes: "private", archivedAt: 200 }],
    activity: [{ id: "event", jobId: job.id, at: 100, message: "Added" }],
    interviews: [],
  };
}
it("protects and authenticates a backup", async () => {
  const data = fixture(),
    pass = "test password";
  const text = await serialize(data, pass);
  expect(text).not.toContain("private");
  expect(await deserialize(text, pass)).toEqual(data);
  await expect(deserialize(text, "incorrect")).rejects.toThrow();
  const envelope = JSON.parse(text);
  envelope.data =
    (envelope.data.startsWith("A") ? "B" : "A") + envelope.data.slice(1);
  await expect(deserialize(JSON.stringify(envelope), pass)).rejects.toThrow();
});
it("round trips explicit plain JSON without derived scores", async () => {
  const data = fixture();
  expect(validate(await deserialize(await serialize(data), ""))).toEqual(data);
  expect(
    portable({ ...data.jobs[0]!, profileKey: "cached" }),
  ).not.toHaveProperty("profileKey");
});
it.each([
  { url: "javascript:alert(1)" },
  { apply: "https://a:b@example.org" },
  { status: "unknown" },
  { firstSeen: -1 },
  { reminders: { deadline: [-1] } },
  { followUp: "2026-02-29" },
  { capture: {} },
  { corrections: { x: "a" } },
  { profileKey: "cached" },
  { evaluation: {} },
  { id: "" },
])("rejects invalid records %j", (patch) => {
  const data = fixture();
  Object.assign(data.jobs[0]!, patch);
  expect(() => validate(data)).toThrow();
});
it("rejects orphan activity and duplicates", () => {
  const data = fixture();
  expect(() => validate({ ...data, jobs: [] })).toThrow();
  expect(() =>
    validate({ ...data, jobs: data.jobs.concat(data.jobs) }),
  ).toThrow();
});
it("previews unchanged, added, and conflicting records including history", () => {
  const data = fixture();
  expect(preview(data, data)[0]?.kind).toBe("same");
  expect(preview({ ...data, jobs: [] }, data)[0]?.kind).toBe("new");
  expect(preview({ ...data, activity: [] }, data)[0]?.kind).toBe("conflict");
  const other = fixture();
  other.jobs[0]!.id = "alias";
  expect(preview(data, other)[0]?.localId).toBe("example");
});
it("does not restore access preferences", () => {
  const data = validate({
    ...fixture(),
    settings: {
      desktopReminders: true,
      pilotDiscovery: true,
      rankingPreset: "pay",
    },
  });
  expect(data.settings).toHaveProperty("rankingPreset", "pay");
  expect(data.settings).not.toHaveProperty("desktopReminders");
  expect(data.settings).not.toHaveProperty("pilotDiscovery");
});
