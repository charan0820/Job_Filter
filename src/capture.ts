import { extract } from "./extraction";
import type { CaptureResult } from "./core/model";
// Chrome serializes this function. Keep it self-contained and read only the top frame.
function snapshot(selectionOnly: boolean) {
  const selection = (window.getSelection()?.toString() ?? "").slice(0, 64001);
  if (selectionOnly)
    return { url: location.href, scripts: [], selection } as const;
  const nodes = document.querySelectorAll(
    'script[type="application/ld+json" i]',
  );
  let size = 0;
  const scripts: string[] = [];
  if (nodes.length > 48)
    return { error: "Too many structured records." } as const;
  for (const el of nodes) {
    const raw = el.textContent ?? "";
    size += raw.length;
    if (size > 256000)
      return { error: "Structured data exceeds the capture limit." } as const;
    scripts.push(raw);
  }
  return { url: location.href, scripts, selection } as const;
}
export async function capture(
  tabId: number,
  url: string,
  selectionOnly = false,
): Promise<CaptureResult> {
  try {
    if (!/^https?:\/\//i.test(url))
      return {
        kind: "failed",
        reason: "Chrome restricts capture here. Paste the listing below.",
      };
    const [frame] = await chrome.scripting.executeScript({
      target: { tabId },
      func: snapshot,
      args: [selectionOnly],
    });
    const data = frame?.result;
    if (!data || data.error)
      return {
        kind: "failed",
        reason: data?.error ?? "The source tab is unavailable.",
      };
    if (data.url !== url || (await chrome.tabs.get(tabId)).url !== url)
      return {
        kind: "failed",
        reason: "The source page changed. Capture it again or paste the text.",
      };
    if (selectionOnly && !data.selection?.trim())
      return {
        kind: "failed",
        reason:
          "Highlight one job description on the board and open Job Lens again, or paste the description here.",
      };
    return extract([...data.scripts!], data.selection!);
  } catch {
    return {
      kind: "failed",
      reason: "Chrome could not read the source tab. Paste the listing below.",
    };
  }
}
