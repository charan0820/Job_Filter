import type { Opportunity } from "./opportunity-store";
import { applicationWindow } from "./core/timing";
import { payLabel, verdictLabels } from "./ranking";

export interface ExportRow {
  job: Opportunity;
  rank: number;
  isClosed: boolean;
}

function cell(value: string | number | undefined) {
  let text = String(value ?? "");
  // Quoting alone does not stop spreadsheet programs from evaluating formulas.
  if (/^\s*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function opportunityCsv(rows: ExportRow[]) {
  const header = [
    "Rank",
    "Job title",
    "Employer",
    "Location",
    "Work arrangement",
    "Employment type",
    "Compensation",
    "Eligibility",
    "Application stage",
    "Closed or expired",
    "Follow-up date",
    "Application deadline",
    "Posting URL",
    "Application URL",
  ];
  const lines = [header.map(cell).join(",")];
  for (const { job, rank, isClosed } of rows) {
    const values = { ...job.capture.values, ...job.corrections };
    lines.push(
      [
        rank,
        values.title,
        values.employer,
        values.location,
        values.workMode,
        values.employment,
        payLabel(job),
        job.evaluation && verdictLabels[job.evaluation.verdict],
        job.status,
        isClosed ? "Yes" : "No",
        job.followUp,
        applicationWindow(job.capture, job.corrections, job.deadline).deadline,
        job.url,
        job.apply,
      ]
        .map(cell)
        .join(","),
    );
  }
  return "\uFEFF" + lines.join("\r\n") + "\r\n";
}
