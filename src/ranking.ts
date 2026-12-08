import type { EvaluationResult, Filter } from "./core/model";
import type { Opportunity } from "./opportunity-store";

export const verdictLabels = {
  meets_requirements: "Meets requirements",
  needs_verification: "Needs verification",
  no_requirements_configured: "No mandatory requirements",
  incompatible: "Incompatible",
};
export const rankingVersion = 1;
export function factors(r: EvaluationResult) {
  const pass = (key: Filter) =>
    Number(
      r.results.some(
        (row) =>
          row.filter === key && row.mode !== "ignored" && row.status === "pass",
      ),
    );
  return [
    {
      label: "Preferred criteria confirmed",
      value: r.preferences.filter((p) => p.status === "pass").length,
    },
    { label: "Target role confirmed", value: pass("target") },
    { label: "Technical skills matched", value: r.technicalFit.matched.length },
    {
      label: "Location and work preferences confirmed",
      value: pass("location") + pass("workMode"),
    },
    { label: "Compensation confirmed", value: pass("compensation") },
  ];
}
export function compareRank(a: Opportunity, b: Opportunity) {
  if (!a.evaluation || !b.evaluation)
    return (
      Number(!!b.evaluation) - Number(!!a.evaluation) ||
      a.id.localeCompare(b.id)
    );
  const order = Object.keys(verdictLabels);
  const tier =
    order.indexOf(a.evaluation.verdict) - order.indexOf(b.evaluation.verdict);
  if (tier) return tier;
  const right = factors(b.evaluation);
  for (const [i, f] of factors(a.evaluation).entries()) {
    const diff = right[i].value - f.value;
    if (diff) return diff;
  }
  return a.id.localeCompare(b.id);
}
function salary(job: Opportunity): [string, number, number?] | undefined {
  if (job.corrections.compensation !== undefined) return;
  for (const ev of job.capture.evidence) {
    if (ev.path !== "baseSalary") continue;
    try {
      const obj = JSON.parse(ev.excerpt);
      const low = obj?.value?.minValue ?? obj?.value?.value;
      const unit = obj?.value?.unitText;
      if (
        typeof low === "number" &&
        low >= 0 &&
        /^[A-Z]{3}$/.test(obj.currency) &&
        typeof unit === "string" &&
        unit.trim()
      )
        return [
          obj.currency + " " + unit.toUpperCase(),
          low,
          typeof obj.value.maxValue === "number" && obj.value.maxValue >= low
            ? obj.value.maxValue
            : undefined,
        ];
    } catch {
      /* Incomparable pay */
    }
  }
}
export function payLabel(job: Opportunity) {
  const range = salary(job);
  if (!range)
    return job.corrections.compensation ?? job.capture.values.compensation;
  const [currency, unit] = range[0].split(" ");
  return (
    currency +
    " " +
    range[1].toLocaleString() +
    (range[2] !== undefined ? "–" + range[2].toLocaleString() : "") +
    " per " +
    unit.toLowerCase()
  );
}
export function compareSalary(a: Opportunity, b: Opportunity) {
  const x = salary(a),
    y = salary(b);
  if (x && y)
    return x[0].localeCompare(y[0]) || y[1] - x[1] || compareRank(a, b);
  return Number(!!y) - Number(!!x) || compareRank(a, b);
}
