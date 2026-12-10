import type { RawListingCapture } from "./core/model";
import type { Opportunity } from "./opportunity-store";

type Values = RawListingCapture["values"];
export function isInternship(values: Values) {
  return /\bintern(?:ship)?s?\b/i.test(
    [values.title, values.employment].join(" "),
  );
}
function normalize(value: string | undefined) {
  return (value ?? "")
    .normalize("NFKC")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}
function matchKey(values: Values) {
  const employer = normalize(values.employer).replace(
    /\s+(?:pvt\.? ltd\.?|private limited|inc\.?)$/,
    "",
  );
  const title = normalize(values.title)
    .replace(/\b(?:sr|jr)\.?(?=\s)/g, (v) =>
      v.startsWith("sr") ? "senior" : "junior",
    )
    .replace(/\binternship\b/g, "intern")
    .replace(/\b(?:front|back)[ -]end\b/g, (v) => v.replace(/[ -]/, ""))
    .replace(/[-–—(),]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const location = normalize(values.location)
    .replace(/\bbangalore\b/g, "bengaluru")
    .replace(/,\s*india$/, "");
  if (
    [employer, title, location].some(
      (s) =>
        !s ||
        /^(?:unknown|n\/a|not specified|undisclosed|confidential)$/.test(s),
    )
  )
    return;
  return JSON.stringify([employer, title, location]);
}
function host(job: Opportunity) {
  return job.url ? new URL(job.url).hostname.replace(/^(?:www|in)\./, "") : "";
}
// Keep one representative per host so large groups do not generate pairwise links.
export function possibleDuplicates(jobs: Opportunity[]) {
  const groups = new Map<string, Map<string, Opportunity>>();
  const keys = new Map<string, string>();
  for (const job of jobs) {
    const key = matchKey({ ...job.capture.values, ...job.corrections });
    const site = host(job);
    if (!key || !site) continue;
    const group = groups.get(key) ?? new Map<string, Opportunity>();
    if (!group.has(site)) group.set(site, job);
    groups.set(key, group);
    keys.set(job.id, key);
  }
  const matches = new Map<string, Opportunity[]>();
  for (const job of jobs) {
    const group = groups.get(keys.get(job.id) ?? "");
    if (!group || group.size < 2) continue;
    const site = host(job);
    const otherSites: Opportunity[] = [];
    for (const [otherHost, other] of group) {
      if (otherHost !== site) otherSites.push(other);
      if (otherSites.length === 5) break;
    }
    matches.set(job.id, otherSites);
  }
  return matches;
}

// Same-board reposts need stronger evidence than matching titles alone.
export function possibleReposts(jobs: Opportunity[]) {
  const byContent = new Map<string, Opportunity[]>();
  for (const job of jobs) {
    const values = { ...job.capture.values, ...job.corrections };
    const key = matchKey(values);
    if (!key || !job.url) continue;
    const description = normalize(
      values.description
        ?.split(/\r?\n/)
        .filter(
          (s) =>
            !/^\s*(?:title|job title|company|employer|location|posted|date posted|deadline|application deadline|apply by|url)\s*:/i.test(
              s,
            ),
        )
        .join(" "),
    );
    if (description.length < 120) continue;
    const fingerprint = JSON.stringify([key, host(job), description]);
    const group = byContent.get(fingerprint) ?? [];
    group.push(job);
    byContent.set(fingerprint, group);
  }
  const results = new Map<string, Opportunity[]>();
  for (const group of byContent.values()) {
    if (group.length < 2) continue;
    const distinct = new Map<string, Opportunity>();
    for (const item of group) {
      const url = new URL(item.url);
      url.hash = "";
      for (const param of [...url.searchParams.keys()])
        if (/^utm_|^ref$/i.test(param)) url.searchParams.delete(param);
      distinct.set(url.href, item);
    }
    if (distinct.size < 2) continue;
    const representatives = [...distinct.values()].slice(0, 6);
    for (const item of distinct.values())
      results.set(
        item.id,
        representatives.filter((other) => other.id !== item.id).slice(0, 5),
      );
  }
  return results;
}
