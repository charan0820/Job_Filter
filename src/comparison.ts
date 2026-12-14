import { filters, clean, type Evidence, type Field } from "./core/model";
import { names, questions } from "./criteria";
import { applicationWindow } from "./core/timing";
import { claims } from "./core/evaluate";
import { payBasis, type RankedJobs } from "./rank-presets";
import { verdictLabels } from "./ranking";
import type { Opportunity } from "./opportunity-store";

type Cell = { text: string; evidence?: Evidence[]; notes?: string[] };
export type ComparisonRow = {
  label: string;
  cells: Cell[];
  different: boolean;
};
export function titleOf(j: Opportunity) {
  return (j.corrections.title ?? j.capture.values.title) || "Title unavailable";
}
export function compareJobs(
  ids: string[],
  ranked: RankedJobs,
  now = Date.now(),
) {
  const entries = ids.flatMap((id) => ranked.get(id) ?? []);
  const columns = entries.map(({ job, pay }) => {
    const values = { ...job.capture.values, ...job.corrections };
    const r = job.evaluation!;
    const timing = applicationWindow(
      job.capture,
      job.corrections,
      job.deadline,
      now,
    );
    const cells = new Map<string, Cell>();
    // Show stated terms even when the user hasn't enabled the associated check.
    const description = claims({
      ...job.capture,
      corrections: job.corrections,
    }).filter((c) => c.e.field === "description");
    function stated(label: string, pattern: RegExp) {
      const existing = cells.get(label);
      if (existing && existing.text !== "Unspecified") return;
      const matches = description.filter((c) => pattern.test(c.text));
      if (!matches.length) return;
      const unique = [...new Set(matches.map((c) => c.text))];
      cells.set(label, {
        text: unique
          .map((s) => (s.length > 160 ? s.slice(0, 157) + "…" : s))
          .join("\n"),
        evidence: matches.map((c) => c.e),
      });
    }
    const field = (label: string, key: Field) => {
      const text = values[key] || "Unspecified";
      const evidence: Evidence[] =
        job.corrections[key] !== undefined
          ? [
              {
                source: "user_correction",
                field: key,
                excerpt: text,
                path: key,
              },
            ]
          : job.capture.evidence.filter((e) => e.field === key);
      cells.set(label, { text, evidence });
    };
    cells.set("Eligibility", { text: verdictLabels[r.verdict] });
    field("Employer", "employer");
    cells.set("Disclosed pay", {
      text: pay.label || "Unspecified",
      evidence: pay.evidence,
    });
    cells.set("Pay comparison", { text: payBasis(pay) });
    field("Work arrangement", "workMode");
    field("Location", "location");
    field("Employment type", "employment");
    const { matched, unrecorded } = r.technicalFit;
    const required = [...matched, ...unrecorded].filter(
      (s) => s.importance === "required",
    );
    const skills = (items: typeof matched) =>
      items
        .map((s) => s.name)
        .sort()
        .join(", ");
    cells.set("Required skills matched", {
      text: required.length
        ? matched.filter((s) => s.importance === "required").length +
          " of " +
          required.length
        : "Unspecified",
      evidence: required.map((s) => s.evidence),
    });
    cells.set("Matched skills", {
      text: skills(matched) || "None identified",
      evidence: matched.map((s) => s.evidence),
    });
    cells.set("Skills absent from profile", {
      text: skills(unrecorded) || "None identified",
      evidence: unrecorded.map((s) => s.evidence),
    });
    field("Experience requirement", "experience");
    stated(
      "Experience requirement",
      /^(?:advertised experience range|(?:professional |minimum )?experience)\s*[:–-]|\b(?:months?|years?) (?:of )?(?:professional )?experience\b/i,
    );
    stated(
      "Internship duration",
      /^(?:internship )?duration\s*(?::|of|is|-)|^\d{1,3}[ -]?(?:weeks?|months?) internship\b/i,
    );
    field("Start date", "startDate");
    stated(
      "Start date",
      /^(?:joining date|(?:internship |job )?start date|(?:must )?join (?:by|on|between))\b/i,
    );
    stated(
      "Notice period",
      /\b(?:notice period|immediate join(?:ers?|ing)|join within)\b/i,
    );
    stated("Shifts", /\b(?:shifts?|work weekends?)\b/i);
    stated("Relocation", /\brelocat(?:e|ion|ing)\b/i);
    stated(
      "Service agreements",
      /\b(?:(?:service|employment|training) bond|service agreement|minimum service|bond (?:required|period))\b|^bond:/i,
    );
    cells.set("Job safety", {
      text:
        r.safety.map((f) => f.severity + " · " + f.explanation).join("\n") ||
        "No findings",
    });
    cells.set("Application deadline", {
      text:
        timing.deadline ??
        (timing.message.startsWith("Verify") ? timing.message : "Unspecified"),
      evidence: job.capture.evidence.filter((e) => e.field === "deadline"),
    });
    cells.set("Availability", {
      text:
        timing.closed || job.manualClosed || job.publisherClosed
          ? "Closed / expired"
          : "No closure indicated",
    });
    cells.set("Application stage", { text: job.status });
    for (const key of filters) {
      const checks = r.results.filter(
        (c) => c.filter === key && c.mode !== "ignored",
      );
      if (!checks.length) continue;
      const labels = {
        pass: "Pass",
        fail: "Fail",
        unknown: "Needs verification",
        not_applicable: "Not applicable",
      };
      cells.set(names[key] + " check", {
        text: checks.map((c) => labels[c.status] + " · " + c.mode).join("\n"),
        notes: [
          ...new Set(
            checks.flatMap((c) =>
              c.status === "unknown"
                ? [c.explanation, questions[key]]
                : [c.explanation],
            ),
          ),
        ],
        evidence: checks.flatMap((c) => c.evidence),
      });
    }
    return cells;
  });
  const labels = new Set(columns.flatMap((column) => [...column.keys()]));
  const rows: ComparisonRow[] = Array.from(labels, (label) => {
    const cells = columns.map(
      (column) => column.get(label) ?? { text: "Not applicable" },
    );
    const different =
      new Set(cells.map((c) => clean([c.text, ...(c.notes ?? [])].join(" "))))
        .size > 1;
    return { label, cells, different };
  });
  return rows.sort((a, b) => Number(b.different) - Number(a.different));
}
