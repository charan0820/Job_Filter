import {
  allJobs,
  closed,
  statuses,
  type Opportunity,
} from "./opportunity-store";
import {
  compareRank,
  compareSalary,
  factors,
  verdictLabels,
  payLabel,
} from "./ranking";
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
screen(
  "Opportunities",
  "Listings discovered on sites you enable are saved on this device.",
);
const filter = select(
  {
    all: "All opportunities",
    ...verdictLabels,
    ...Object.fromEntries(statuses.map((s) => [s, s])),
    closed: "Closed / expired",
  },
  "all",
);
const sort = select(
  {
    rank: "Ranking",
    eligibility: "Eligibility",
    recent: "Recently discovered",
    salary: "Salary by currency and pay period",
  },
  "rank",
);
const rows = el("section");
filter.setAttribute("aria-label", "Show");
sort.setAttribute("aria-label", "Sort by");
app.append(group(label("Show", filter), label("Sort by", sort)), rows);
let jobs: Opportunity[] = [];
async function edit(command: string, id?: string, value?: unknown) {
  const result = await chrome.runtime.sendMessage({
    type: "edit-opportunity",
    action: command,
    id,
    value,
  });
  if (!result?.ok)
    throw Error(result?.error ?? "The opportunity could not be updated.");
  await load();
}
app.append(
  action("Clear opportunities", async () => {
    if (
      jobs.length &&
      confirm("Delete all saved opportunities and their application statuses?")
    )
      await edit("clear");
  }),
);
function link(text: string, url: string) {
  const a = el("a", text);
  a.href = url;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  return a;
}
function paint() {
  const expanded = new Set(
    [...rows.querySelectorAll("details[open]")].map(
      (d) =>
        d.closest("article")?.dataset.id +
        d.querySelector("summary")!.textContent,
    ),
  );
  rows.replaceChildren();
  const list = [...jobs].sort(compareRank);
  const ranks = new Map(list.map((j, i) => [j.id, i + 1]));
  if (sort.value === "recent")
    list.sort((a, b) => b.firstSeen - a.firstSeen || compareRank(a, b));
  if (sort.value === "eligibility")
    list.sort(
      (a, b) =>
        Object.keys(verdictLabels).indexOf(a.evaluation!.verdict) -
          Object.keys(verdictLabels).indexOf(b.evaluation!.verdict) ||
        a.id.localeCompare(b.id),
    );
  if (sort.value === "salary") list.sort(compareSalary);
  for (const j of list) {
    const r = j.evaluation;
    if (!r) continue;
    if (
      filter.value !== "all" &&
      filter.value !== r.verdict &&
      filter.value !== j.status &&
      !(filter.value === "closed" && closed(j))
    )
      continue;
    const values = { ...j.capture.values, ...j.corrections };
    const row = el("article", undefined, "result-row");
    row.dataset.id = j.id;
    const head = el("div", undefined, "row-title");
    head.append(
      el("h2", values.title || "Title unavailable"),
      el("strong", verdictLabels[r.verdict]),
    );
    row.append(
      head,
      el(
        "p",
        [
          values.employer,
          values.location,
          j.url ? new URL(j.url).hostname : "Manual entry",
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    row.append(
      el(
        "p",
        [values.employment, payLabel(j)].filter(Boolean).join(" · ") ||
          "Employment type and pay undisclosed",
      ),
    );
    row.append(
      el(
        "small",
        `Rank ${ranks.get(j.id)} · ${j.status}${closed(j) ? " · Closed / expired" : ""} · Updated ${new Date(j.updated).toLocaleString()}`,
      ),
    );
    const breakdown = details(
      "Why this rank",
      ...factors(r).map((f) => el("p", f.label + " · " + f.value)),
    );
    if (expanded.has(j.id + "Why this rank")) breakdown.open = true;
    if (j.posted) breakdown.append(el("p", "Posted " + j.posted));
    if (j.deadline)
      breakdown.append(el("p", "Application deadline " + j.deadline));
    breakdown.append(
      el("p", "Last seen " + new Date(j.lastSeen).toLocaleString()),
    );
    row.append(
      breakdown,
      group(
        link(
          "Review evidence",
          "review.html#opportunity/" + encodeURIComponent(j.id),
        ),
        ...(j.url
          ? [
              link(
                new URL(j.url).pathname.replace(/\/$/, "").endsWith("/jobs")
                  ? "Open source results"
                  : "Open original posting",
                j.url,
              ),
            ]
          : []),
        ...(j.apply && j.apply !== j.url
          ? [link("Open application", j.apply)]
          : []),
      ),
    );
    const status = select(
      Object.fromEntries(statuses.map((s) => [s, s])),
      j.status,
    );
    status.setAttribute("aria-label", "Application status");
    status.onchange = async () => {
      status.disabled = true;
      try {
        await edit("status", j.id, status.value);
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
        action(j.manualClosed ? "Remove manual closure" : "Mark closed", () =>
          edit("closed", j.id, !j.manualClosed),
        ),
        action("Delete opportunity", async () => {
          if (confirm("Delete this opportunity and its application status?"))
            await edit("delete", j.id);
        }),
      ),
    );
    tracking.open = expanded.has(j.id + "Track application");
    row.append(tracking);
    rows.append(row);
  }
  if (!rows.childElementCount)
    rows.append(
      el(
        "p",
        jobs.length
          ? "No opportunities match this filter."
          : "No opportunities yet. Evaluate a listing and choose Save to Opportunities, or enable discovery on the local careers pilot.",
      ),
    );
}
filter.onchange = sort.onchange = paint;
let revision = 0;
async function load() {
  const id = ++revision;
  try {
    const records = await allJobs();
    if (id !== revision) return;
    jobs = records.filter((j) => j.evaluation);
    paint();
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
  notice("Checking saved opportunities…");
  try {
    const result = await chrome.runtime.sendMessage({
      type: "refresh-opportunities",
    });
    if (!result?.ok) throw Error(result?.error ?? "Refresh unavailable.");
    await load();
  } catch (e) {
    notice(String(e));
  }
}
void start();
