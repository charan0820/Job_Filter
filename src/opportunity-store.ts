import type { Observation } from "./discovery";
import { fields, type Field, type EvaluationResult } from "./core/model";
export const statuses = [
  "Discovered",
  "Saved",
  "Considering",
  "Applied",
  "Interviewing",
  "Rejected",
  "Offer received",
] as const;
export interface Opportunity extends Observation {
  notes?: string;
  followUp?: string;
  firstSeen: number;
  lastSeen: number;
  updated: number;
  status: (typeof statuses)[number];
  manualClosed: boolean;
  corrections: Partial<Record<Field, string>>;
  detailFields: Field[];
  sourceKey?: string;
  profileKey?: string;
  evaluation?: EvaluationResult;
}
let database: Promise<IDBDatabase> | undefined;
function open() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("job-lens-opportunities", 3);
    req.onupgradeneeded = () => {
      const store = req.result.objectStoreNames.contains("jobs")
        ? req.transaction!.objectStore("jobs")
        : req.result.createObjectStore("jobs", { keyPath: "id" });
      if (!store.indexNames.contains("url")) store.createIndex("url", "url");
      if (!store.indexNames.contains("sourceKey"))
        store.createIndex("sourceKey", "sourceKey", { unique: true });
      store.createIndex("followUp", "followUp");
    };
    req.onsuccess = () => {
      req.result.onversionchange = () => {
        req.result.close();
        database = undefined;
      };
      resolve(req.result);
    };
    req.onerror = () => {
      database = undefined;
      reject(req.error);
    };
  }));
}
export async function followUpCounts(today: string) {
  const db = await open();
  const tx = db.transaction("jobs");
  const dates = tx.objectStore("jobs").index("followUp");
  const overdue = dates.count(IDBKeyRange.upperBound(today, true));
  const due = dates.count(today);
  return new Promise<{ overdue: number; today: number }>((resolve, reject) => {
    tx.oncomplete = () =>
      resolve({ overdue: overdue.result, today: due.result });
    tx.onabort = () => reject(tx.error);
  });
}
export async function allJobs(): Promise<Opportunity[]> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = db.transaction("jobs").objectStore("jobs").getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function getJob(id: string): Promise<Opportunity | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = db.transaction("jobs").objectStore("jobs").get(id);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function mutate(
  id: string,
  change: (old: Opportunity | undefined) => Opportunity | undefined,
  url?: string,
) {
  const db = await open();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction("jobs", "readwrite"),
      store = tx.objectStore("jobs");
    let error: unknown;
    function apply(old?: Opportunity) {
      try {
        const next = change(old);
        if (next) store.put(next);
        else store.delete(id);
      } catch (e) {
        error = e;
        tx.abort();
      }
    }
    const read = store.get(id);
    read.onsuccess = () => {
      if (!read.result && url) {
        const alias = store.index("sourceKey").get(id);
        alias.onsuccess = () => {
          if (alias.result) {
            apply(alias.result);
            return;
          }
          const byUrl = store.index("url").getAll(url);
          byUrl.onsuccess = () => {
            const [match] = byUrl.result;
            apply(
              byUrl.result.length === 1 &&
                (id.startsWith("manual:") ||
                  id.includes("|url:") ||
                  (match.id.startsWith("manual:") && !match.sourceKey) ||
                  (match.id.includes("|url:") && !match.sourceKey))
                ? match
                : undefined,
            );
          };
        };
      } else apply(read.result);
    };
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(error ?? tx.error ?? Error("Opportunity update interrupted."));
  });
}
export async function clearJobs() {
  const db = await open();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("jobs", "readwrite");
    tx.objectStore("jobs").clear();
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
export function merge(
  old: Opportunity | undefined,
  item: Observation,
  now: number,
): Opportunity {
  if (!old)
    return {
      ...item,
      firstSeen: now,
      lastSeen: now,
      updated: now,
      status: "Discovered",
      manualClosed: false,
      corrections: {},
      detailFields: item.detail
        ? (Object.keys(item.capture.values) as Field[])
        : [],
    };
  const next = {
    ...old,
    lastSeen: now,
    capture: {
      ...old.capture,
      values: { ...old.capture.values },
      evidence: [...old.capture.evidence],
    },
    detailFields: [...old.detailFields],
  };
  for (const field of fields) {
    if (
      item.detail &&
      old.detailFields.includes(field) &&
      item.capture.values[field] === undefined
    ) {
      delete next.capture.values[field];
      next.capture.evidence = next.capture.evidence.filter(
        (e) => e.field !== field,
      );
      next.detailFields = next.detailFields.filter((f) => f !== field);
      continue;
    }
    if (
      item.capture.values[field] === undefined ||
      (!item.detail && old.detailFields.includes(field))
    )
      continue;
    next.capture.values[field] = item.capture.values[field];
    next.capture.evidence = next.capture.evidence
      .filter((e) => e.field !== field)
      .concat(item.capture.evidence.filter((e) => e.field === field));
    if (item.detail && !next.detailFields.includes(field))
      next.detailFields.push(field);
  }
  if (item.detail) {
    next.detail = true;
    next.capture.source = item.capture.source;
  }
  if (old.id !== item.id && item.id.includes("|id:")) next.sourceKey = item.id;
  for (const key of ["url", "posted", "deadline", "apply"] as const)
    if (item[key] && (item.detail || !old.detail || !old[key]))
      next[key] = item[key]!;
  if (item.publisherClosed !== undefined)
    next.publisherClosed = item.publisherClosed;
  const byField = (a: { field: Field }, b: { field: Field }) =>
    fields.indexOf(a.field) - fields.indexOf(b.field);
  next.capture.evidence.sort(byField);
  const evidenceChanged =
    JSON.stringify({
      ...old.capture,
      evidence: [...old.capture.evidence].sort(byField),
    }) !== JSON.stringify(next.capture);
  if (evidenceChanged) delete next.profileKey;
  if (
    evidenceChanged ||
    (
      [
        "url",
        "apply",
        "posted",
        "deadline",
        "publisherClosed",
        "detail",
      ] as const
    ).some((k) => old[k] !== next[k])
  ) {
    next.updated = now;
  }
  return next;
}
export function closed(job: Opportunity, now = Date.now()) {
  const d = job.deadline ?? "";
  const expiry = /^\d{4}-\d{2}-\d{2}$/.test(d)
    ? Date.parse(d + "T23:59:59.999-12:00")
    : /T.*(?:Z|[+-]\d{2}:\d{2})$/i.test(d)
      ? Date.parse(d)
      : NaN;
  return job.manualClosed || job.publisherClosed === true || expiry < now;
}
