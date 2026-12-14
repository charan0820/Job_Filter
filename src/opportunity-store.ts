import type { Observation } from "./discovery";
import { changes, type Activity } from "./application";
import { applicationWindow } from "./core/timing";
import { fields, type Field, type EvaluationResult } from "./core/model";
export const statuses = [
  "Discovered",
  "Saved",
  "Considering",
  "Applied",
  "Interviewing",
  "Offer received",
  "Accepted",
  "Rejected",
  "Withdrawn",
] as const;
export interface Opportunity extends Observation {
  revision?: number;
  reminders?: { deadline?: number[]; followUp?: number[] };
  stageSince?: number;
  appliedOn?: string;
  archivedAt?: number;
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
export function openStore() {
  return (database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open("job-lens-opportunities", 4);
    req.onupgradeneeded = () => {
      const store = req.result.objectStoreNames.contains("jobs")
        ? req.transaction!.objectStore("jobs")
        : req.result.createObjectStore("jobs", { keyPath: "id" });
      if (!store.indexNames.contains("url")) store.createIndex("url", "url");
      if (!store.indexNames.contains("sourceKey"))
        store.createIndex("sourceKey", "sourceKey", { unique: true });
      if (!store.indexNames.contains("followUp"))
        store.createIndex("followUp", "followUp");
      for (const name of ["activity", "interviews", "deliveries"]) {
        const child = req.result.createObjectStore(name, { keyPath: "id" });
        child.createIndex("jobId", "jobId");
        if (name !== "deliveries") child.createIndex("at", "at");
      }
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
export const stores = ["jobs", "activity", "interviews", "deliveries"];
export function request<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function transaction<T>(
  fn: (tx: IDBTransaction) => Promise<T>,
  mode: IDBTransactionMode = "readwrite",
) {
  const db = await openStore();
  const tx = db.transaction(stores, mode);
  const done = new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? Error("Changes were cancelled."));
  });
  try {
    const result = await fn(tx);
    await done;
    return result;
  } catch (e) {
    try {
      tx.abort();
    } catch {
      /* already closed */
    }
    await done.catch(() => {});
    throw e;
  }
}
export function historyFor(id: string): Promise<Activity[]> {
  return transaction(
    (tx) => request(tx.objectStore("activity").index("jobId").getAll(id)),
    "readonly",
  );
}
export function record(
  tx: IDBTransaction,
  jobId: string,
  message: string,
  at = Date.now(),
) {
  tx.objectStore("activity").add({
    id: crypto.randomUUID(),
    jobId,
    message,
    at,
  });
}
export function saveChange(
  tx: IDBTransaction,
  old: Opportunity | undefined,
  job: Opportunity,
  events: string[] = [],
) {
  const messages = [...changes(old, job), ...events];
  if (messages.length) {
    job.revision = (old?.revision ?? 0) + 1;
    job.updated = Date.now();
    for (const message of messages) record(tx, job.id, message);
  }
  tx.objectStore("jobs").put(job);
}
export function removeRecord(tx: IDBTransaction, id: string) {
  tx.objectStore("jobs").delete(id);
  for (const name of stores.slice(1)) {
    const children = tx.objectStore(name);
    const keys = children.index("jobId").getAllKeys(id);
    keys.onsuccess = () => {
      for (const key of keys.result) children.delete(key);
    };
  }
}
export async function followUpCounts(today: string) {
  const db = await openStore();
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
  const db = await openStore();
  return new Promise((resolve, reject) => {
    const r = db.transaction("jobs").objectStore("jobs").getAll();
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
export async function getJob(id: string): Promise<Opportunity | undefined> {
  const db = await openStore();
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
  const db = await openStore();
  return new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, "readwrite"),
      store = tx.objectStore("jobs");
    let error: unknown;
    function apply(old?: Opportunity) {
      try {
        const before = old && { ...old, corrections: { ...old.corrections } };
        const next = change(old);
        if (next) saveChange(tx, before, next);
        else removeRecord(tx, id);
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
  const db = await openStore();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, "readwrite");
    for (const name of stores) tx.objectStore(name).clear();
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
      stageSince: now,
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
  if (evidenceChanged || old.url !== next.url || old.apply !== next.apply)
    delete next.profileKey;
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
  return (
    job.manualClosed ||
    job.publisherClosed === true ||
    applicationWindow(job.capture, job.corrections, job.deadline, now).closed
  );
}
