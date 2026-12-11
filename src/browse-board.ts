import { evaluate } from "./core/evaluate";
import { manual } from "./extraction";
import { emptyProfile, loadProfile } from "./profile";
import { verdictLabels } from "./ranking";

export function browseBoard(raw = "") {
  const indeed =
    /^(https:\/\/(?:(?:in|www)\.)?indeed\.com)\/(?:m\/viewjob|viewjob|jobs|[^/?#]+-jobs\.html)\/?(?:[?#].*)?$/i.exec(
      raw,
    );
  if (indeed) return { name: "Indeed", origin: indeed[1] + "/*" };
  const naukri =
    /^(https:\/\/(?:www\.)?naukri\.com)\/job-listings-[^/?#]+\/?(?:[?#].*)?$/i.exec(
      raw,
    );
  if (naukri) return { name: "Naukri", origin: naukri[1] + "/*" };
  const match =
    /^https:\/\/((?:(?:www|in)\.)?linkedin\.com|(?:www\.)?internshala\.com)\/(jobs?|internships?)(?:\/|[?#]|$)/i.exec(
      raw,
    );
  if (!match) return;
  const linked = match[1].endsWith("linkedin.com");
  if (linked && match[2] !== "jobs") return;
  return {
    name: linked ? "LinkedIn" : "Internshala",
    origin: "https://" + match[1] + "/*",
  };
}

export async function startBrowse(tab: chrome.tabs.Tab) {
  const board = browseBoard(tab.url);
  if (
    tab.id &&
    tab.active &&
    board &&
    (await chrome.permissions.contains({ origins: [board.origin] }))
  )
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["board-page.js"],
    });
}

export async function browseVerdict(text: string) {
  const profile = (await loadProfile()) ?? emptyProfile();
  const result = evaluate(profile, { ...manual(text), corrections: {} });
  const reason =
    result.hardFilters.find((r) => r.status === "fail") ??
    result.hardFilters.find((r) => r.status === "unknown");
  return {
    badge: {
      meets_requirements: "Fit",
      needs_verification: "Check",
      incompatible: "Miss",
      no_requirements_configured: "Setup",
    }[result.verdict],
    title:
      "Job Lens · " +
      verdictLabels[result.verdict] +
      (reason ? " — " + reason.explanation : ""),
  };
}
