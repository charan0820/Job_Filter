import { agenda, defaults, reminderPlan, type Defaults } from "./agenda";
import { allJobs, request, transaction } from "./opportunity-store";
import { interviews } from "./application-store";
import { offsets } from "./interviews";
import { localDay } from "./follow-up";
import { plainRecord } from "./core/model";

export function reminderDefaults(raw: unknown): Defaults {
  if (raw === undefined) return defaults;
  if (!plainRecord(raw)) throw Error("Invalid reminder settings.");
  return {
    followUp: offsets(raw.followUp),
    deadline: offsets(raw.deadline),
    interview: offsets(raw.interview),
  };
}
export async function currentAgenda() {
  const [jobs, rounds, prefs] = await Promise.all([
    allJobs(),
    interviews(),
    chrome.storage.local.get("reminderDefaults"),
  ]);
  return agenda(
    jobs,
    rounds,
    Date.now(),
    reminderDefaults(prefs.reminderDefaults),
  );
}
export async function dueCounts() {
  const events = await currentAgenda(),
    now = Date.now(),
    today = localDay();
  let overdue = 0,
    due = 0,
    upcoming = 0;
  for (const e of events) {
    if (!e.offsets.length) continue;
    if (e.kind === "followUp") {
      const day = localDay(new Date(e.at));
      if (day < today) overdue++;
      else if (day === today) due++;
      else if (e.offsets.some((offset) => e.at - offset * 60000 <= now))
        upcoming++;
    } else if (e.offsets.some((offset) => e.at - offset * 60000 <= now))
      upcoming++;
  }
  return { overdue, today: due, upcoming };
}
export const alarm = "job-lens-next";
export async function scheduleReminders() {
  const events = await currentAgenda(),
    now = Date.now();
  const delivered = await transaction(
    (tx) => request(tx.objectStore("deliveries").getAllKeys()),
    "readonly",
  );
  const { pending, next } = reminderPlan(
    events,
    new Set(delivered.map(String)),
    now,
  );
  const cutoff = events.reduce(
    (n, e) => Math.min(n, e.end > now ? e.end + 1 : Infinity),
    Infinity,
  );
  const when = Math.min(next, cutoff);
  if (Number.isFinite(when))
    await chrome.alarms.create(alarm, { when: Math.max(now + 1000, when) });
  else await chrome.alarms.clear(alarm);
  if (
    !pending.length ||
    !(await chrome.storage.local.get("desktopReminders")).desktopReminders ||
    !(await chrome.permissions.contains({ permissions: ["notifications"] }))
  )
    return;
  const count = new Set(pending.map((p) => p.jobId)).size;
  await chrome.notifications.create("job-lens-agenda", {
    type: "basic",
    title: "Job Lens",
    message:
      count === 1
        ? "One application needs attention."
        : count + " applications need attention.",
    iconUrl: chrome.runtime.getURL("lens-128.png"),
  });
  await transaction(async (tx) => {
    for (const item of pending) tx.objectStore("deliveries").put(item);
  });
}
