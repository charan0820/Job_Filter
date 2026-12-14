import { rankJobs, presetName } from "../src/rank-presets";
import { expect, it } from "vitest";
import { manual } from "../src/extraction";
import { emptyProfile } from "../src/profile";
import { evaluate } from "../src/core/evaluate";
import { merge } from "../src/opportunity-store";
import { compensation, compareSalary, comparePay } from "../src/ranking";

function job(text: string, id = "a", profile = emptyProfile()) {
  const capture = manual(text);
  const j = merge(undefined, { id, capture, url: "", detail: true }, 1);
  j.evaluation = evaluate(profile, { ...capture, corrections: {} });
  return j;
}
function pay(text: string) {
  return compensation(job("Salary: " + text));
}
it.each([
  ["₹50,000/month", 600000],
  ["6–8 LPA", 600000],
  ["₹6 LPA", 600000],
  ["INR 6,00,000 per annum", 600000],
  ["₹50000 / month", 600000],
  ["INR 10000 to INR 12000/month", 120000],
  ["6.5 LPA", 650000],
  ["EUR 3000/month", 36000],
  ["USD 42,000/year", 42000],
  ["£20/hour", 20],
  ["€200/week", 200],
  ["GBP 12 per hour", 12],
  ["₹0/month", 0],
] as const)("normalizes %s", (text, amount) =>
  expect(pay(text).range?.low).toBe(amount),
);
it.each([
  "10000/month",
  "up to ₹20,000/month",
  "₹5,00/month",
  "₹40,000",
  "$30/hour",
  "USD 3 LPA",
  "INR 30 to USD 40/month",
  "8–5 LPA",
  "Commission only",
  "₹5000/month subject to targets",
  "Competitive",
  "₹50k/month",
  "₹3 LPA\nSalary: 4 LPA",
])("leaves %s incomparable", (text) => expect(pay(text).range).toBeUndefined());
it("keeps the original disclosure and compares lower bounds", () => {
  const a = pay("₹50,000/month"),
    b = pay("6–8 LPA");
  expect(comparePay(a, b)).toBe(0);
  expect(b.label).toContain("6–8 LPA");
  expect(comparePay(pay("7 LPA"), b)).toBeLessThan(0);
});
it("compares parsed corrections before publisher text without changing the listing", () => {
  const a = job("Salary: 3 LPA");
  a.corrections.compensation = "₹70,000/month";
  expect(compareSalary(a, job("Salary: 7 LPA"))).toBeLessThan(0);
  expect(a.capture.values.description).toBe("Salary: 3 LPA");
  a.corrections.compensation = "";
  expect(compensation(a).range).toBeUndefined();
});
it("groups currencies separately and unknown pay last", () => {
  expect(comparePay(pay("EUR 10/year"), pay("USD 100000/year"))).toBeLessThan(
    0,
  );
  expect(comparePay(pay("undisclosed"), pay("GBP 1/month"))).toBeGreaterThan(0);
});
const modes = ["balanced", "location", "skills", "pay"] as const;
it.each(modes)("keeps mandatory verdicts first with %s", (preset) => {
  const p = emptyProfile();
  p.modes.target = "required";
  p.target = ["Analyst"];
  p.skills = ["Python", "SQL"];
  const list = [
    job(
      "Title: Sales Manager\nSalary: 100 LPA\nRequired skills: Python, SQL",
      "a",
      p,
    ),
    job("Title: Analyst", "b", p),
    job("Undisclosed", "c", p),
  ];
  const result = rankJobs(list, preset, "INR");
  expect([...result.keys()]).toEqual(["b", "c", "a"]);
  expect(result.get("a")?.reason).toContain("eligibility tier");
});
it.each(modes)("resolves exact ties by stable ID with %s", (preset) => {
  const result = rankJobs([job("A", "b"), job("A", "a")], preset, "INR");
  expect([...result.keys()]).toEqual(["a", "b"]);
  expect(result.get("b")?.reason).toContain("Tied");
});
it.each(modes)("does not move urgent jobs out of order with %s", (preset) => {
  const result = rankJobs(
    [job("Registration fee required", "a"), job("A", "b")],
    preset,
    "INR",
  );
  expect([...result.keys()]).toEqual(["a", "b"]);
});
it.each(["wrong", "constructor", null, 1])(
  "recovers from invalid preset %s",
  (value) => expect(presetName(value)).toBe("balanced"),
);
it("uses required skills before total overlap", () => {
  const p = emptyProfile();
  p.skills = ["Python", "SQL", "Docker"];
  const list = [
    job("Required skills: Python", "b", p),
    job("Preferred skills: SQL, Docker", "a", p),
  ];
  expect([...rankJobs(list, "balanced", "INR").keys()]).toEqual(["a", "b"]);
  expect([...rankJobs(list, "skills", "INR").keys()]).toEqual(["b", "a"]);
});
it("moves confirmed location ahead of a target match", () => {
  const p = emptyProfile();
  p.location = ["Pune"];
  p.target = ["Analyst"];
  p.modes.location = p.modes.target = "preferred";
  const list = [job("Title: Analyst", "a", p), job("Location: Pune", "b", p)];
  expect([...rankJobs(list, "balanced", "INR").keys()]).toEqual(["a", "b"]);
  expect([...rankJobs(list, "location", "INR").keys()]).toEqual(["b", "a"]);
});
it.each(["INR", "USD", "EUR", "GBP"])(
  "prioritizes %s and falls back to Balanced",
  (currency) => {
    const other = currency === "INR" ? "USD" : "INR";
    const list = [
      job("Salary: " + other + " 100000/year", "c"),
      job("Salary: " + currency + " 100/month", "b"),
      job("Salary: " + currency + " 1100/year", "d"),
      job("Unknown", "a"),
    ];
    const result = rankJobs(list, "pay", currency);
    expect([...result.keys()]).toEqual(["b", "d", "a", "c"]);
    expect(result.get("d")?.reason).toContain("annual lower bound");
  },
);
it("preserves lower-bound ties in the pay preset", () => {
  const list = [job("Salary: ₹50,000/month", "a"), job("Salary: 6-8 LPA", "b")];
  expect(rankJobs(list, "pay", "INR").get("b")?.reason).toContain("Tied");
});
