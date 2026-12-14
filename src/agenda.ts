import { applicationWindow } from "./core/timing";
import { localDay } from "./follow-up";
import type { Interview } from "./interviews";
import type { Opportunity } from "./opportunity-store";

export const defaults = {
  deadline: [1440],
  interview: [1440, 60],
  followUp: [0],
};
export type Defaults = typeof defaults;
export const eventNames = {
  deadline: "Application deadline",
  interview: "Interview",
  followUp: "Follow-up",
};
export interface AgendaEvent {
  jobId: string;
  kind: keyof Defaults;
  at: number;
  end: number;
  label: string;
  offsets: number[];
  id: string;
}
export function agenda(
  jobs: Opportunity[],
  rounds: Interview[],
  now = Date.now(),
  settings: Defaults = defaults,
) {
  const events: AgendaEvent[] = [];
  const active = new Set<string>();
  for (const job of jobs) {
    if (job.archivedAt) continue;
    active.add(job.id);
    if (job.followUp) {
      const at = Date.parse(job.followUp + "T09:00:00");
      events.push({
        jobId: job.id,
        id: "followUp",
        at,
        end: Date.parse(job.followUp + "T23:59:59.999"),
        kind: "followUp",
        offsets: job.reminders?.followUp ?? settings.followUp,
        label: "Follow-up",
      });
    }
    if (
      !["Saved", "Considering"].includes(job.status) ||
      job.manualClosed ||
      job.publisherClosed
    )
      continue;
    const { deadline, closed } = applicationWindow(
      job.capture,
      job.corrections,
      job.deadline,
      now,
    );
    if (!deadline || closed) continue;
    const at = Date.parse(
      deadline.includes("T") ? deadline : deadline + "T23:59:59.999",
    );
    events.push({
      jobId: job.id,
      id: "deadline",
      kind: "deadline",
      at,
      end: at,
      label: "Apply by",
      offsets: job.reminders?.deadline ?? settings.deadline,
    });
  }
  for (const r of rounds) {
    const end = r.at + r.minutes * 60000;
    if (!active.has(r.jobId) || r.outcome !== "Scheduled" || end <= now)
      continue;
    events.push({
      id: r.id,
      kind: "interview",
      jobId: r.jobId,
      at: r.at,
      end,
      label: r.name,
      offsets: r.offsets ?? settings.interview,
    });
  }
  return events.sort((a, b) => a.at - b.at);
}
export function agendaGroup(at: number, now = new Date()) {
  const gap =
    (Date.parse(localDay(new Date(at))) - Date.parse(localDay(now))) / 86400000;
  return gap < 0
    ? "Overdue"
    : gap === 0
      ? "Today"
      : gap === 1
        ? "Tomorrow"
        : gap <= 7
          ? "Next seven days"
          : "Later";
}
export function reminderPlan(
  events: AgendaEvent[],
  sent: Set<string>,
  now: number,
) {
  let next = Infinity;
  const pending: { id: string; jobId: string; kind: keyof Defaults }[] = [];
  for (const e of events) {
    if (e.end <= now) continue;
    for (const offset of e.offsets) {
      const when = e.at - offset * 60000;
      const id = JSON.stringify([e.jobId, e.kind, e.id, e.at, offset]);
      if (sent.has(id)) continue;
      if (when > now) next = Math.min(next, when);
      else pending.push({ id, jobId: e.jobId, kind: e.kind });
    }
  }
  return { pending, next };
}
