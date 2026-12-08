import { posting } from "./extraction";
import { plainRecord, type RawListingCapture } from "./core/model";

export const pilotOrigin = "http://127.0.0.1:41739";
export const pilotPermission = "http://127.0.0.1/*";
export function pilotPage(url: string) {
  try {
    const u = new URL(url);
    return (
      u.origin === pilotOrigin &&
      /^\/job-lens-pilot\/jobs(?:\/|$)/.test(u.pathname)
    );
  } catch {
    return false;
  }
}
export function safeLink(value: unknown, base: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 4096) return;
  try {
    const url = new URL(value, base);
    if (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    )
      return url.href;
  } catch {
    /* Invalid publisher URL */
  }
}
export interface Observation {
  id: string;
  url: string;
  apply?: string;
  posted?: string;
  deadline?: string;
  publisherClosed?: boolean;
  capture: RawListingCapture;
  detail: boolean;
}
export function observations(input: unknown, page: string): Observation[] {
  if (
    !pilotPage(page) ||
    !plainRecord(input) ||
    !Array.isArray(input.scripts) ||
    !Array.isArray(input.cards)
  )
    return [];
  const out: Observation[] = [];
  const structured: Record<string, unknown>[] = [];
  const detail = /\/jobs\/[^/]+\/?$/.test(new URL(page).pathname);
  function add(obj: Record<string, unknown>, card = false) {
    const rawUrl = safeLink(obj.url, page);
    const url =
      rawUrl ||
      (!obj.url && (!detail || (!card && structured.length === 1))
        ? page
        : undefined);
    if (!url || !pilotPage(url)) return;
    const canonical = new URL(url);
    canonical.hash = "";
    for (const key of [...canonical.searchParams.keys()])
      if (/^utm_|^ref$/.test(key)) canonical.searchParams.delete(key);
    const token = plainRecord(obj.identifier)
      ? obj.identifier.value
      : obj.identifier;
    const platformId =
      typeof token === "string" && token.trim() && token.length <= 200
        ? token.trim()
        : undefined;
    const capture = posting(obj);
    if (!capture.values.title) return;
    const isSearch = canonical.pathname.replace(/\/$/, "").endsWith("/jobs");
    const parts = [
      capture.values.employer,
      capture.values.title,
      capture.values.location,
    ].map((v) => v?.trim().toLowerCase().replace(/\s+/g, " "));
    if (!platformId && isSearch && (!rawUrl || parts.some((v) => !v))) return;
    const identity = platformId
      ? "id:" + platformId
      : isSearch
        ? "composite:" + JSON.stringify([canonical.href, ...parts])
        : "url:" + canonical.href;
    if (card) {
      capture.source = "page_card";
      for (const e of capture.evidence) e.source = "page_card";
    }
    out.push({
      id: pilotOrigin + "|" + identity,
      url: canonical.href,
      apply: safeLink(obj.applicationUrl, page),
      posted:
        typeof obj.datePosted === "string"
          ? obj.datePosted.slice(0, 100)
          : undefined,
      deadline:
        typeof obj.validThrough === "string"
          ? obj.validThrough.slice(0, 100)
          : undefined,
      publisherClosed:
        card && typeof obj.closed === "boolean" ? obj.closed : undefined,
      capture,
      detail: !card && detail && canonical.pathname === new URL(page).pathname,
    });
  }
  let count = 0;
  function walk(root: unknown) {
    const stack = [root];
    while (stack.length && count++ < 5000 && structured.length < 200) {
      const obj = stack.pop();
      if (Array.isArray(obj)) {
        for (const item of obj.slice(0, 500)) stack.push(item);
        continue;
      }
      if (!plainRecord(obj)) continue;
      if ([obj["@type"]].flat().includes("JobPosting")) structured.push(obj);
      for (const key of ["@graph", "itemListElement", "item"])
        if (obj[key]) stack.push(obj[key]);
    }
  }
  for (const card of input.cards.slice(0, 200))
    if (plainRecord(card)) {
      try {
        add(card, true);
      } catch {
        /* malformed card */
      }
    }
  let bytes = 0;
  for (const script of input.scripts.slice(0, 48)) {
    if (typeof script !== "string" || (bytes += script.length) > 256000) break;
    try {
      walk(JSON.parse(script));
    } catch {
      /* malformed structured record */
    }
  }
  for (const record of structured) {
    try {
      add(record);
    } catch {
      /* Skip this malformed listing and retain its neighbors. */
    }
  }
  return out;
}
