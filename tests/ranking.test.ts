import { compareJobs } from "../src/comparison";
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
function compare(a: string, b: string) {
  const list = [job(a, "z"), job(b, "a")];
  return compareJobs(["z", "a"], rankJobs(list, "balanced", "INR"));
}
it.each([
  ["Employer", "Company: Alpha", "Company: Bravo"],
  ["Location", "Location: Pune", "Location: Delhi"],
  [
    "Employment type",
    "Employment type: Full-time",
    "Employment type: Internship",
  ],
  ["Work arrangement", "Work mode: Remote", "Work mode: Hybrid"],
  ["Eligibility", "No preference", "No requirement"],
  ["Application deadline", "Apply by: 2030-01-01", "No deadline"],
  ["Job safety", "Registration fee required", "No fees"],
  [
    "Skills absent from profile",
    "Required skills: SQL",
    "Required skills: Python",
  ],
  ["Availability", "Applications closed", "Still hiring"],
  ["Disclosed pay", "Salary: 6 LPA", "Salary: ₹50,000/month"],
  ["Pay comparison", "Salary: 6 LPA", "Salary: ₹50,000/month"],
])("compares %s", (key, a, b) => {
  const rows = compare(a, b);
  expect(rows.find((row) => row.label === key)?.different).toBe(
    !["Eligibility", "Pay comparison"].includes(key),
  );
  expect(rows.map((r) => r.different)).toEqual(
    rows
      .map((r) => r.different)
      .sort()
      .reverse(),
  );
});
it.each([2, 3, 4])("preserves selection order for %i jobs", (n) => {
  const ids = ["d", "c", "b", "a"].slice(0, n);
  const list = ids.map((id) => job("Company: " + id, id));
  const cells = compareJobs(ids, rankJobs(list, "pay", "INR")).find(
    (row) => row.label === "Employer",
  )!.cells;
  expect(cells.map((c) => c.text)).toEqual(ids);
});
it("aligns active checks, verification questions and evidence", () => {
  const profile = emptyProfile();
  profile.modes.agreement = "required";
  profile.agreement = 0;
  const list = [
    job("Service bond: 12 months", "a", profile),
    job("Undisclosed", "b", profile),
  ];
  const cells = compareJobs(["a", "b"], rankJobs(list, "balanced", "INR")).find(
    (r) => r.label === "Service agreements check",
  )!.cells;
  expect(cells[0].text).toContain("Fail");
  expect(cells[0].evidence?.[0].excerpt).toBe("Service bond: 12 months");
  expect(cells[1].notes?.join(" ")).toContain("mandatory service bond");
});
it.each([
  ["Internship duration", "Duration: 3 months"],
  ["Service agreements", "Two-year service bond"],
  ["Start date", "Start date: 2035-01-01"],
  ["Relocation", "Must relocate to Pune"],
  ["Notice period", "Notice period: 30 days"],
  ["Shifts", "Morning shifts only"],
  ["Experience requirement", "2 years of professional experience required"],
])("shows %s terms without an active profile check", (label, text) => {
  const row = compare(text, "No information").find(
    (row) => row.label === label,
  );
  expect(row?.cells[0].text).toBe(text);
  expect(row?.cells[0].evidence?.[0].excerpt).toBe(text);
  expect(row?.different).toBe(true);
});
it("treats a structured annual range and equivalent monthly text as equal", () => {
  const j = job("Salary: ₹50,000/month");
  j.capture.evidence.push({
    source: "json_ld",
    path: "baseSalary",
    field: "compensation",
    excerpt: JSON.stringify({
      currency: "INR",
      value: { unitText: "YEAR", value: 600000 },
    }),
  });
  expect(compensation(j).range?.low).toBe(600000);
});
it("keeps a range crossing a minimum uncertain regardless of ranking", () => {
  const profile = emptyProfile();
  profile.compensation = "minimum";
  profile.minimumPay = { currency: "INR", amount: 700000, period: "year" };
  profile.modes.compensation = "required";
  const j = job("Salary: 6–8 LPA", "a", profile);
  expect(rankJobs([j], "pay", "INR").get("a")?.job.evaluation?.verdict).toBe(
    "needs_verification",
  );
});
