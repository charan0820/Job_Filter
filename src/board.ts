import { statuses, closed, type Opportunity } from "./opportunity-store";
import { applicationDetails, type Edit, type Tracking } from "./application-ui";
import { titleOf } from "./comparison";
import { el, select, action, notice } from "./ui";
import { verdictLabels } from "./ranking";
import { applicationWindow } from "./core/timing";
import type { RankedJobs } from "./rank-presets";

export function board(
  entries: RankedJobs,
  edit: Edit,
  tracking: Tracking,
  rounds: import("./interviews").Interview[],
) {
  const root = el("div", undefined, "pipeline");
  const columns = new Map<string, HTMLElement>();
  let dragged: Opportunity | undefined;
  root.ondragover = (e) => {
    if (!dragged) return;
    const edges = root.getBoundingClientRect();
    root.scrollLeft +=
      e.clientX < edges.left + 45 ? -35 : e.clientX > edges.right - 45 ? 35 : 0;
  };
  async function move(j: Opportunity, to: string) {
    if (j.status === to) return;
    try {
      await edit("status", j.id, to, j.status);
      notice(titleOf(j) + " moved to " + to + ".");
    } catch (error) {
      notice(String(error));
    }
  }
  const now = Date.now();
  const schedule = new Map<string, number>();
  for (const r of rounds)
    if (r.outcome === "Scheduled" && r.at + r.minutes * 60000 > now)
      schedule.set(r.jobId, Math.min(r.at, schedule.get(r.jobId) ?? Infinity));
  const items = [...entries.values()]
    .filter(({ job }) => job.status !== "Discovered")
    .map((entry) => {
      const j = entry.job;
      const deadline = applicationWindow(
        j.capture,
        j.corrections,
        j.deadline,
        now,
      ).deadline;
      const due = j.followUp ? Date.parse(j.followUp + "T09:00:00") : Infinity;
      const cutoff =
        deadline &&
        !closed(j, now) &&
        ["Saved", "Considering"].includes(j.status)
          ? Date.parse(
              deadline.includes("T") ? deadline : deadline + "T23:59:59",
            )
          : Infinity;
      const interview = schedule.get(j.id) ?? Infinity;
      const at = Math.min(due, cutoff, interview);
      const next = Number.isFinite(at)
        ? interview === at
          ? "Interview · " + new Date(at).toLocaleString()
          : due === at
            ? "Follow up · " + j.followUp
            : "Apply by " + deadline
        : "";
      return { ...entry, at, next };
    })
    .sort((a, b) => a.at - b.at || a.rank - b.rank);
  for (const stage of statuses.slice(1)) {
    const col = el("section");
    const cards = items.filter((item) => item.job.status === stage);
    col.append(el("h2", stage + " · " + cards.length));
    col.setAttribute("aria-label", stage);
    if (!cards.length) col.append(el("p", "No applications", "hint"));
    col.ondragover = (e) => {
      if (dragged) {
        e.preventDefault();
        col.classList.add("drop");
      }
    };
    col.ondragleave = (e) => {
      if (!col.contains(e.relatedTarget as Node)) col.classList.remove("drop");
    };
    col.ondrop = (e) => {
      e.preventDefault();
      col.classList.remove("drop");
      if (dragged) void move(dragged, stage);
    };
    columns.set(stage, col);
    root.append(col);
    for (const { job: j, pay, next, rank } of cards) {
      const v = { ...j.capture.values, ...j.corrections },
        r = j.evaluation!;
      const card = el("article");
      card.draggable = true;
      card.ondragstart = (e) => {
        root.style.scrollSnapType = "none";
        dragged = j;
        e.dataTransfer?.setData("text/plain", j.id);
      };
      card.ondragend = () => {
        root.style.removeProperty("scroll-snap-type");
        dragged = undefined;
        for (const column of columns.values()) column.classList.remove("drop");
      };
      const menu = select(
        Object.fromEntries(statuses.slice(1).map((s) => [s, s])),
        stage,
      );
      menu.setAttribute("aria-label", "Move " + titleOf(j));
      menu.onchange = () => {
        const target = menu.value;
        menu.value = stage;
        void move(j, target);
      };
      const open = action(titleOf(j), () =>
        applicationDetails(j, edit, tracking, rank),
      );
      open.className = "card-title";
      card.append(
        open,
        el(
          "p",
          [v.employer, v.location, v.workMode].filter(Boolean).join(" · "),
        ),
        el("p", pay.label || "Pay undisclosed"),
        el("small", verdictLabels[r.verdict]),
      );
      if (r.safety[0])
        card.append(
          el(
            "p",
            (r.safety[0].severity === "urgent" ? "Urgent" : "Caution") +
              " · " +
              r.safety[0].explanation,
            "warning",
          ),
        );
      if (closed(j, now)) card.append(el("small", "Listing closed"));
      if (next) card.append(el("p", next, "next-step"));
      card.append(
        el(
          "small",
          j.stageSince
            ? "Days in stage · " +
                Math.max(0, Math.floor((now - j.stageSince) / 86400000))
            : "Stage start unknown",
        ),
        menu,
      );
      col.append(card);
    }
  }
  return root;
}
