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
