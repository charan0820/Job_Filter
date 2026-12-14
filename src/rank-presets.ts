import { compensation, factors, verdictLabels, type PayInfo } from "./ranking";
import type { Opportunity } from "./opportunity-store";

export const presets = {
  balanced: "Balanced",
  skills: "Skills",
  pay: "Pay",
  location: "Location & work mode",
};
export type Preset = keyof typeof presets;
export function presetName(value: unknown): Preset {
  return typeof value === "string" && Object.hasOwn(presets, value)
    ? (value as Preset)
    : "balanced";
}
export function payBasis(pay: PayInfo) {
  const r = pay.range;
  return r
    ? r.currency +
        " " +
        r.low.toLocaleString("en-IN", { maximumFractionDigits: 2 }) +
        " per " +
        r.period +
        " (lower bound)"
    : "No comparable amount";
}
export function rankJobs(
  jobs: Opportunity[],
  preset: Preset,
  currency: string,
) {
  const entries = jobs.flatMap((job) => {
    const r = job.evaluation;
    if (!r) return [];
    const pay = compensation(job);
    const balanced = factors(r);
    const required = {
      label: "Required skills matched",
      value: r.technicalFit.matched.filter((s) => s.importance === "required")
        .length,
    };
    const preferredPay =
      pay.range?.currency === currency && pay.range.period === "year"
        ? pay.range.low
        : undefined;
    const priority =
      preset === "skills"
        ? [required, balanced[2]]
        : preset === "location"
          ? [balanced[3]]
          : preset === "pay"
            ? [
                {
                  label: currency + " annual lower bound",
                  value: preferredPay ?? -1,
                },
              ]
            : [];
    const ordered = [
      ...priority,
      ...balanced.filter((f) => !priority.includes(f)),
    ];
    return [
      {
        job,
        pay,
        ordered,
        required,
        tier: Object.keys(verdictLabels).indexOf(r.verdict),
        rank: 0,
        reason: "",
      },
    ];
  });
  entries.sort((a, b) => {
    if (a.tier !== b.tier) return a.tier - b.tier;
    for (const [i, f] of a.ordered.entries()) {
      const delta = b.ordered[i].value - f.value;
      if (delta) return delta;
    }
    return a.job.id.localeCompare(b.job.id);
  });
  entries.forEach((current, i) => {
    current.rank = i + 1;
    const prev = entries[i - 1];
    if (!prev) current.reason = "First in the current ranking.";
    else if (prev.tier !== current.tier)
      current.reason =
        "Rank " +
        i +
        " is in a higher eligibility tier · " +
        verdictLabels[prev.job.evaluation!.verdict] +
        ".";
    else {
      const k = current.ordered.findIndex(
        (f, j) => f.value !== prev.ordered[j].value,
      );
      const display = (v: number) =>
        v < 0
          ? "unavailable"
          : v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
      current.reason =
        k < 0
          ? "Tied with rank " +
            i +
            " on all factors. Listing ID sets the order."
          : "Rank " +
            i +
            " leads on " +
            current.ordered[k].label.toLowerCase() +
            " · " +
            display(prev.ordered[k].value) +
            " versus " +
            display(current.ordered[k].value) +
            ".";
    }
  });
  return new Map(entries.map((entry) => [entry.job.id, entry]));
}
export type RankedJobs = ReturnType<typeof rankJobs>;
