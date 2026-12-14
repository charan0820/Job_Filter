import { expect, it } from "vitest";
import { manual } from "../src/extraction";
import { screenSafety } from "../src/core/safety";
import { boardLinks } from "../src/core/safety-links";
import { evaluate } from "../src/core/evaluate";
import { emptyProfile } from "../src/profile";
import { factors } from "../src/ranking";
it("preserves matching and ranking with an urgent finding", () => {
  const p = emptyProfile();
  p.target = ["Analyst"];
  p.modes.target = "required";
  const check = (text: string) =>
    evaluate(p, { ...manual("Title: Analyst\n" + text), corrections: {} });
  const a = check("No fees"),
    b = check("Pay ₹500 to apply");
  expect(b.safety[0].severity).toBe("urgent");
  expect(b.verdict).toBe("meets_requirements");
  expect(factors(a)).toEqual(factors(b));
});
it.each([
  "PAN India travel required",
  "Application fee: none",
  "Registration fee: ₹0",
])("avoids false warning · %s", (text) => expect(scan(text)).toEqual([]));
it("checks messaging links only with another signal", () => {
  const links = [{ origin: "https://wa.me" }];
  const check = (text: string) =>
    screenSafety({ ...manual(text), corrections: {}, links });
  expect(check("Contact us")).toEqual([]);
  expect(check("Registration fee required").map((f) => f.category)).toEqual([
    "fee",
    "link",
  ]);
});
it("redacts credentials in payment evidence too", () =>
  expect(
    JSON.stringify(
      scan(
        "Registration fee required, send OTP 1234 via bit.ly/xyz?token=secret",
      ),
    ),
  ).not.toMatch(/1234|secret/));
it.each([
  "https://bit.ly/abc",
  "tinyurl.com/test",
  "http://example.org/apply",
  "https://192.0.2.4/job",
  "https://t.co/a",
  "https://lnkd.in/test",
])("flags URLs · %s", (url) =>
  expect(scan("Apply at " + url)[0].severity).toBe("caution"),
);
it.each([
  "https://jobs.lever.co/example",
  "https://boards.greenhouse.io/abc",
  "https://example.com/apply",
  "Apply via WhatsApp",
])("avoids domain-only suspicion · %s", (text) =>
  expect(scan(text)).toEqual([]),
);
it.each([
  "https://user:private@example.org/path",
  "https://linkedin.com.other.example/apply",
])("urgent links · %s", (url) => {
  const result = screenSafety({
    ...manual("Apply here"),
    corrections: {},
    apply: url + "?token=private",
  });
  expect(result[0].severity).toBe("urgent");
  expect(JSON.stringify(result)).not.toContain("private");
});
it("checks visible label and discards paths and tokens", () => {
  const links = boardLinks(
    Array(40).fill({
      origin: "https://other.example/secret?key=private",
      displayed: "company.example",
    }),
  );
  expect(links).toHaveLength(30);
  expect(links[0].origin).toBe("https://other.example");
  expect(
    screenSafety({ ...manual("Apply"), corrections: {}, links })[0].severity,
  ).toBe("urgent");
});

const scan = (text: string) =>
  screenSafety({ ...manual(text), corrections: {} });
it.each([
  "Share your OTP to confirm selection",
  "Send your password",
  "Submit CVV",
  "Enter UPI PIN",
  "Provide bank credentials",
  "Forward the one-time code",
  "Share your ATM PIN",
])("flags credentials · %s", (text) =>
  expect(scan(text)[0]).toMatchObject({
    category: "sensitive",
    severity: "urgent",
  }),
);
it.each([
  "Submit Aadhaar before the first interview",
  "Upload PAN card to apply",
  "Send passport via WhatsApp",
  "Provide bank details",
  "IFSC required",
])("checks identity · %s", (text) =>
  expect(scan(text)[0].severity).toBe("caution"),
);
it.each([
  "PAN required during onboarding",
  "Submit bank details for payroll",
  "Never share your OTP",
  "Aadhaar not required",
  "We will not ask you to share your password",
  "Salary ₹80 lakh per year",
  "Fixed salary plus commission",
  "Commission only",
  "Salary not guaranteed",
  "Password management experience required for security engineering",
])("ignores · %s", (text) => expect(scan(text)).toEqual([]));
it.each([
  "₹50,000 guaranteed salary, commission only",
  "Guaranteed income of ₹10,000 per day",
  "Salary ₹30,000 entirely performance-based",
  "Fixed pay of ₹40,000\nNo base salary",
])("checks compensation · %s", (text) =>
  expect(scan(text)[0].category).toBe("pay"),
);
it("keeps sensitive values out of excerpts", () =>
  expect(
    JSON.stringify(scan("Share OTP 123456 to confirm your PAN ABCDE1234Z")),
  ).not.toMatch(/123456|ABCDE1234Z/));
it("keeps publisher evidence alongside corrections", () => {
  const findings = screenSafety({
    ...manual("Registration fee required"),
    corrections: { description: "Send OTP" },
  });
  expect(findings.map((f) => f.evidence[0].source)).toEqual([
    "manual_text",
    "user_correction",
  ]);
});
it.each([
  "Pay ₹500 to schedule an interview",
  "Registration fee: INR 500",
  "Application charges apply",
  "Pay Rs. 200 to register",
  "Interview fee required",
  "Placement fee of one month",
  "Joining charges apply",
  "Mandatory paid training",
  "Transfer ₹500 via UPI to book a slot",
])("flags fees · %s", (text) =>
  expect(scan(text)[0]).toMatchObject({ category: "fee", severity: "urgent" }),
);
it.each([
  "Refundable security deposit required",
  "Equipment deposit: ₹300",
  "Deposit of INR 4000",
  "Laptop deposit applies",
  "Caution money required",
])("flags deposits · %s", (text) =>
  expect(scan(text)[0].category).toBe("deposit"),
);
it.each([
  "Early-exit penalty of ₹1 lakh",
  "Repay training costs upon resignation",
  "Pay INR 5000 on leaving",
  "Bond breach penalty",
])("flags repayments · %s", (text) =>
  expect(scan(text)[0]).toMatchObject({
    category: "repayment",
    severity: "caution",
  }),
);
it.each([
  "No registration fee",
  "We never charge recruitment fees",
  "The employer reimburses training expenses",
  "Salary via direct deposit",
  "Two-year service agreement",
  "Application fees are waived",
  "No security deposit required",
  "Training paid by the employer",
  "We cover application fees",
])("ignores · %s", (text) => expect(scan(text)).toEqual([]));
it("groups duplicate evidence and separates contradictory clauses", () => {
  const findings = scan(
    "No registration fee, but security deposit required.\nSecurity deposit required.\nSecurity deposit required.",
  );
  expect(findings).toHaveLength(1);
  expect(findings[0].evidence.length).toBeLessThanOrEqual(2);
});
