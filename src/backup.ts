import { fields, plainRecord, MAX_TEXT, type Field } from "./core/model";
import { linkHint, boardLinks } from "./core/safety-links";
import { statuses, type Opportunity } from "./opportunity-store";
import { validateRound, offsets, type Interview } from "./interviews";
import type { Activity } from "./application";
import { validDate } from "./follow-up";
import { parseProfile } from "./profile";
import { reminderDefaults } from "./reminders";
import { presets } from "./rank-presets";

export interface DataSet {
  jobs: Opportunity[];
  activity: Activity[];
  interviews: Interview[];
}
function check(ok: unknown): asserts ok {
  if (!ok)
    throw Error("Invalid or unsupported Job Lens backup. No changes made.");
}
function str(v: unknown, n = MAX_TEXT): v is string {
  return typeof v === "string" && v.length <= n;
}
function id(v: unknown): v is string {
  return str(v, 8192) && !!v.trim() && !/[\u0000-\u001f]/.test(v);
}
function timestamp(v: unknown): v is number {
  return (
    typeof v === "number" &&
    Number.isSafeInteger(v) &&
    v >= 0 &&
    v <= 253402300799999
  );
}
function field(v: unknown) {
  return fields.includes(v as Field);
}
function values(v: unknown) {
  return (
    plainRecord(v) && Object.entries(v).every(([k, x]) => field(k) && str(x))
  );
}
function source(v: unknown) {
  return (
    str(v) &&
    [
      "json_ld",
      "page_card",
      "public_feed",
      "lever_feed",
      "selected_text",
      "manual_text",
      "user_correction",
      "sample",
    ].includes(v)
  );
}
function unique(rows: { id: string }[]) {
  check(new Set(rows.map((r) => r.id)).size === rows.length);
}
export function portable(j: Opportunity) {
  const copy = { ...j };
  delete copy.evaluation;
  delete copy.profileKey;
  return copy;
}
function job(v: unknown) {
  check(
    plainRecord(v) &&
      Object.keys(v).every((k) =>
        "id url apply posted deadline publisherClosed capture detail revision reminders stageSince appliedOn archivedAt notes followUp firstSeen lastSeen updated status manualClosed corrections detailFields sourceKey"
          .split(" ")
          .includes(k),
      ),
  );
  check(
    id(v.id) &&
      (v.sourceKey === undefined || id(v.sourceKey)) &&
      str(v.url, 4096),
  );
  for (const url of [v.url, v.apply])
    if (url !== undefined && url !== "")
      check(
        str(url, 4096) &&
          /^https?:\/\//i.test(url) &&
          linkHint(url)?.credentials === false,
      );
  check(
    timestamp(v.firstSeen) &&
      timestamp(v.lastSeen) &&
      timestamp(v.updated) &&
      [v.stageSince, v.archivedAt, v.revision].every(
        (x) => x === undefined || timestamp(x),
      ),
  );
  check(
    [v.followUp, v.appliedOn].every(
      (x) => x === undefined || (str(x) && validDate(x)),
    ) &&
      [v.notes, v.posted, v.deadline].every((x) => x === undefined || str(x)),
  );
  check(
    statuses.some((x) => x === v.status) &&
      typeof v.manualClosed === "boolean" &&
      typeof v.detail === "boolean" &&
      (v.publisherClosed === undefined ||
        typeof v.publisherClosed === "boolean"),
  );
  check(
    values(v.corrections) &&
      Array.isArray(v.detailFields) &&
      v.detailFields.every(field),
  );
  const c = v.capture;
  check(
    plainRecord(c) &&
      source(c.source) &&
      values(c.values) &&
      Array.isArray(c.evidence) &&
      c.evidence.length <= 2048 &&
      c.evidence.every(
        (e) =>
          plainRecord(e) &&
          field(e.field) &&
          source(e.source) &&
          str(e.path) &&
          str(e.excerpt),
      ),
  );
  if (c.links !== undefined)
    check(
      Array.isArray(c.links) && boardLinks(c.links).length === c.links.length,
    );
  if (v.reminders !== undefined) {
    check(plainRecord(v.reminders));
    for (const [k, a] of Object.entries(v.reminders)) {
      check(k === "deadline" || k === "followUp");
      offsets(a);
    }
  }
  return {
    ...v,
    capture: {
      values: c.values,
      source: c.source,
      evidence: c.evidence,
      links: c.links === undefined ? undefined : boardLinks(c.links),
    },
  } as unknown as Opportunity;
}
function preferences(v: unknown) {
  check(plainRecord(v));
  const { rankingPreset, workspaceView, theme, profile } = v;
  check(
    rankingPreset === undefined ||
      (str(rankingPreset) && Object.hasOwn(presets, rankingPreset)),
  );
  check(
    workspaceView === undefined ||
      (str(workspaceView) &&
        ["list", "board", "upcoming", "archive"].includes(workspaceView)),
  );
  return {
    ...(["dark", "light", "system"].includes(String(theme)) &&
    typeof theme === "string"
      ? { theme }
      : {}),
    ...(profile === undefined ? {} : { profile: parseProfile(profile) }),
    ...(rankingPreset ? { rankingPreset } : {}),
    ...(workspaceView ? { workspaceView } : {}),
    reminderDefaults: reminderDefaults(v.reminderDefaults),
  };
}
export function validate(v: unknown) {
  check(
    plainRecord(v) &&
      v.version === 1 &&
      v.format === "job-lens" &&
      Array.isArray(v.jobs) &&
      Array.isArray(v.activity) &&
      Array.isArray(v.interviews),
  );
  const jobs = v.jobs.map(job);
  unique(jobs);
  const ids = new Set(jobs.map((j) => j.id));
  const aliases = jobs.flatMap((j) =>
    j.sourceKey && j.sourceKey !== j.id ? [j.sourceKey] : [],
  );
  check(new Set([...ids, ...aliases]).size === ids.size + aliases.length);
  const activity = v.activity.map((a) => {
    check(
      plainRecord(a) &&
        id(a.id) &&
        id(a.jobId) &&
        ids.has(a.jobId) &&
        timestamp(a.at) &&
        str(a.message),
    );
    return { id: a.id, jobId: a.jobId, at: a.at, message: a.message };
  });
  const interviews = v.interviews.map((r) => {
    check(plainRecord(r) && id(r.jobId) && ids.has(r.jobId));
    return validateRound(r, r.jobId);
  });
  unique(activity);
  unique(interviews);
  return {
    format: "job-lens",
    version: 1,
    jobs,
    activity,
    interviews,
    settings: v.settings === undefined ? undefined : preferences(v.settings),
  };
}
function canonical(value: unknown) {
  return JSON.stringify(value, (_, v) =>
    plainRecord(v)
      ? Object.fromEntries(
          Object.keys(v)
            .sort()
            .map((k) => [k, v[k]]),
        )
      : v,
  );
}
function snapshots(data: DataSet) {
  const map = new Map(
    data.jobs.map((j) => [
      j.id,
      {
        // Replacing a local record advances its edit guard even when content matches.
        job: { ...portable(j), revision: undefined },
        activity: [] as Activity[],
        interviews: [] as Interview[],
      },
    ]),
  );
  for (const a of data.activity) map.get(a.jobId)?.activity.push(a);
  for (const r of data.interviews) map.get(r.jobId)?.interviews.push(r);
  return map;
}
export function preview(local: DataSet, incoming: DataSet) {
  const byKey = new Map<string, Opportunity>(),
    byUrl = new Map<string, Opportunity | null>();
  for (const j of local.jobs) {
    byKey.set(j.id, j);
    if (j.sourceKey) byKey.set(j.sourceKey, j);
    if (j.url) byUrl.set(j.url, byUrl.has(j.url) ? null : j);
  }
  const used = new Set<string>(),
    current = snapshots(local),
    backup = snapshots(incoming);
  return incoming.jobs.map((j) => {
    const a = byKey.get(j.id),
      b = j.sourceKey ? byKey.get(j.sourceKey) : undefined;
    check(!a || !b || a.id === b.id);
    const old = a ?? b ?? byUrl.get(j.url);
    if (old) {
      check(!used.has(old.id));
      used.add(old.id);
    }
    const same =
      old && canonical(current.get(old.id)) === canonical(backup.get(j.id));
    return {
      id: j.id,
      localId: old?.id,
      revision: old?.revision ?? 0,
      updated: old?.updated,
      lastSeen: old?.lastSeen,
      kind: !old ? "new" : same ? "same" : "conflict",
    };
  });
}
