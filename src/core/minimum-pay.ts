import type { CandidateProfile, Evidence, Status } from "./model";
import { plainRecord } from "./model";
type Pay = NonNullable<CandidateProfile["minimumPay"]>;
type Claim = { text: string; e: Evidence };
type Range = { low: number; high: number; currency: string; period: string };

function structured(text: string): Range | undefined {
  let salary: unknown;
  try {
    salary = JSON.parse(text);
  } catch {
    return;
  }
  if (
    !plainRecord(salary) ||
    !plainRecord(salary.value) ||
    typeof salary.currency !== "string"
  )
    return;
  const value = salary.value;
  if (typeof value.unitText !== "string") return;
  const low = value.minValue ?? value.value;
  const high = value.maxValue ?? value.value ?? Infinity;
  if (
    typeof low !== "number" ||
    typeof high !== "number" ||
    low < 0 ||
    high < low ||
    !Number.isFinite(low)
  )
    return;
  return {
    low,
    high,
    currency: salary.currency.toUpperCase(),
    period: value.unitText.toLowerCase(),
  };
}
export function parseRange(claim: Claim): Range | undefined {
  if (claim.e.path === "baseSalary") return structured(claim.text);
  const text = claim.text
    .replace(
      /^(?:salary|stipend|base pay|compensation|pay)\s*(?:is|of|:|=|-)?\s*/i,
      "",
    )
    .replace(/\.$/, "")
    .trim();
  const match =
    /^(₹|INR|USD|GBP|EUR|£|€)?\s*([\d,]+(?:\.\d{1,2})?)(?:\s*(?:-|–|—|to)\s*(₹|INR|USD|GBP|EUR|£|€)?\s*([\d,]+(?:\.\d{1,2})?))?\s*(LPA|(?:\/\s*|per\s+)(?:month|year|annum|hour|week))$/i.exec(
      text,
    );
  if (!match) return;
  const unit = match[5].toLowerCase();
  const currency = (s: string) =>
    s === "₹" ? "INR" : s === "£" ? "GBP" : s === "€" ? "EUR" : s.toUpperCase();
  const code = currency(match[1] ?? (unit === "lpa" ? "INR" : ""));
  if (
    !code ||
    (match[3] && currency(match[3]) !== code) ||
    (unit === "lpa" && code !== "INR")
  )
    return;
  const amount = (v: string) =>
    /^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.\d{1,2})?$/.test(
      v,
    )
      ? Number(v.replaceAll(",", "")) * (unit === "lpa" ? 100000 : 1)
      : NaN;
  const low = amount(match[2]),
    high = amount(match[4] ?? match[2]);
  if (!Number.isFinite(low) || !Number.isFinite(high) || high < low) return;
  return {
    low,
    high,
    currency: code,
    period: unit.match(/(month|hour|week)$/)?.[1] ?? "year",
  };
}
export function minimumPay(
  pay: Pay,
  lines: Claim[],
): [Status, string, string, Claim[]] {
  const evidence = lines.filter(
    (c) =>
      c.e.field === "compensation" ||
      (c.e.field === "description" &&
        /^(?:salary|stipend|base pay|compensation|pay)\b/i.test(c.text)),
  );
  const target = pay.amount * (pay.period === "month" ? 12 : 1);
  const threshold = pay.currency + " " + pay.amount + " per " + pay.period;
  const ranges = evidence.map(parseRange);
  const results = ranges.map((range) => {
    if (
      !range ||
      range.currency !== pay.currency ||
      !["month", "year"].includes(range.period)
    )
      return "unknown";
    const multiplier = range.period === "month" ? 12 : 1;
    if (range.low * multiplier >= target) return "pass";
    return range.high * multiplier < target ? "fail" : "unknown";
  });
  if (results.length && results.every((s) => s === "pass"))
    return [
      "pass",
      "PAY_MINIMUM_MET",
      "The disclosed lower bound meets your minimum of " + threshold + ".",
      evidence,
    ];
  if (results.length && results.every((s) => s === "fail"))
    return [
      "fail",
      "PAY_BELOW_MINIMUM",
      "The disclosed pay falls below your minimum of " + threshold + ".",
      evidence,
    ];
  return [
    "unknown",
    "PAY_MINIMUM_UNCLEAR",
    "Confirm whether guaranteed pay reaches " + threshold + ".",
    evidence,
  ];
}
