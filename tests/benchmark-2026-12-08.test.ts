import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import { extract, manual } from "../src/extraction";
import { emptyProfile } from "../src/profile";
import type { CandidateProfile } from "../src/core/model";

function check(text: string, profile: CandidateProfile) {
  const r = evaluate(profile, { ...manual(text), corrections: {} });
  return [...r.hardFilters, ...r.preferences][0];
}
it("keeps a separate education alternative open when the total floor is missed", () => {
  const p = emptyProfile();
  p.experienceYears = 5;
  p.modes.experience = "required";
  expect(check("7 years required\nor a bachelor's degree", p).status).toBe(
    "unknown",
  );
});
it("recognizes an explicit current full-time contract in prose", () => {
  const p = emptyProfile();
  p.employment = ["full-time"];
  p.modes.employment = "required";
  expect(check("This is a full-time contract position.", p).status).toBe(
    "pass",
  );
  expect(check("Employment type: Contract", p).status).toBe("unknown");
  expect(
    check(
      "Employment type: Full-time\nThis is an initial contract with potential conversion to a full-time contract.",
      p,
    ).reasonCode,
  ).toBe("EMPLOYMENT_CONVERSION_CONFLICT");
});
it("keeps conditional currency-denominated pay unconfirmed", () => {
  const p = emptyProfile();
  p.compensation = "amount_required";
  p.modes.compensation = "required";
  expect(check("Stipend: ₹18,000/month if targets are met", p).status).toBe(
    "unknown",
  );
});
it.each([
  ["India", "unknown"],
  ["United States", "unknown"],
  ["UK", "unknown"],
  ["Trinidad and Tobago", "unknown"],
  ["Hyderabad, India", "pass"],
  ["Bengaluru, India", "fail"],
  ["Hyderabad or India", "unknown"],
  ["Hyderabad or Bengaluru", "unknown"],
])("distinguishes city and country evidence: %s", (place, status) => {
  const p = emptyProfile();
  p.modes.location = "required";
  p.location = ["Hyderabad"];
  expect(check("Location: " + place, p).status).toBe(status);
});
it("preserves country-only address provenance", () => {
  const r = extract(
    [
      JSON.stringify({
        "@type": "JobPosting",
        jobLocation: { address: { addressCountry: { name: "IN" } } },
      }),
    ],
    "",
  );
  if (r.kind !== "success") throw Error("capture failed");
  const p = emptyProfile();
  p.location = ["Hyderabad"];
  p.modes.location = "required";
  expect(
    evaluate(p, { ...r.listing, corrections: {} }).hardFilters[0],
  ).toMatchObject({
    reasonCode: "LOCATION_COUNTRY_ONLY",
    evidence: [
      { path: "jobLocation[0].address.addressCountry.name", excerpt: "IN" },
    ],
  });
});
it.each([
  ["7 years required\n4 years of Go required", 7, "required", "unknown"],
  ["7 years required\n4 years of Go required", 5, "preferred", "fail"],
  [
    "7 years required\n4 years of Go or equivalent education",
    5,
    "required",
    "unknown",
  ],
  ["7 years required\n5 years required", 5, "required", "unknown"],
] as const)(
  "keeps experience scope and precedence: %s",
  (text, years, mode, status) => {
    const p = emptyProfile();
    p.experienceYears = years;
    p.modes.experience = mode;
    const result = check(text, p);
    expect(result).toMatchObject({ status, mode });
  },
);
it("accepts an explicitly full-time contract", () => {
  const p = emptyProfile();
  p.employment = ["full-time"];
  p.modes.employment = "required";
  expect(
    check(
      "Employment type: Full-time\nThis is a full-time contract position.",
      p,
    ).status,
  ).toBe("pass");
});
it.each([
  [
    "Stipend: 18,000/Month.",
    "amount_required",
    "unknown",
    "PAY_CURRENCY_UNSPECIFIED",
  ],
  [
    "Stipend: ₹18,000/Month.",
    "amount_required",
    "pass",
    "PAY_AMOUNT_DISCLOSED",
  ],
  ["Stipend: 0/month", "must_be_paid", "fail", "PAY_EXPLICITLY_UNPAID"],
  [
    "Stipend: 18,000/month if targets are met",
    "must_be_paid",
    "unknown",
    "PAY_INFORMATION_MISSING",
  ],
  [
    "Stipend: 18,000/month\nUnpaid internship",
    "must_be_paid",
    "unknown",
    "PAY_CONFLICTING",
  ],
] as const)(
  "evaluates stipend evidence: %s",
  (text, policy, status, reasonCode) => {
    const p = emptyProfile();
    p.compensation = policy;
    p.modes.compensation = "required";
    expect(check(text, p)).toMatchObject({ status, reasonCode });
  },
);

it("country-only locality leaves a city requirement unknown", () => {
  const p = emptyProfile();
  p.location = ["Hyderabad"];
  p.modes.location = "required";
  const capture = extract(
    [
      JSON.stringify({
        "@type": "JobPosting",
        jobLocation: { address: { addressLocality: "India" } },
      }),
    ],
    "",
  );
  if (capture.kind !== "success") throw Error("Fixture could not be captured");
  expect(
    evaluate(p, { ...capture.listing, corrections: {} }).hardFilters[0].status,
  ).toBe("unknown");
});

it("a missed overall minimum still fails alongside a skill-specific requirement", () => {
  const p = emptyProfile();
  p.experienceYears = 5;
  p.modes.experience = "required";
  const capture = extract(
    [
      JSON.stringify({
        "@type": "JobPosting",
        experienceRequirements: {
          "@type": "OccupationalExperienceRequirements",
          monthsOfExperience: 84,
        },
        description: "4 years of experience in Go required.",
      }),
    ],
    "",
  );
  if (capture.kind !== "success") throw Error("Fixture could not be captured");
  expect(evaluate(p, { ...capture.listing, corrections: {} }).verdict).toBe(
    "incompatible",
  );
});

it("a contract with possible full-time conversion needs employment review when the header says full-time", () => {
  const p = emptyProfile();
  p.employment = ["full-time"];
  p.modes.employment = "preferred";
  const capture = extract(
    [
      JSON.stringify({
        "@type": "JobPosting",
        employmentType: "FULL_TIME",
        description:
          "This is an initial paid contract position. Conversion to full-time employment is possible.",
      }),
    ],
    "",
  );
  if (capture.kind !== "success") throw Error("Fixture could not be captured");
  expect(
    evaluate(p, { ...capture.listing, corrections: {} }).preferences[0].status,
  ).toBe("unknown");
});

it("recognizes an explicitly paid monthly stipend without assuming its currency", () => {
  const p = emptyProfile();
  p.compensation = "must_be_paid";
  p.modes.compensation = "required";
  const r = evaluate(p, {
    ...manual("Stipend: 18,000/Month."),
    corrections: {},
  });
  expect(r.hardFilters[0].status).toBe("pass");
});
