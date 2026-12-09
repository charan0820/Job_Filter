import { posting, readableDescription } from "./extraction";
import { plainRecord } from "./core/model";
import type { Observation } from "./discovery";

export const remotePermission = "https://remoteok.com/*";
export const remoteUrl = "https://remoteok.com/api";
export const remoteRoutes = [
  "https://remoteok.com/api",
  "https://remoteok.com/api?*",
];
export function remotePage(url: string) {
  return (
    /^https:\/\/remoteok\.com\/api(?:\?(?:tag=[a-z0-9_-]{1,40}|tags=[a-z0-9_-]{1,40}(?:,[a-z0-9_-]{1,40}){0,9}))?$/i.test(
      url,
    ) && url.startsWith(remoteUrl)
  );
}

export async function readRemote(
  tabId: number,
  expected?: string,
  allowed = remotePage,
) {
  const tab = await chrome.tabs.get(tabId);
  if (!tab.url || !allowed(tab.url) || (expected && tab.url !== expected))
    throw Error("Open the job feed and retry from the toolbar.");
  const [snapshot] = await chrome.scripting.executeScript({
    target: { tabId },
    args: [tab.url, !!expected],
    func: (url, visible) => {
      if (location.href !== url || (visible && document.hidden)) return;
      const text = document.querySelector("pre")?.textContent;
      return text && text.length <= 8000000 ? text : undefined;
    },
  });
  if (!snapshot?.result)
    throw Error(
      "The feed changed, is unavailable or exceeds 8 million characters.",
    );
  const data: unknown = JSON.parse(snapshot.result);
  if (!Array.isArray(data)) throw Error("Expected a public jobs feed.");
  return data;
}

export function remoteObservations(records: unknown[]): Observation[] {
  const jobs = new Map<string, Observation>();
  for (const item of records.slice(0, 101)) {
    if (jobs.size >= 100) break;
    try {
      if (
        !plainRecord(item) ||
        typeof item.url !== "string" ||
        item.url.length > 4096 ||
        typeof item.position !== "string" ||
        !item.position.trim()
      )
        continue;
      const token =
        /^https:\/\/remoteok\.com\/remote-jobs\/[\w-]+-(\d+)\/?$/i.exec(
          item.url,
        )?.[1];
      if (!token || (item.id !== undefined && String(item.id) !== token))
        continue;
      const url = new URL(item.url).href;
      const capture = posting({
        title: item.position,
        hiringOrganization: { name: item.company },
        jobLocation: { address: { addressLocality: item.location } },
        jobLocationType: "remote",
        description:
          typeof item.description === "string"
            ? readableDescription(item.description)
            : undefined,
        skills: Array.isArray(item.tags)
          ? item.tags.filter((t) => typeof t === "string").slice(0, 50)
          : undefined,
      });
      const id = "remoteok|id:" + token;
      capture.source = "public_feed";
      for (const e of capture.evidence) e.source = "public_feed";
      const posted =
        typeof item.date === "string" && item.date.length <= 100
          ? item.date
          : undefined;
      jobs.set(id, { id, url, capture, posted, detail: true });
    } catch {
      // A malformed listing must not prevent other jobs from being screened.
    }
  }
  return [...jobs.values()];
}
