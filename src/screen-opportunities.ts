import { evaluate } from "./core/evaluate";
import { loadProfile, emptyProfile } from "./profile";
import { allJobs, mutate, type Opportunity } from "./opportunity-store";
import { rankingVersion } from "./ranking";
import { localDay } from "./follow-up";
export async function screener() {
  const p = (await loadProfile()) ?? emptyProfile();
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(
      JSON.stringify(p) + (p.modes.joining === "ignored" ? "" : localDay()),
    ),
  );
  const key =
    rankingVersion +
    "-" +
    Array.from(new Uint8Array(bytes), (b) =>
      b.toString(16).padStart(2, "0"),
    ).join("");
  function screen(job: Opportunity) {
    if (job.profileKey !== key || !job.evaluation) {
      job.evaluation = evaluate(p, {
        ...job.capture,
        url: job.url,
        apply: job.apply,
        corrections: job.corrections,
      });
      job.profileKey = key;
    }
    return job;
  }
  return { key, screen };
}
export function notifyDashboard(type: "updated" | "progress", message = "") {
  void chrome.runtime
    .sendMessage({ type: "opportunity-" + type, message })
    .catch(() => {});
}
export async function refresh() {
  const { key, screen } = await screener();
  const stale = (await allJobs()).filter(
    (job) => job.profileKey !== key || !job.evaluation,
  );
  for (let i = 0; i < stale.length; i += 25) {
    notifyDashboard(
      "progress",
      `Checking opportunities ${i + 1}–${Math.min(i + 25, stale.length)} of ${stale.length}…`,
    );
    for (const job of stale.slice(i, i + 25))
      await mutate(job.id, (current) => current && screen(current));
  }
  if (stale.length) notifyDashboard("updated");
}
