import { claims } from "./core/evaluate";
import { parseRange } from "./core/minimum-pay";
import type { EvaluationResult, Filter } from "./core/model";
import type { Opportunity } from "./opportunity-store";

export const verdictLabels = {
  meets_requirements: "Meets requirements",
  needs_verification: "Needs verification",
  no_requirements_configured: "No mandatory requirements",
  incompatible: "Incompatible",
};
export const rankingVersion = 4;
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

export function compensation(job: Opportunity) {
  const { capture, corrections } = job;
  const original = corrections.compensation ?? capture.values.compensation;
  const lines = claims({ ...capture, corrections });
  const candidates = lines.filter(({ e, text }) =>
    corrections.compensation !== undefined
      ? e.field === "compensation" && e.source === "user_correction"
      : e.field === "compensation" ||
        (e.field === "description" &&
          /^(?:salary|pay|compensation|base pay|stipend)\b/i.test(text)),
  );
  const evidence = candidates.map((c) => c.e);
  const unknown = {
    label: original ?? candidates[0]?.text,
    evidence,
    range: undefined,
  };
  if (
    !candidates.length ||
    (corrections.compensation === undefined &&
      lines.some(
        ({ text, e }) =>
          (e.field === "description" || e.field === "compensation") &&
          /\b(?:commission[- ]only|no (?:base|fixed|guaranteed) (?:salary|pay|stipend)|unpaid (?:role|internship|position)|(?:salary|pay|stipend) (?:is )?(?:not guaranteed|conditional|subject to|performance[- ]based))\b/i.test(
            text,
          ),
      ))
  )
    return unknown;
  let range:
    { currency: string; period: string; low: number; high: number } | undefined;
  let label = original;
  for (const c of candidates) {
    const value = parseRange(c);
    if (
      !value ||
      !/^[A-Z]{3}$/.test(value.currency) ||
      !["month", "year", "hour", "week"].includes(value.period)
    )
      return unknown;
    const multiplier = value.period === "month" ? 12 : 1;
    const low = Math.round(value.low * multiplier * 100) / 100,
      high = Math.round(value.high * multiplier * 100) / 100;
    const period = value.period === "month" ? "year" : value.period;
    if (
      !Number.isFinite(low) ||
      (range &&
        (range.low !== low ||
          range.high !== high ||
          range.currency !== value.currency ||
          range.period !== period))
    )
      return unknown;
    range = { currency: value.currency, period, low, high };
    if (c.e.path === "baseSalary") {
      label =
        value.currency +
        " " +
        value.low.toLocaleString() +
        (value.high === Infinity
          ? "+"
          : value.high === value.low
            ? ""
            : "–" + value.high.toLocaleString()) +
        " per " +
        value.period;
    }
  }
  return { label: label ?? candidates[0].text, evidence, range };
}
export type PayInfo = ReturnType<typeof compensation>;
export function payLabel(job: Opportunity) {
  return compensation(job).label;
}
export function comparePay(x: PayInfo, y: PayInfo) {
  const a = x.range,
    b = y.range;
  if (!a || !b) return Number(!!b) - Number(!!a);
  return (
    a.currency.localeCompare(b.currency) ||
    a.period.localeCompare(b.period) ||
    b.low - a.low
  );
}
export function compareSalary(a: Opportunity, b: Opportunity) {
  return comparePay(compensation(a), compensation(b)) || compareRank(a, b);
}
