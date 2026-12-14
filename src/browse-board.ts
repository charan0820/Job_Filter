import { evaluate } from "./core/evaluate";
import { manual } from "./extraction";
import { emptyProfile, loadProfile } from "./profile";
import { verdictLabels } from "./ranking";
import { boardUrl } from "./import-listings";

export function screenedPostingUrl(page: string) {
  const direct = boardUrl(page);
  if (direct) return direct;
  const url = new URL(page);
  const site = browseBoard(page)?.name;
  const keys = url.searchParams.getAll(
    site === "Indeed" ? "vjk" : "currentJobId",
  );
  if (keys.length !== 1) return;
  if (site === "Indeed" && /^[a-f0-9]{16}$/i.test(keys[0]))
    return url.origin + "/viewjob?jk=" + keys[0];
  if (site === "LinkedIn" && /^\d+$/.test(keys[0]))
    return "https://www.linkedin.com/jobs/view/" + keys[0] + "/";
}

export function browseBoard(raw = "") {
  const unstop =
    /^(https:\/\/(?:www\.)?unstop\.com)\/(?:jobs|internships)(?:\/[\w-]+-\d+(?:\/amp)?)?\/?(?:[?#].*)?$/i.exec(
      raw,
    );
  if (unstop) return { name: "Unstop", origin: unstop[1] + "/*" };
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

export function captureBoardText(text: string) {
  const capture = manual(text, "page_card");
  // Readers put the displayed title first. Job descriptions can repeat a title
  // label; retain the posting heading and keep the body as separate evidence.
  const heading = /^Title: ([^\r\n]+)/.exec(text)?.[1].trim();
  if (heading && !capture.values.title) {
    capture.values.title = heading;
    capture.evidence.push({
      field: "title",
      source: "page_card",
      path: "line 1",
      excerpt: heading,
    });
  }
  return capture;
}
export async function browseVerdict(
  text: string,
  links: import("./core/safety-links").LinkHint[],
) {
  const profile = (await loadProfile()) ?? emptyProfile();
  const capture = captureBoardText(text);
  const result = evaluate(profile, {
    ...capture,
    links,
    corrections: {},
  });
  const reason =
    result.hardFilters.find((r) => r.status === "fail") ??
    result.hardFilters.find((r) => r.status === "unknown");
  return {
    postingTitle: capture.values.title,
    safety: result.safety,
    badge:
      result.safety[0]?.severity === "urgent"
        ? "Risk"
        : {
            meets_requirements: "Fit",
            needs_verification: "Check",
            incompatible: "Miss",
            no_requirements_configured: "Setup",
          }[result.verdict],
    title:
      "Job Lens · " +
      (result.safety[0]
        ? (result.safety[0].severity === "urgent" ? "Urgent" : "Caution") +
          " · " +
          result.safety[0].explanation +
          " · "
        : "") +
      verdictLabels[result.verdict] +
      (reason ? " — " + reason.explanation : ""),
  };
}
