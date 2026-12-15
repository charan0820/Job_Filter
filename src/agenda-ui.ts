import { externalLink } from "./safety-ui";
import {
  agenda,
  agendaGroup,
  eventNames,
  defaults,
  type Defaults,
} from "./agenda";
import { action, el, label, select, group, details, notice } from "./ui";
import { titleOf } from "./comparison";
import { offsets, type Interview } from "./interviews";
import { applicationDetails, type Edit, type Tracking } from "./application-ui";
import type { RankedJobs } from "./rank-presets";
import type { Opportunity } from "./opportunity-store";
import { reminderDefaults } from "./reminders";

export function reminderInput(
  name: string,
  initial?: number[],
  fallback?: number[],
) {
  const input = el("input");
  input.placeholder =
    "Use default" + (fallback ? " · " + (fallback.join(", ") || "Muted") : "");
  input.value = initial === undefined ? "" : initial.join(", ") || "mute";
  const read = () => {
    const s = input.value.trim();
    if (!s) return undefined;
    if (s.toLowerCase() === "mute") return [];
    if (!/^\d+(?:\s*,\s*\d+)*$/.test(s))
      throw Error("Use minutes separated by commas or enter mute.");
    return offsets(s.split(",").map(Number));
  };
  return { node: label(name, input), read };
}
export const hint =
  "Minutes before each event, separated by commas. Enter mute for no alerts or leave blank for defaults. Follow-ups use 9 AM local time.";
export function jobReminders(
  j: Opportunity,
  edit: Edit,
  parent: HTMLDialogElement,
) {
  const a = reminderInput("Deadline reminders", j.reminders?.deadline),
    b = reminderInput("Follow-up reminders", j.reminders?.followUp);
  const error = el("p", undefined, "warning");
  error.setAttribute("role", "alert");
  return details(
    "Reminder settings",
    el("small", hint),
    a.node,
    b.node,
    error,
    action("Save reminders", async () => {
      try {
        await edit(
          "reminders",
          j.id,
          { deadline: a.read(), followUp: b.read() },
          j.revision ?? 0,
        );
        parent.close();
      } catch (e) {
        error.textContent = String(e);
      }
    }),
  );
}
export async function settings() {
  const prefs = await chrome.storage.local.get([
    "desktopReminders",
    "reminderDefaults",
  ]);
  const current = reminderDefaults(prefs.reminderDefaults);
  const d = el("dialog");
  const desktop = el("input");
  desktop.type = "checkbox";
  desktop.checked =
    !!prefs.desktopReminders &&
    (await chrome.permissions.contains({ permissions: ["notifications"] }));
  const keys = Object.keys(defaults) as (keyof Defaults)[];
  const fields = keys.map((k) =>
    reminderInput(eventNames[k], current[k], defaults[k]),
  );
  const error = el("p", undefined, "warning");
  error.setAttribute("role", "alert");
  d.setAttribute("aria-label", "Reminder defaults");
  d.append(
    el("h2", "Reminder defaults"),
    el("p", hint),
    ...fields.map((f) => f.node),
    label("Enable desktop notifications", desktop),
    error,
    group(
      action("Save defaults", async () => {
        try {
          const values = Object.fromEntries(
            keys.map((k, i) => [k, fields[i].read() ?? defaults[k]]),
          );
          const enabled =
            desktop.checked &&
            (await chrome.permissions.request({
              permissions: ["notifications"],
            }));
          await chrome.storage.local.set({
            reminderDefaults: values,
            desktopReminders: enabled,
          });
          d.close();
          if (desktop.checked && !enabled)
            notice(
              "Desktop alerts were declined. Reminders remain in Upcoming.",
            );
        } catch (e) {
          error.textContent = String(e);
        }
      }),
      action("Cancel", () => d.close()),
    ),
  );
  d.onclose = () => d.remove();
  document.body.append(d);
  d.showModal();
}
export function upcoming(
  ranked: RankedJobs,
  rounds: Interview[],
  edit: Edit,
  tracking: Tracking,
  prefs: Defaults,
  filter: string,
  change: (kind: string) => void,
) {
  const root = el("section");
  const kind = select({ all: "All events", ...eventNames }, filter);
  kind.setAttribute("aria-label", "Event type");
  kind.onchange = () => change(kind.value);
  const choices = Array.from(ranked.values(), ({ job }) => job);
  const add = action("Add follow-up", () => {
    const d = el("dialog");
    d.setAttribute("aria-label", "Choose a job");
    const picker = select(
      Object.fromEntries(
        choices.map((j, i) => [
          String(i),
          [titleOf(j), j.corrections.employer || j.capture.values.employer]
            .filter(Boolean)
            .join(" · "),
        ]),
      ),
      "0",
    );
    d.append(
      label("Choose a job", picker),
      group(
        action(
          "Continue",
          () => {
            d.close();
            tracking(choices[Number(picker.value)], "followUp");
          },
          true,
        ),
        action("Cancel", () => d.close()),
      ),
    );
    d.onclose = () => d.remove();
    document.body.append(d);
    d.showModal();
  });
  root.append(
    group(
      label("Event type", kind),
      ...(choices.length ? [add] : []),
      action("Reminder defaults", settings),
    ),
  );
  const events = agenda(
    [...ranked.values()].map((r) => r.job),
    rounds,
    Date.now(),
    prefs,
  ).filter((e) => filter === "all" || e.kind === filter);
  if (!events.length)
    root.append(
      el("h2", "No upcoming events."),
      el(
        "p",
        "Save a job with a deadline, schedule an interview or set a follow-up.",
      ),
      group(
        action(
          "Browse jobs",
          () => {
            location.hash = "list";
          },
          true,
        ),
        action("View applications", () => {
          location.hash = "board";
        }),
      ),
    );
  let last = "";
  for (const e of events) {
    const heading = agendaGroup(e.at);
    if (heading !== last) root.append(el("h2", heading));
    last = heading;
    const { job, rank } = ranked.get(e.jobId)!;
    const row = el("article", undefined, "result-row");
    const due = e.offsets.some((offset) => e.at - offset * 60000 <= Date.now());
    row.append(
      el(
        "strong",
        eventNames[e.kind] + (e.kind === "interview" ? " · " + e.label : ""),
      ),
      el(
        "p",
        new Date(e.at).toLocaleString() +
          " · " +
          (!e.offsets.length ? "Muted" : due ? "Due" : "Scheduled"),
      ),
      action(titleOf(job), () => applicationDetails(job, edit, tracking, rank)),
    );
    row.dataset.job = job.id;
    row.classList.add("event");
    if (e.kind === "followUp")
      row.append(
        group(
          action("Reschedule", () => tracking(job, "followUp")),
          action("Complete follow-up", () =>
            edit("followUp", job.id, "", job.followUp),
          ),
        ),
      );
    if (e.kind === "interview") {
      const round = rounds.find((r) => r.id === e.id);
      if (round?.link)
        row.append(
          externalLink("Join interview", round.link, job.evaluation!.safety),
        );
    }
    root.append(row);
  }
  return root;
}
