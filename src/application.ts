import { localDay, validDate } from "./follow-up";
import type { Opportunity } from "./opportunity-store";
export type Stage = Opportunity["status"];
export interface Activity {
  id: string;
  jobId: string;
  at: number;
  message: string;
}
export function transition(job: Opportunity, status: Stage, now = Date.now()) {
  if (job.status === status) return;
  job.status = status;
  job.stageSince = now;
  if (status === "Applied" && !job.appliedOn)
    job.appliedOn = localDay(new Date(now));
}
export function setApplicationDate(job: Opportunity, day: unknown) {
  if (typeof day !== "string" || (day && (!validDate(day) || day > localDay())))
    throw Error("Choose today or an earlier application date.");
  if (day) job.appliedOn = day;
  else delete job.appliedOn;
}
export function changes(old: Opportunity | undefined, job: Opportunity) {
  if (!old)
    return [job.status + " · " + job.capture.source.replaceAll("_", " ")];
  const entries: string[] = [];
  if (old.status !== job.status) entries.push(old.status + " → " + job.status);
  if (old.appliedOn !== job.appliedOn)
    entries.push(
      "Application date · " +
        (old.appliedOn || "Unset") +
        " → " +
        (job.appliedOn || "Cleared"),
    );
  if (old.followUp !== job.followUp)
    entries.push(
      "Follow-up · " +
        (old.followUp || "Unset") +
        " → " +
        (job.followUp || "Cleared"),
    );
  if (old.notes !== job.notes)
    entries.push(job.notes ? "Notes updated" : "Notes cleared");
  if (JSON.stringify(old.reminders) !== JSON.stringify(job.reminders))
    entries.push("Reminder settings changed");
  if (old.manualClosed !== job.manualClosed)
    entries.push(job.manualClosed ? "Marked closed" : "Manual closure removed");
  if (old.archivedAt !== job.archivedAt)
    entries.push(job.archivedAt ? "Archived" : "Restored");
  if (JSON.stringify(old.corrections) !== JSON.stringify(job.corrections))
    entries.push("Listing corrections updated");
  return entries;
}
export function checkRevision(job: Opportunity, revision: unknown) {
  if (revision !== (job.revision ?? 0))
    throw Error("This application changed in another tab. Refresh and retry.");
}
