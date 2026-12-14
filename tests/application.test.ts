import { expect, it } from "vitest";
import {
  changes,
  transition,
  setApplicationDate,
  checkRevision,
} from "../src/application";
import { merge, statuses } from "../src/opportunity-store";
import { manual } from "../src/extraction";
import { localDay } from "../src/follow-up";
function job() {
  return merge(
    undefined,
    { id: "example", url: "", capture: manual("Job"), detail: true },
    1,
  );
}
it.each(statuses)("records only explicit transitions to %s", (s) => {
  const j = job();
  transition(j, s, 100);
  expect(j.status).toBe(s);
  expect(j.appliedOn).toBe(
    s === "Applied" ? localDay(new Date(100)) : undefined,
  );
  expect(changes(job(), j).length).toBe(
    s === "Discovered" ? 0 : s === "Applied" ? 2 : 1,
  );
  transition(j, s, 200);
  expect(j.stageSince).toBe(s === "Discovered" ? 1 : 100);
});
it.each(["2001-02-29", "3000-01-01", "2025-13-01", "bad", "2025-01", null, 0])(
  "rejects invalid application date %s",
  (date) => expect(() => setApplicationDate(job(), date)).toThrow(),
);
it("preserves the actual submission date", () => {
  const j = job();
  setApplicationDate(j, "2020-01-01");
  transition(j, "Interviewing");
  transition(j, "Applied");
  expect(j.appliedOn).toBe("2020-01-01");
});
it("does not copy note bodies", () =>
  expect(changes(job(), { ...job(), notes: "secret" })).toEqual([
    "Notes updated",
  ]));
it("rejects stale writes", () =>
  expect(() => checkRevision({ ...job(), revision: 2 }, 1)).toThrow());
import { applyBulk } from "../src/bulk";
it.each(statuses)("bulk transitions to %s", (status) => {
  const j = job();
  applyBulk(j, "stage", status, 100);
  expect(j.status).toBe(status);
});
it.each([
  ["stage", "fake"],
  ["followUp", "2025-02-29"],
  ["followUp", null],
  ["unknown", ""],
])("rejects invalid %s %s", (op, value) =>
  expect(() => applyBulk(job(), op!, value, 2)).toThrow(),
);
it("keeps follow-ups when archived", () => {
  const j = job();
  applyBulk(j, "followUp", "2030-01-01", 2);
  applyBulk(j, "archive", null, 4);
  expect(j.archivedAt).toBe(4);
  applyBulk(j, "restore", null, 6);
  expect(j.archivedAt).toBeUndefined();
  expect(j.followUp).toBe("2030-01-01");
  applyBulk(j, "clearDate", null, 8);
  expect(j.followUp).toBeUndefined();
});
