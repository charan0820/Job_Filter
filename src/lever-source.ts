import { posting, readableDescription } from "./extraction";
import { plainRecord } from "./core/model";
import type { Observation } from "./discovery";

export const leverPermission = "https://api.lever.co/*";
export const boards = [
  ["meesho", "Meesho"],
  ["fampay", "Fam (formerly FamPay)"],
  ["cred", "CRED"],
  ["Wayground", "Wayground"],
  ["hevodata", "Hevo Data"],
  ["merklescience", "Merkle Science"],
  ["weekdayworks", "Weekday"],
  ["drivetrain", "Drivetrain"],
].map(([slug, name]) => ({
  slug,
  name,
  label: name,
  manual: false,
  original: ["meesho", "fampay", "cred"].includes(slug),
  url: "https://api.lever.co/v0/postings/" + slug + "?mode=json",
}));
// Keep one-time sources outside the registered automatic discovery routes.
export const manualBoards = [0, 100].map((skip) => ({
  slug: "paytm",
  name: "Paytm",
  manual: true,
  original: false,
  url:
    "https://api.lever.co/v0/postings/paytm?mode=json&limit=100&skip=" + skip,
  label: "Paytm · page " + (skip / 100 + 1),
}));
export function leverBoard(page: string) {
  return (
    boards.find((b) => b.url === page) ??
    manualBoards.find((b) => b.url === page)
  );
}
export function leverObservations(
  records: unknown[],
  page: string,
): Observation[] {
  const board = leverBoard(page);
  if (!board) return [];
  const jobs = new Map<string, Observation>();
  for (const rec of records.slice(0, 100)) {
    if (
      !plainRecord(rec) ||
      typeof rec.id !== "string" ||
      !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(rec.id) ||
      typeof rec.text !== "string" ||
      !rec.text.trim()
    )
      continue;
    const url = "https://jobs.lever.co/" + board.slug + "/" + rec.id;
    if (rec.hostedUrl !== url) continue;
    try {
      const categories = plainRecord(rec.categories) ? rec.categories : {};
      const sections = Array.isArray(rec.lists)
        ? rec.lists
            .slice(0, 40)
            .flatMap((s) =>
              plainRecord(s) && typeof s.content === "string"
                ? [s.text, readableDescription(s.content)]
                : [],
            )
        : [];
      const description = [
        rec.descriptionPlain,
        ...sections,
        rec.additionalPlain,
      ]
        .filter((v) => typeof v === "string")
        .join("\n");
      const capture = posting({
        title: rec.text,
        hiringOrganization: { name: board.name },
        description,
        jobLocation: { address: { addressLocality: categories.location } },
        employmentType: categories.commitment,
        jobLocationType:
          rec.workplaceType === "onsite" ? "on-site" : rec.workplaceType,
        incentiveCompensation: rec.salaryDescriptionPlain,
      });
      capture.source = "lever_feed";
      for (const e of capture.evidence) e.source = "lever_feed";
      const id = "lever:" + board.slug + "|id:" + rec.id;
      const apply = rec.applyUrl === url + "/apply" ? rec.applyUrl : undefined;
      jobs.set(id, { id, url, apply, capture, detail: true });
    } catch {
      // Skip malformed or oversized postings independently.
    }
  }
  return [...jobs.values()];
}
