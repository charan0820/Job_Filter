import { el, action, group, label, notice, details, select, names } from "./ui";
import { titleOf } from "./comparison";
import { statuses, historyFor, type Opportunity } from "./opportunity-store";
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
let current: HTMLDialogElement | undefined;
let generation = 0;
export function dismissDetail() {
  generation++;
  current?.close();
  current = undefined;
}
export async function applicationDetails(
  job: Opportunity,
  edit: Edit,
  tracking: Tracking,
  rank: number,
  restored?: string,
) {
  const origin = document.activeElement as HTMLElement;
  dismissDetail();
  const turn = generation;
  const wide = matchMedia("(min-width: 1100px)");
  const rounds = await interviews(job.id);
  const sections = {
    Overview: el("section"),
    Application: el("section"),
    Evidence: el("section"),
    Activity: el("section"),
  };
  const controls = group();
  const choose = (key: string, record = true) => {
    for (const [name, node] of Object.entries(sections))
      node.hidden = name !== key;
    for (const b of controls.querySelectorAll("button"))
      b.setAttribute("aria-pressed", String(b.textContent === key));
    if (record) window.history.pushState({ detail: job.id, section: key }, "");
    dialog.scrollTop = 0;
  };
  for (const name of Object.keys(sections))
    controls.append(action(name, () => choose(name)));
  const stage = select(
    Object.fromEntries(statuses.map((s) => [s, s])),
    job.status,
  );
  stage.setAttribute("aria-label", "Application stage");
  stage.onchange = async () => {
    try {
      await edit("status", job.id, stage.value, job.status);
      dialog.close();
    } catch (e) {
      stage.value = job.status;
      error.textContent = String(e);
    }
  };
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
  dialog.classList.add("job-pane");
  dialog.dataset.job = job.id;
  dialog.append(
    group(close, el("small", job.status)),
    el("h2", titleOf(job)),
    el("p", job.corrections.employer ?? job.capture.values.employer),
    el("strong", verdictLabels[r.verdict] + " · Rank " + rank),
    safetyPanel(r.safety, true),
    controls,
    ...Object.values(sections),
  );
  sections.Overview.append(
    el("h3", "Match summary"),
    el(
      "p",
      r.hardFilters.find((f) => f.status === "fail")?.explanation ??
        r.hardFilters.find((f) => f.status === "unknown")?.explanation ??
        (r.hardFilters.length
          ? "All mandatory requirements passed."
          : "No mandatory requirements configured."),
    ),
    el(
      "p",
      job.corrections.deadline ||
        job.deadline ||
        job.capture.values.deadline ||
        "Deadline undisclosed",
    ),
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
    group(
      review,
      ...(job.url ? [externalLink("Original posting", job.url, r.safety)] : []),
      ...(job.apply
        ? [externalLink("Open application", job.apply, r.safety)]
        : []),
    ),
  );
  sections.Evidence.append(el("h3", "Requirements and preferences"));
  for (const f of [...r.hardFilters, ...r.preferences])
    sections.Evidence.append(
      details(
        names[f.filter] + " · " + f.status.replaceAll("_", " "),
        el("p", f.explanation),
        ...f.evidence.map((e) => el("blockquote", e.excerpt)),
      ),
    );
  sections.Evidence.append(
    el(
      "p",
      "Matched skills · " +
        (r.technicalFit.matched.map((x) => x.name).join(", ") ||
          "None identified"),
    ),
    el(
      "p",
      "Unrecorded skills · " +
        (r.technicalFit.unrecorded.map((x) => x.name).join(", ") ||
          "None identified"),
    ),
    review.cloneNode(true),
  );
  sections.Application.append(
    label("Application stage", stage),
    label("Application date", date),
    save,
    error,
    jobReminders(job, edit, dialog),
    interviewSection(job, rounds, edit, dialog),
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
  );
  sections.Activity.append(timeline);
  if (turn !== generation) return;
  current = dialog;
  const resize = () => {
    document.body.classList.toggle("split", wide.matches);
    document.querySelector("main")!.inert = !wide.matches;
    document.querySelector("nav")!.inert = !wide.matches;
  };
  wide.addEventListener("change", resize);
  const escape = (e: KeyboardEvent) => {
    if (e.key === "Escape" && !document.querySelector("dialog:modal"))
      dialog.close();
  };
  document.addEventListener("keydown", escape);
  dialog.onclose = () => {
    wide.removeEventListener("change", resize);
    document.removeEventListener("keydown", escape);
    dialog.remove();
    if (current && current !== dialog) return;
    document.body.classList.remove("split");
    document.querySelector("main")!.inert = false;
    document.querySelector("nav")!.inert = false;
    if (current === dialog) {
      current = undefined;
      window.history.replaceState(null, "");
      if (!document.querySelector("dialog:modal"))
        (origin.isConnected ? origin : document.querySelector("h1")!).focus({
          preventScroll: true,
        });
    }
  };
  document.body.append(dialog);
  dialog.show();
  resize();
  choose(restored || "Overview", !restored);
  close.focus({ preventScroll: true });
}
