import {
  transaction,
  request,
  removeRecord,
  saveChange,
  statuses,
  type Opportunity,
} from "./opportunity-store";
import { checkRevision, transition } from "./application";
import { plainRecord } from "./core/model";
import { validDate } from "./follow-up";

export const operations = {
  stage: "Change stage",
  followUp: "Set follow-up",
  clearDate: "Clear follow-up",
  archive: "Archive",
  restore: "Restore",
  delete: "Permanently delete",
};
type State = Pick<
  Opportunity,
  | "id"
  | "revision"
  | "status"
  | "followUp"
  | "stageSince"
  | "appliedOn"
  | "archivedAt"
>;
let undo: { token: string; before: State[]; expires: number } | undefined;
export function applyBulk(
  j: Opportunity,
  action: string,
  value: unknown,
  now: number,
) {
  switch (action) {
    case "stage":
      if (!statuses.some((s) => s === value)) throw Error("Choose a stage.");
      transition(j, value as Opportunity["status"], now);
      break;
    case "followUp":
      if (typeof value !== "string" || !validDate(value))
        throw Error("Choose a valid follow-up date.");
      j.followUp = value;
      break;
    case "clearDate":
      delete j.followUp;
      break;
    case "archive":
      j.archivedAt ??= now;
      break;
    case "restore":
      delete j.archivedAt;
      break;
    default:
      throw Error("Unknown bulk operation.");
  }
}
export async function bulk(input: unknown) {
  if (!plainRecord(input) || typeof input.action !== "string")
    throw Error("Invalid selection.");
  const { action, value } = input;
  const reversing = action === "undo";
  if (
    reversing &&
    (!undo || undo.token !== input.token || undo.expires < Date.now())
  )
    throw Error("Undo expired. Review the selected jobs.");
  const targets = reversing ? undo!.before : input.targets;
  if (
    !Array.isArray(targets) ||
    !targets.length ||
    new Set(targets.map((t) => t.id)).size !== targets.length
  )
    throw Error("Select distinct jobs.");
  if (action === "delete" && input.confirmed !== targets.length)
    throw Error("Confirm the deletion count.");
  const now = Date.now();
  const before: State[] = [];
  await transaction(async (tx) => {
    const jobs = tx.objectStore("jobs");
    const records: Opportunity[] = await Promise.all(
      targets.map((t) => request(jobs.get(t.id))),
    );
    records.forEach((job, i) => {
      if (!job) throw Error("A selected job was deleted. Refresh and retry.");
      checkRevision(job, targets[i].revision);
      if (action === "delete") {
        removeRecord(tx, job.id);
        return;
      }
      const next = { ...job };
      if (reversing) {
        const { status, appliedOn, stageSince, archivedAt, followUp } =
          targets[i];
        Object.assign(next, {
          status,
          appliedOn,
          stageSince,
          archivedAt,
          followUp,
        });
      } else applyBulk(next, action, value, now);
      saveChange(tx, job, next, reversing ? ["Bulk edit undone"] : []);
      const { id, status, appliedOn, stageSince, archivedAt, followUp } = job;
      before.push({
        id,
        status,
        appliedOn,
        stageSince,
        archivedAt,
        followUp,
        revision: next.revision ?? 0,
      });
    });
  });
  undo =
    !reversing && action !== "delete"
      ? { token: crypto.randomUUID(), before, expires: Date.now() + 30000 }
      : undefined;
  return undo?.token;
}
