import { commands } from "./actions";
import { navigation, route, preferences } from "./workspace";
import { operations } from "./bulk";
import { allJobs, statuses, type Opportunity } from "./opportunity-store";
import { MAX_TEXT } from "./core/model";
import { applicationDetails, dismissDetail } from "./application-ui";
import { board } from "./board";
import { interviews } from "./application-store";
import type { Interview } from "./interviews";
let rounds: Interview[] = [];
import { comparisonControls } from "./comparison-ui";
import { externalLink, safetyPanel } from "./safety-ui";
import {
  isInternship,
  possibleDuplicates,
  possibleReposts,
} from "./listing-matches";
import { applicationWindow } from "./core/timing";
import { opportunityCsv, type ExportRow } from "./opportunity-csv";
import { localDay, followUpState, nextMidnight } from "./follow-up";
import { comparePay, verdictLabels } from "./ranking";
import { presets, presetName, rankJobs, payBasis } from "./rank-presets";
import { loadProfile } from "./profile";
import {
  el,
  app,
  screen,
  group,
  select,
  label,
  details,
  notice,
  action,
} from "./ui";
screen("Opportunities", "Search and track listings saved on this device.");
const search = el("input");
search.type = "search";
search.placeholder = "Job title, employer, location or website";
const statusOptions = Object.fromEntries(statuses.map((s) => [s, s]));
const verdict = select({ all: "All verdicts", ...verdictLabels }, "all");
const safety = select(
  {
    all: "All safety levels",
    urgent: "Urgent",
    caution: "Caution",
    none: "No findings",
  },
  "all",
);
const progress = select({ all: "All stages", ...statusOptions }, "all");
const roleType = select(
  { all: "All roles", intern: "Internships only" },
  "all",
);
const repeats = select(
  {
    all: "All postings",
    matches: "Cross-site duplicates",
    reposts: "Possible reposts",
  },
  "all",
);
const availability = select(
  { all: "All listings", active: "Exclude closed", closed: "Closed / expired" },
  "active",
);
const dueLabels = {
  today: "Due today",
  overdue: "Overdue",
  upcoming: "Upcoming",
  none: "No date",
};
const due = select(
  { all: "All follow-ups", due: "Overdue or due today", ...dueLabels },
  "all",
);
const sort = select(
  {
    rank: "Ranking",
    eligibility: "Eligibility",
    recent: "Recently discovered",
    followUp: "Follow-up date, earliest first",
    salary: "Salary by currency and pay period",
  },
  "rank",
);
const preset = select(presets, "balanced");
if (location.hash === "#due") {
  availability.value = "all";
  due.value = "due";
  sort.value = "followUp";
}
const rows = el("section");
const filters = el("div", undefined, "opportunity-filters");
const ordering = group(),
  chips = group(),
  drawer = details("Filters", filters);
const filterSet = new Map<HTMLSelectElement, string>();
for (const [name, control] of [
  ["Eligibility", verdict],
  ["Job safety", safety],
  ["Application stage", progress],
  ["Role type", roleType],
  ["Related listings", repeats],
  ["Availability", availability],
  ["Follow-up", due],
  ["Ranking preset", preset],
  ["Sort by", sort],
] as const) {
  control.setAttribute("aria-label", name);
  control.onchange = paint;
  if (control === preset || control === sort)
    ordering.append(label(name, control));
  else {
    filters.append(label(name, control));
    filterSet.set(control, name);
  }
}
function reflectFilters() {
  chips.replaceChildren();
  for (const [control, name] of filterSet) {
    const base =
      control === availability && view.value !== "archive" ? "active" : "all";
    if (control.value === base) continue;
    const remove = action(
      name + " · " + control.selectedOptions[0].textContent + " ×",
      () => {
        control.value = base;
        paint();
        drawer.querySelector("summary")!.focus();
      },
    );
    remove.setAttribute("aria-label", "Remove " + name + " filter");
    chips.append(remove);
  }
  chips.hidden = !chips.childElementCount;
  drawer.querySelector("summary")!.textContent = chips.hidden
    ? "Filters"
    : "Filters (" + chips.childElementCount + ")";
}
const count = el("small");
const visible: ExportRow[] = [];
const exportButton = action("Export CSV", () => {
  const file = new Blob([opportunityCsv(visible)], {
    type: "text/csv;charset=utf-8",
  });
  const download = el("a");
  download.href = URL.createObjectURL(file);
  download.download = `job-lens-${localDay()}.csv`;
  download.click();
  window.setTimeout(() => URL.revokeObjectURL(download.href), 10000);
});
exportButton.disabled = true;
exportButton.title = "Download the visible results without private notes";
count.setAttribute("aria-live", "polite");
const reset = action("Reset filters", () => {
  search.value = "";
  availability.value = view.value === "archive" ? "all" : "active";
  verdict.value =
    safety.value =
    progress.value =
    due.value =
    roleType.value =
    repeats.value =
      "all";
  paint();
  search.focus();
});
const comparison = comparisonControls();
const closure = el("div");
closure.setAttribute("role", "status");
const showClosed = action("Include closed jobs", () => {
  availability.value = "all";
  paint();
  drawer.open = true;
  availability.focus();
});
import { upcoming } from "./agenda-ui";
import { reminderDefaults } from "./reminders";
import { defaults } from "./agenda";
let eventFilter = "all",
  reminderPrefs = defaults;
const navigate = navigation(),
  view = { value: route() };
const listView = el("section"),
  workspace = el("section");
const selected = new Map<string, number>(),
  summary = el("small"),
  feedback = el("div"),
  date = el("input"),
  stage = select(statusOptions, "Saved"),
  op = select(operations, "stage");
op.setAttribute("aria-label", "Bulk action");
date.type = "date";
feedback.setAttribute("role", "status");
let selecting = false;
const toggle = action("Bulk edit", () => {
  selecting = !selecting;
  selected.clear();
  paint();
});
const stageLabel = label("New stage", stage),
  dateLabel = label("New follow-up", date);
op.onchange = () => {
  stageLabel.hidden = op.value !== "stage";
  dateLabel.hidden = op.value !== "followUp";
};
dateLabel.hidden = true;
function updateSelection() {
  const hidden =
    selected.size - visible.filter((x) => selected.has(x.job.id)).length;
  summary.textContent = selected.size + " selected · " + hidden + " hidden";
}
function choose(j: Opportunity, title: string) {
  const box = el("input");
  box.type = "checkbox";
  box.checked = selected.has(j.id);
  box.onchange = () => {
    if (box.checked) selected.set(j.id, j.revision ?? 0);
    else selected.delete(j.id);
    updateSelection();
  };
  return label("Select " + title, box);
}
async function perform(
  operation: string,
  items = selected,
  token?: string,
  singleValue?: unknown,
) {
  const targets = Array.from(items, ([id, revision]) => ({ id, revision }));
  const value =
    singleValue ??
    (operation === "stage"
      ? stage.value
      : operation === "followUp"
        ? date.value
        : undefined);
  if (!token) {
    if (!targets.length) throw Error("Select at least one job.");
    const description =
      operations[operation as keyof typeof operations] +
      (value ? " · " + value : "");
    if (
      items === selected &&
      !confirm(description + " for " + summary.textContent + "?")
    )
      return;
    if (
      operation === "delete" &&
      prompt(
        "Permanently delete these jobs, history, notes and interviews? Type " +
          targets.length +
          " to confirm. This cannot be undone.",
      ) !== String(targets.length)
    )
      return;
  }
  const result = await chrome.runtime.sendMessage({
    type: "bulk-applications",
    targets,
    action: operation,
    value,
    token,
    confirmed: targets.length,
  });
  if (!result?.ok)
    throw Error(result?.error || "Could not update applications.");
  selected.clear();
  selecting = false;
  feedback.replaceChildren(
    el(
      "span",
      token
        ? "Change undone."
        : operation === "delete"
          ? "Deleted permanently."
          : "Applications updated.",
    ),
  );
  if (!result.token) {
    const message = feedback.firstChild;
    window.setTimeout(() => {
      if (feedback.firstChild === message) feedback.replaceChildren();
    }, 4500);
  }
  if (result.token) {
    const undo = action("Undo", () => perform("undo", selected, result.token));
    feedback.append(undo);
    window.setTimeout(() => {
      if (undo.isConnected) feedback.replaceChildren();
    }, 30000);
  }
  await load();
}
const controls = group(
  summary,
  action("Select visible", () => {
    for (const { job } of visible) selected.set(job.id, job.revision ?? 0);
    paint();
  }),
  action("Clear selection", () => {
    selected.clear();
    paint();
  }),
  label("Bulk action", op),
  stageLabel,
  dateLabel,
  action("Apply changes", () => perform(op.value)),
);
app.append(feedback, workspace, listView);
feedback.className = "feedback";
commands();
function restoreDetail() {
  dismissDetail();
  const state = history.state;
  const item = state?.detail && ranked.get(state.detail);
  if (item)
    void applicationDetails(
      item.job,
      edit,
      editTracking,
      item.rank,
      state.section,
    );
}
window.addEventListener("popstate", restoreDetail);
window.addEventListener("hashchange", () => {
  if (view.value === route()) return;
  view.value = route();
  selected.clear();
  selecting = false;
  availability.value =
    view.value === "archive" || location.hash === "#due" ? "all" : "active";
  rerank();
  app.querySelector("h1")!.focus();
});
listView.append(
  group(
    label("Search opportunities", search),
    action("Import jobs", () => {
      location.href = "review.html#import";
    }),
  ),
  ordering,
  drawer,
  chips,
  group(
    count,
    reset,
    exportButton,
    toggle,
    action("Compare", () => {
      rows
        .querySelector<HTMLInputElement>('input[aria-label^="Compare "]')
        ?.focus();
      notice("Choose two to four jobs using their Compare checkboxes.");
    }),
  ),
  controls,
  closure,
  comparison.tray,
  rows,
);
let jobs: Opportunity[] = [];
let currency = "INR";
let ranked = rankJobs([], "balanced", currency);
function rerank() {
  const pane = document.querySelector<HTMLDialogElement>(".job-pane[open]");
  if (
    pane &&
    !jobs.some(
      (j) =>
        j.id === pane.dataset.job &&
        Boolean(j.archivedAt) === (view.value === "archive"),
    )
  )
    pane.close();
  const scoped = jobs.filter(
    (j) => Boolean(j.archivedAt) === (view.value === "archive"),
  );
  duplicates = possibleDuplicates(scoped);
  reposts = possibleReposts(scoped);
  ranked = rankJobs(scoped, presetName(preset.value), currency);
  paint();
}
preset.onchange = async () => {
  sort.value = "rank";
  rerank();
  try {
    await chrome.storage.local.set({ rankingPreset: preset.value });
  } catch {
    notice(
      "This ranking applies to this tab only. The preset could not be saved.",
    );
  }
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.reminderDefaults) void load();
  if (area === "local" && changes.rankingPreset) {
    const name = presetName(changes.rankingPreset.newValue);
    if (preset.value !== name) {
      preset.value = name;
      rerank();
    }
  }
});
let duplicates = possibleDuplicates(jobs);
let reposts = possibleReposts(jobs);
async function edit(
  command: string,
  id?: string,
  value?: unknown,
  original?: unknown,
) {
  if (id && (command === "status" || command === "followUp")) {
    const j = jobs.find((j) => j.id === id);
    if (
      !j ||
      (command === "status" ? j.status : (j.followUp ?? "")) !== original
    )
      throw Error(
        command === "status"
          ? "The stage changed. Refresh and try again."
          : "Another tab changed this date. Reopen the follow-up to see it.",
      );
    return perform(
      command === "status" ? "stage" : value ? "followUp" : "clearDate",
      new Map([[id, j.revision ?? 0]]),
      undefined,
      value,
    );
  }
  const result = await chrome.runtime.sendMessage({
    type: "edit-opportunity",
    action: command,
    id,
    value,
    original,
  });
  if (!result?.ok)
    throw Error(result?.error ?? "The opportunity could not be updated.");
  await load();
}
// Keep the editor outside the result list so incoming updates preserve the draft.
function editTracking(job: Opportunity, field: "notes" | "followUp") {
  const title = job.corrections.title ?? job.capture.values.title;
  const isDate = field === "followUp";
  const dialog = el("dialog");
  const heading = el("h2", title || "Untitled opportunity");
  heading.id = "tracking-title";
  dialog.setAttribute("aria-labelledby", heading.id);
  const input = isDate ? el("input") : el("textarea");
  if (input instanceof HTMLInputElement) {
    input.type = "date";
    input.max = "9999-12-31";
  } else {
    input.rows = 7;
    input.maxLength = MAX_TEXT;
  }
  input.value = job[field] ?? "";
  const message = el("p", undefined, "warning");
  message.setAttribute("role", "alert");
  const cancel = action("Cancel", () => dialog.close());
  const save = action(
    isDate ? "Save date" : "Save notes",
    async () => {
      if (!input.reportValidity()) return;
      input.readOnly = true;
      cancel.disabled = true;
      try {
        await edit(field, job.id, input.value, job[field] ?? "");
        dialog.close();
        if (isDate)
          notice(input.value ? "Follow-up date saved." : "Follow-up cleared.");
        else
          notice(
            input.value.trim()
              ? "Notes saved on this device."
              : "Notes cleared.",
          );
      } catch (error) {
        message.textContent =
          error instanceof Error ? error.message : "Could not save changes.";
      } finally {
        input.readOnly = false;
        cancel.disabled = false;
      }
    },
    true,
  );
  dialog.oncancel = (event) => {
    if (input.readOnly) event.preventDefault();
  };
  dialog.onclose = () => dialog.remove();
  dialog.append(
    heading,
    label(isDate ? "Follow-up date" : "Private notes", input),
    el("small", "Saved on this device. Leave blank and save to clear."),
    message,
    group(save, cancel),
  );
  document.body.append(dialog);
  dialog.showModal();
}
const clear = action("Clear opportunities", async () => {
  if (
    jobs.length &&
    confirm(
      `Delete all ${jobs.length} opportunities, including archives, hidden listings, application statuses and notes?`,
    )
  )
    await edit("clear");
});
function link(text: string, url: string) {
  const a = el("a", text);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function refreshAgenda() {
  if (
    workspace.contains(document.activeElement) ||
    document.querySelector("dialog[open]")
  ) {
    dayTimer = window.setTimeout(refreshAgenda, 15000);
    return;
  }
  paint();
}
function paint() {
  navigate(view.value);
  if (view.value === "settings") {
    clearTimeout(dayTimer);
    listView.hidden = true;
    workspace.hidden = false;
    workspace.replaceChildren(preferences(clear));
    return;
  }
  reflectFilters();
  const pipeline = view.value === "board";
  app.classList.toggle("wide", pipeline);
  listView.hidden = pipeline || view.value === "upcoming";
  workspace.hidden = !listView.hidden;
  if (view.value === "upcoming") {
    workspace.replaceChildren(
      upcoming(
        ranked,
        rounds,
        edit,
        editTracking,
        reminderPrefs,
        eventFilter,
        (value) => {
          eventFilter = value;
          paint();
        },
      ),
    );
    clearTimeout(dayTimer);
    dayTimer = window.setTimeout(refreshAgenda, 60000);
    return;
  }
  if (pipeline) {
    const scroll = workspace.firstElementChild?.scrollLeft ?? 0;
    const lanes = board(ranked, edit, editTracking, rounds);
    workspace.replaceChildren(lanes);
    lanes.scrollLeft = scroll;
    clearTimeout(dayTimer);
    dayTimer = window.setTimeout(refreshAgenda, 60000);
    return;
  }
  const now = new Date();
  const today = localDay(now);
  let nextChange = nextMidnight(now).getTime();
  const expanded = new Set(
    [...rows.querySelectorAll("details[open]")].map(
      (d) =>
        d.closest("article")?.dataset.id +
        d.querySelector("summary")!.textContent,
    ),
  );
  rows.replaceChildren();
  if (selecting) closure.before(controls);
  else controls.remove();
  comparison.tray.hidden = selecting;
  toggle.textContent = selecting ? "Exit bulk edit" : "Bulk edit";
  comparison.resetRows();
  visible.length = 0;
  const list = [...ranked.values()].map((entry) => entry.job);
  if (sort.value === "recent") list.sort((a, b) => b.firstSeen - a.firstSeen);
  if (sort.value === "eligibility")
    list.sort(
      (a, b) =>
        Object.keys(verdictLabels).indexOf(a.evaluation!.verdict) -
          Object.keys(verdictLabels).indexOf(b.evaluation!.verdict) ||
        a.id.localeCompare(b.id),
    );
  if (sort.value === "salary")
    list.sort((a, b) =>
      comparePay(ranked.get(a.id)!.pay, ranked.get(b.id)!.pay),
    );
  if (sort.value === "followUp")
    list.sort((a, b) => {
      if (a.followUp && b.followUp) return a.followUp.localeCompare(b.followUp);
      return Number(!!b.followUp) - Number(!!a.followUp);
    });
  const terms = search.value.toLowerCase().split(/\s+/).filter(Boolean);
  reset.hidden =
    !terms.length &&
    availability.value === "active" &&
    [verdict, safety, progress, due, roleType, repeats].every(
      (control) => control.value === "all",
    );
  let hiddenClosed = 0;
  for (const j of list) {
    const r = j.evaluation;
    if (!r?.safety) continue;
    if (
      safety.value !== "all" &&
      safety.value !== (r.safety[0]?.severity ?? "none")
    )
      continue;
    if (verdict.value !== "all" && verdict.value !== r.verdict) continue;
    if (progress.value !== "all" && progress.value !== j.status) continue;
    const matches = duplicates.get(j.id);
    const repost = reposts.get(j.id);
    if (repeats.value === "reposts" && !repost) continue;
    if (repeats.value === "matches" && !matches) continue;
    const values = { ...j.capture.values, ...j.corrections };
    if (roleType.value === "intern" && !isInternship(values)) continue;
    const state = followUpState(j.followUp, today);
    if (due.value === "due") {
      if (state !== "today" && state !== "overdue") continue;
    } else if (due.value !== "all" && due.value !== state) continue;
    const windowInfo = applicationWindow(
      j.capture,
      j.corrections,
      j.deadline,
      now.getTime(),
    );
    if (!windowInfo.closed && windowInfo.deadline?.includes("T"))
      nextChange = Math.min(nextChange, Date.parse(windowInfo.deadline));
    const isClosed =
      j.manualClosed || j.publisherClosed === true || windowInfo.closed;
    const host = j.url ? new URL(j.url).hostname : "Manual entry";
    const source = host === "remoteok.com" ? "Remote OK" : host;
    const metadata = [values.employer, values.location, source]
      .filter(Boolean)
      .join(" · ");
    const searchable = [values.title, metadata].join(" ").toLowerCase();
    if (!terms.every((term) => searchable.includes(term))) continue;
    if (availability.value === "active" && isClosed) {
      hiddenClosed++;
      continue;
    }
    if (availability.value === "closed" && !isClosed) continue;
    const { rank, pay, ordered, required, reason } = ranked.get(j.id)!;
    visible.push({ job: j, rank, isClosed });
    const row = el("article", undefined, "result-row");
    row.dataset.id = j.id;
    const head = el("div", undefined, "row-title");
    head.append(
      el("h2", values.title || "Title unavailable"),
      el(
        "strong",
        verdictLabels[r.verdict],
        r.verdict === "meets_requirements"
          ? "pass"
          : r.verdict === "incompatible"
            ? "fail"
            : r.verdict === "needs_verification"
              ? "unknown"
              : "hint",
      ),
    );
    const selection = selecting
      ? choose(j, values.title || "job")
      : comparison.checkbox(j);
    const archive = action(j.archivedAt ? "Restore job" : "Archive job", () =>
      perform(
        j.archivedAt ? "restore" : "archive",
        new Map([[j.id, j.revision ?? 0]]),
      ),
    );
    row.append(head, el("p", metadata, "source"));
    row.onclick = (event) => {
      if (
        event.target instanceof Element &&
        !event.target.closest("a,button,input,label,details,select,textarea") &&
        !window.getSelection()?.toString()
      )
        void applicationDetails(j, edit, editTracking, rank);
    };
    if (r.safety.length) row.append(safetyPanel(r.safety, true));
    if (repost) {
      const related = details(
        "Possible repost",
        el(
          "p",
          "Another posting on this site has the same employer, role, location and description. Check your prior application before applying.",
        ),
        ...repost.map((other) =>
          link(
            "First seen " +
              new Date(other.firstSeen).toLocaleDateString() +
              " · " +
              other.status,
            "review.html#opportunity/" + encodeURIComponent(other.id),
          ),
        ),
      );
      related.open = expanded.has(j.id + "Possible repost");
      row.append(related);
    }
    if (matches) {
      const related = details(
        "Possible duplicate",
        el(
          "p",
          "The employer, title and location match another site. Compare the postings before applying.",
        ),
        ...matches.map((other) =>
          link(
            new URL(other.url).hostname + " · " + other.status,
            "review.html#opportunity/" + encodeURIComponent(other.id),
          ),
        ),
      );
      related.open = expanded.has(j.id + "Possible duplicate");
      row.append(related);
    }
    if (windowInfo.message)
      row.append(
        el("p", windowInfo.message, windowInfo.closed ? "warning" : "hint"),
      );
    row.append(
      el(
        "p",
        [values.employment, pay.label].filter(Boolean).join(" · ") ||
          "Employment type and pay undisclosed",
      ),
    );
    row.append(
      el(
        "small",
        `Rank ${rank} · ${j.status}${isClosed ? " · Closed / expired" : ""} · Updated ${new Date(j.updated).toLocaleString()}`,
      ),
    );
    if (values.workMode || values.experience)
      row.append(
        el(
          "p",
          [values.workMode, values.experience?.slice(0, 140)]
            .filter(Boolean)
            .join(" · "),
          "hint",
        ),
      );
    if (j.followUp) {
      const date = new Date(j.followUp + "T12:00:00").toLocaleDateString(
        undefined,
        { dateStyle: "medium" },
      );
      row.append(
        el(
          "p",
          `Follow-up · ${dueLabels[state]} · ${date}`,
          state === "overdue" ? "warning" : "source",
        ),
      );
    }
    const breakdown = details(
      "Why this rank",
      el("p", presets[presetName(preset.value)] + " · " + reason),
      ...ordered.map((f) =>
        el(
          "p",
          f.label +
            " · " +
            (f.value < 0 ? "Not comparable" : f.value.toLocaleString("en-IN")),
        ),
      ),
      ...(!ordered.includes(required)
        ? [el("p", required.label + " · " + required.value)]
        : []),
      el("p", payBasis(pay)),
    );
    if (expanded.has(j.id + "Why this rank")) breakdown.open = true;
    if (j.posted) breakdown.append(el("p", "Posted " + j.posted));
    breakdown.append(
      el("p", "Last seen " + new Date(j.lastSeen).toLocaleString()),
    );
    const overview = action(
      "Application details",
      () => applicationDetails(j, edit, editTracking, rank),
      true,
    );
    const tools = group(overview, selection);
    if (j.url)
      tools.append(
        externalLink(
          new URL(j.url).pathname.replace(/\/$/, "").endsWith("/jobs")
            ? "Open source results"
            : host === "remoteok.com"
              ? "View on Remote OK"
              : "Open original posting",
          j.url,
          r.safety,
        ),
      );
    const secondary = group(
      action(j.notes ? "Edit notes" : "Add notes", () =>
        editTracking(j, "notes"),
      ),
      link(
        "Review evidence",
        "review.html#opportunity/" + encodeURIComponent(j.id),
      ),
      archive,
    );
    if (j.apply && j.apply !== j.url)
      secondary.append(externalLink("Open application", j.apply, r.safety));
    row.append(tools, breakdown, secondary);
    const status = select(statusOptions, j.status);
    status.setAttribute("aria-label", "Application status");
    status.onchange = async () => {
      status.disabled = true;
      try {
        await edit("status", j.id, status.value, j.status);
      } catch (e) {
        status.value = j.status;
        notice(String(e));
      } finally {
        status.disabled = false;
      }
    };
    const tracking = details(
      "Track application",
      label("Application status", status),
      group(
        action(j.followUp ? "Reschedule follow-up" : "Set follow-up", () =>
          editTracking(j, "followUp"),
        ),
        ...(j.followUp
          ? [
              action("Clear follow-up", () =>
                edit("followUp", j.id, "", j.followUp),
              ),
            ]
          : []),
        action(j.manualClosed ? "Remove manual closure" : "Mark closed", () =>
          edit("closed", j.id, !j.manualClosed),
        ),
        action("Delete opportunity", async () => {
          if (
            confirm(
              "Delete this opportunity, its application status and notes?",
            )
          )
            await edit("delete", j.id);
        }),
      ),
    );
    tracking.open = expanded.has(j.id + "Track application");

    row.append(tracking);
    rows.append(row);
  }
  closure.replaceChildren();
  if (hiddenClosed)
    closure.append(
      group(
        el(
          "small",
          hiddenClosed +
            " closed or expired " +
            (hiddenClosed === 1 ? "job is" : "jobs are") +
            " hidden.",
        ),
        showClosed,
      ),
    );
  updateSelection();
  if (!selecting)
    comparison.update(
      ranked,
      new Set([...duplicates.keys(), ...reposts.keys()]),
    );
  exportButton.disabled = !visible.length;
  window.clearTimeout(dayTimer);
  dayTimer = window.setTimeout(paint, nextChange - Date.now() + 50);
  count.textContent = `Showing ${visible.length} of ${ranked.size}`;
  if (!rows.childElementCount)
    rows.append(
      el(
        "p",
        jobs.length
          ? "No opportunities match your search and filters."
          : "No opportunities yet. Save a match from the toolbar or import a listing to get started.",
      ),
    );
}
search.oninput = paint;
let dayTimer = 0;
document.addEventListener("visibilitychange", () => {
  if (!document.hidden && !app.contains(document.activeElement)) paint();
});
let revision = 0;
async function load() {
  const id = ++revision;
  try {
    const [records, profile, appointments, config] = await Promise.all([
      allJobs(),
      loadProfile().catch(() => undefined),
      interviews(),
      chrome.storage.local.get("reminderDefaults"),
    ]);
    if (id !== revision) return;
    rounds = appointments;
    reminderPrefs = reminderDefaults(config.reminderDefaults);
    currency = profile?.minimumPay?.currency ?? "INR";
    jobs = records.filter((j) => j.evaluation);

    rerank();
    notice("");
  } catch {
    notice("Opportunities could not be read. Reopen this page to retry.");
  }
}
chrome.runtime.onMessage.addListener((m, sender) => {
  if (sender.tab || sender.id !== chrome.runtime.id) return;
  if (m.type === "opportunity-updated") void load();
  else if (m.type === "opportunity-progress") notice(m.message);
});
async function start() {
  app.setAttribute("aria-busy", "true");
  notice("Checking saved opportunities…");
  try {
    const prefs = await chrome.storage.local.get("rankingPreset");
    preset.value = presetName(prefs.rankingPreset);
    if (view.value === "archive") availability.value = "all";
    const result = await chrome.runtime.sendMessage({
      type: "refresh-opportunities",
    });
    if (!result?.ok) throw Error(result?.error ?? "Refresh unavailable.");
    await load();
    restoreDetail();
  } catch (e) {
    notice(String(e));
  } finally {
    app.removeAttribute("aria-busy");
  }
}
void start();
