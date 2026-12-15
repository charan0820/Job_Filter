import { portable, preview, validate, type DataSet } from "./backup";
import {
  transaction,
  stores,
  request,
  type Opportunity,
} from "./opportunity-store";
import { screener, refresh } from "./screen-opportunities";
import { plainRecord } from "./core/model";
async function read(tx: IDBTransaction): Promise<DataSet> {
  const [jobs, activity, interviews] = await Promise.all(
    stores.slice(0, 3).map((name) => request(tx.objectStore(name).getAll())),
  );
  return { jobs: jobs.map(portable), activity, interviews };
}
export const snapshot = () => transaction(read, "readonly");
export async function exportData(include: boolean) {
  const settings = include
    ? await chrome.storage.local.get([
        "profile",
        "rankingPreset",
        "workspaceView",
        "theme",
        "reminderDefaults",
      ])
    : undefined;
  return validate({
    format: "job-lens",
    version: 1,
    ...(await snapshot()),
    settings,
  });
}
export async function restore(input: unknown) {
  if (!plainRecord(input) || !Array.isArray(input.replace))
    throw Error("Invalid restore choices.");
  const incoming = validate(input.pack),
    replace = new Set(input.replace);
  const { screen } = await screener();
  const count = await transaction(async (tx) => {
    const plan = preview(await read(tx), incoming);
    if (JSON.stringify(plan) !== JSON.stringify(input.plan))
      throw Error("Local records changed. Preview again.");
    const mapping = new Map<string, string>();
    for (const [i, row] of plan.entries()) {
      if (
        row.kind !== "new" &&
        !(row.kind === "conflict" && replace.has(row.id))
      )
        continue;
      const id = row.localId ?? row.id;
      const j: Opportunity = { ...incoming.jobs[i]!, id };
      if (row.localId) {
        for (const name of stores.slice(1)) {
          const child = tx.objectStore(name);
          for (const k of await request(child.index("jobId").getAllKeys(id)))
            child.delete(k);
        }
        j.revision = Math.max(row.revision, j.revision ?? 0) + 1;
        if (row.id !== id && !j.sourceKey && row.id.includes("|id:"))
          j.sourceKey = row.id;
      }
      mapping.set(row.id, id);
      tx.objectStore("jobs").put(screen(j));
    }
    for (const name of ["activity", "interviews"] as const) {
      for (const item of incoming[name]) {
        const jobId = mapping.get(item.jobId);
        if (jobId) tx.objectStore(name).add({ ...item, jobId });
      }
    }
    return mapping.size;
  });
  let warning = "";
  if (input.settings === true && incoming.settings) {
    try {
      await chrome.storage.local.set(incoming.settings);
      await refresh();
    } catch {
      warning =
        "Applications merged. Check your profile and preferences. Settings or re-screening could not finish.";
    }
  }
  return { count, warning };
}
