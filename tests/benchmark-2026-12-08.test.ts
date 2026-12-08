import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import { extract, manual } from "../src/extraction";
import { emptyProfile } from "../src/profile";

// Open findings from the frozen baseline. When a rule is fixed, change its
// expected-failure test to a normal test in the same commit as the fix.
it.fails("country-only locality leaves a city requirement unknown", () => {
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

it.fails(
  "a missed overall minimum still fails alongside a skill-specific requirement",
  () => {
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
    if (capture.kind !== "success")
      throw Error("Fixture could not be captured");
    expect(evaluate(p, { ...capture.listing, corrections: {} }).verdict).toBe(
      "incompatible",
    );
  },
);

it.fails(
  "a contract with possible full-time conversion needs employment review when the header says full-time",
  () => {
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
    if (capture.kind !== "success")
      throw Error("Fixture could not be captured");
    expect(
      evaluate(p, { ...capture.listing, corrections: {} }).preferences[0]
        .status,
    ).toBe("unknown");
  },
);

it.fails(
  "recognizes an explicitly paid monthly stipend without assuming its currency",
  () => {
    const p = emptyProfile();
    p.compensation = "must_be_paid";
    p.modes.compensation = "required";
    const r = evaluate(p, {
      ...manual("Stipend: 18,000/Month."),
      corrections: {},
    });
    expect(r.hardFilters[0].status).toBe("pass");
  },
);
