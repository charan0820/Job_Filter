import {
  transaction,
  request,
  saveChange,
  type Opportunity,
} from "./opportunity-store";
import { transition, checkRevision } from "./application";
import { validateRound, describeRound, type Interview } from "./interviews";
import { plainRecord } from "./core/model";

export function interviews(id?: string): Promise<Interview[]> {
  return transaction((tx) => {
    const store = tx.objectStore("interviews");
    return request(id ? store.index("jobId").getAll(id) : store.getAll());
  }, "readonly");
}
export function saveRound(id: string, input: unknown, revision: unknown) {
  if (!plainRecord(input) || typeof input.move !== "boolean")
    throw Error("Invalid interview.");
  const round = validateRound(input.round, id);
  return transaction(async (tx) => {
    const job: Opportunity = await request(tx.objectStore("jobs").get(id));
    if (!job) throw Error("Application no longer exists.");
    checkRevision(job, revision);
    const rounds = tx.objectStore("interviews");
    const prior: Interview | undefined = await request(rounds.get(round.id));
    if (prior && prior.jobId !== id)
      throw Error("Interview belongs to another application.");
    const next = { ...job };
    if (input.move) transition(next, "Interviewing");
    rounds.put(round);
    saveChange(tx, job, next, [describeRound(round, prior)]);
  });
}
