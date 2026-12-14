import { it, expect } from "vitest";
import { agenda, agendaGroup, reminderPlan } from "../src/agenda";
import { merge, statuses } from "../src/opportunity-store";
import { manual } from "../src/extraction";
import { type Interview, outcomes } from "../src/interviews";
const job = merge(
  undefined,
  { id: "a", url: "", capture: manual("Deadline: 2030-01-12"), detail: true },
  1,
);
const now = Date.parse("2030-01-10T10:00:00");
const round = {
  id: "round",
  jobId: "a",
  name: "Intro",
  at: now + 7200000,
  minutes: 60,
  outcome: "Scheduled",
} as Interview;
it.each(statuses)("checks deadline eligibility for %s", (status) =>
  expect(agenda([{ ...job, status }], [], now)).toHaveLength(
    ["Saved", "Considering"].includes(status) ? 1 : 0,
  ),
);
it.each(outcomes)("includes only scheduled rounds · %s", (outcome) =>
  expect(agenda([job], [{ ...round, outcome }], now)).toHaveLength(
    outcome === "Scheduled" ? 1 : 0,
  ),
);
it.each([
  [9, "Overdue"],
  [10, "Today"],
  [11, "Tomorrow"],
  [12, "Next seven days"],
  [17, "Next seven days"],
  [18, "Later"],
] as const)("groups day %i", (d, title) =>
  expect(agendaGroup(new Date(2030, 0, d).getTime(), new Date(now))).toBe(
    title,
  ),
);
it("suppresses archive", () =>
  expect(
    agenda(
      [{ ...job, archivedAt: 2, followUp: "2030-01-10", status: "Saved" }],
      [round],
      now,
    ),
  ).toEqual([]));
it("preserves interview after closure", () =>
  expect(
    agenda([{ ...job, manualClosed: true, status: "Saved" }], [round], now),
  ).toHaveLength(1));
it("preserves muted events without delivery", () =>
  expect(
    reminderPlan(
      agenda([job], [{ ...round, offsets: [] }], now),
      new Set(),
      now,
    ),
  ).toEqual({ next: Infinity, pending: [] }));
it("schedules one hour and delivers once after waking", () => {
  const events = agenda([job], [round], now);
  const plan = reminderPlan(events, new Set(), now);
  expect(plan.pending).toHaveLength(1);
  expect(plan.next).toBe(now + 3600000);
  expect(
    reminderPlan(events, new Set([plan.pending[0].id]), now).pending,
  ).toEqual([]);
  expect(reminderPlan(events, new Set(), now + 10800001).pending).toEqual([]);
});
it("uses end of local day for deadlines", () =>
  expect(agenda([{ ...job, status: "Saved" }], [], now)[0].at).toBe(
    Date.parse("2030-01-12T23:59:59.999"),
  ));
