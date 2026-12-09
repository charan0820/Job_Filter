import { test, expect } from "vitest";
import { manual } from "../src/extraction";
import { merge } from "../src/opportunity-store";
import { opportunityCsv } from "../src/opportunity-csv";

test("export keeps display order, original ranks and quoted multiline values", () => {
  const job = merge(
    undefined,
    { id: "a", url: "", detail: false, capture: manual("private description") },
    0,
  );
  job.corrections = { title: 'Engineer, "Data"\nHyderabad', employer: "Élan" };
  job.notes = "private note";
  const csv = opportunityCsv([
    { job, rank: 7, isClosed: false },
    {
      job: { ...job, corrections: { title: "Other" } },
      rank: 1,
      isClosed: true,
    },
  ]);
  expect(csv).toContain('\r\n"7","Engineer, ""Data""\nHyderabad","Élan"');
  expect(csv.indexOf('"7"')).toBeLessThan(csv.indexOf('"1"'));
  expect(csv).not.toContain("private");
});
test("spreadsheet formula prefixes are treated as literal text", () => {
  const job = merge(
    undefined,
    { id: "a", url: "", detail: false, capture: manual("Example") },
    0,
  );
  for (const title of ["=1+2", "  +123", "-123", "@SUM(A1)", "\t=1", "＝123"]) {
    job.corrections.title = title;
    expect(opportunityCsv([{ job, rank: 1, isClosed: false }])).toContain(
      `"'${title}"`,
    );
  }
});
