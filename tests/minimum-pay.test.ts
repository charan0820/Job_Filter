import { it, expect } from "vitest";
import { emptyProfile, parseProfile } from "../src/profile";
import { manual, posting } from "../src/extraction";
import { evaluate } from "../src/core/evaluate";
const profile = emptyProfile();
profile.modes.compensation = "required";
profile.compensation = "minimum";
profile.minimumPay = { amount: 20000, currency: "INR", period: "month" };
it.each([
  ["Stipend: ₹20,000/month", "pass"],
  ["Salary: INR 2,40,000 per annum", "pass"],
  ["Salary: 2.4 LPA", "pass"],
  ["Salary: 1.8–2 LPA", "fail"],
  ["Stipend: ₹15000–₹25000/month", "unknown"],
  ["Paid internship", "unknown"],
  ["Salary: USD 90000/year", "unknown"],
  ["Salary: ₹20,00/month", "unknown"],
  ["Stipend: ₹18000/month", "fail"],
  ["Stipend: up to ₹35000/month", "unknown"],
  ["Salary: 10 LPA\nUnpaid role", "unknown"],
  ["Unpaid internship", "fail"],
  ["Salary: ₹25000/month\nSalary: ₹15000/month", "unknown"],
])("assesses %s", (text, status) => {
  const result = evaluate(profile, { ...manual(text), corrections: {} });
  expect(result.hardFilters[0].status).toBe(status);
});
it("respects preferred thresholds and structured salary evidence", () => {
  const capture = posting({
    baseSalary: {
      currency: "INR",
      value: { minValue: 15000, maxValue: 19000, unitText: "MONTH" },
    },
  });
  const p = parseProfile(profile);
  p.modes.compensation = "preferred";
  const result = evaluate(p, { ...capture, corrections: {} });
  expect(result.preferences[0].status).toBe("fail");
  expect(result.preferences[0].evidence[0].path).toBe("baseSalary");
  expect(result.hardFilters).toHaveLength(0);
  expect(() => parseProfile({ ...profile, minimumPay: undefined })).toThrow();
});
