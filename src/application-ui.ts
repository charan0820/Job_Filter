import { el, action, group, label, notice } from "./ui";
import { titleOf } from "./comparison";
import { historyFor, type Opportunity } from "./opportunity-store";
import { localDay } from "./follow-up";
import { jobReminders } from "./agenda-ui";
import { interviews } from "./application-store";
import { interviewSection } from "./interview-ui";
import { verdictLabels } from "./ranking";
import { externalLink, safetyPanel } from "./safety-ui";
export type Edit = (
  command: string,
  id: string,
  value?: unknown,
  original?: unknown,
) => Promise<void>;
export type Tracking = (job: Opportunity, key: "notes" | "followUp") => void;
export async function applicationDetails(
  job: Opportunity,
  edit: Edit,
  tracking: Tracking,
  rank: number,
) {
  const dialog = el("dialog", undefined, "application-panel");
  dialog.setAttribute("aria-label", "Application details");
  const close = action("Close details", () => dialog.close());
  const history = await historyFor(job.id);
  const r = job.evaluation!;
  const timeline = el("section");
  timeline.append(el("h3", "Activity"));
  if (
    !history.some(
      (e) =>
        e.at <= job.firstSeen + 1000 && /^(Saved|Discovered) ·/.test(e.message),
    )
  )
    history.push({
      at: job.firstSeen,
      id: "first",
      message: "First seen · " + job.capture.source.replaceAll("_", " "),
      jobId: job.id,
    });
  let day = "";
  for (const event of history.sort((a, b) => b.at - a.at)) {
    const date = new Date(event.at);
    if (day !== localDay(date)) {
      day = localDay(date);
      timeline.append(
        el("h4", date.toLocaleDateString(undefined, { dateStyle: "medium" })),
      );
    }
    timeline.append(
      el(
        "p",
        date.toLocaleTimeString(undefined, { timeStyle: "short" }) +
          " · " +
          event.message,
      ),
    );
  }
  const date = el("input");
  date.type = "date";
  date.max = localDay();
  date.value = job.appliedOn ?? "";
  const error = el("p", undefined, "warning");
  error.setAttribute("role", "alert");
  const save = action("Save application date", async () => {
    if (!date.reportValidity()) return;
    try {
      await edit("appliedOn", job.id, date.value, job.revision ?? 0);
      dialog.close();
      notice("Application date updated.");
    } catch (e) {
      error.textContent = String(e);
    }
  });
  const review = el("a", "Review evidence");
  review.href = "review.html#opportunity/" + encodeURIComponent(job.id);
  review.target = "_blank";
  review.rel = "noopener noreferrer";
  dialog.append(
    group(close, el("small", job.status)),
    el("h2", titleOf(job)),
    el("p", job.corrections.employer ?? job.capture.values.employer),
    el("strong", verdictLabels[r.verdict] + " · Rank " + rank),
    el(
      "p",
      [
        job.corrections.location ?? job.capture.values.location,
        job.corrections.workMode ?? job.capture.values.workMode,
        job.corrections.compensation ?? job.capture.values.compensation,
      ]
        .filter(Boolean)
        .join(" · "),
    ),
    safetyPanel(r.safety, true),
    group(
      review,
      ...(job.url ? [externalLink("Original posting", job.url, r.safety)] : []),
      ...(job.apply
        ? [externalLink("Open application", job.apply, r.safety)]
        : []),
    ),
    label("Application date", date),
    save,
    error,
    jobReminders(job, edit, dialog),
    interviewSection(job, await interviews(job.id), edit, dialog),
    el("h3", "Private notes"),
    el("p", job.notes || "No notes yet."),
    group(
      action("Edit notes", () => {
        dialog.close();
        tracking(job, "notes");
      }),
      action(job.followUp ? "Reschedule follow-up" : "Set follow-up", () => {
        dialog.close();
        tracking(job, "followUp");
      }),
    ),
    timeline,
  );
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}
