import { expect, it } from "vitest";
import { emptyProfile } from "../src/profile";
import { evaluate } from "../src/core/evaluate";
import { extract, manual } from "../src/extraction";
it("accepts a literal custom role whose name is also an object property", () => {
  const p = emptyProfile();
  p.target = ["constructor"];
  p.modes.target = "required";
  const r = evaluate(p, { ...manual("Title: Constructor"), corrections: {} });
  expect(r.hardFilters[0].reasonCode).toBe("ROLE_TARGET_MATCH");
});
it("requires verification for contradictory explicit role titles", () => {
  const p = emptyProfile();
  p.target = ["backend"];
  p.modes.target = "required";
  const r = evaluate(p, {
    ...manual("Title: Backend Engineer\nRole: Sales Executive"),
    corrections: {},
  });
  expect(r.verdict).toBe("needs_verification");
  expect(r.hardFilters[0].reasonCode).toBe("ROLE_CONFLICT");
});
it.each([
  ["Is this a paid internship?", "unknown"],
  ["Not a paid internship", "fail"],
  ["No salary disclosed", "unknown"],
  ["Stipend: ₹10,000, not guaranteed", "unknown"],
  ["Stipend provided: No", "fail"],
  ["Registration fee: ₹500", "unknown"],
])("current compensation claim: %s", (text, status) => {
  const p = emptyProfile();
  p.compensation = "must_be_paid";
  p.modes.compensation = "required";
  const result = evaluate(p, { ...manual(text), corrections: {} });
  expect(result.hardFilters[0].status).toBe(status);
});
it("possible zero-to-positive base salary remains unresolved", () => {
  const r = extract(
    [
      JSON.stringify({
        "@type": "JobPosting",
        baseSalary: { value: { minValue: 0, maxValue: 500 } },
      }),
    ],
    "",
  );
  if (r.kind !== "success") throw Error("missing fixture");
  const p = emptyProfile();
  p.compensation = "amount_required";
  p.modes.compensation = "required";
  expect(evaluate(p, { ...r.listing, corrections: {} }).verdict).toBe(
    "needs_verification",
  );
});
it("negated remote statement does not confirm remote work", () => {
  const p = emptyProfile();
  p.workMode = ["remote"];
  p.modes.workMode = "required";
  expect(
    evaluate(p, { ...manual("This is not a remote role."), corrections: {} })
      .verdict,
  ).toBe("needs_verification");
});
it("skill importance retains the listing language", () => {
  const r = evaluate(emptyProfile(), {
    ...manual(
      "Required skills: C#, C++, Node.js.\nPreferred skills: React Native.",
    ),
    corrections: {},
  });
  expect(r.technicalFit.unrecorded[0]).toMatchObject({
    name: "C#",
    importance: "required",
    evidence: { excerpt: "Required skills: C#, C++, Node.js." },
  });
  expect(r.technicalFit.unrecorded.at(-1)).toMatchObject({
    name: "React Native",
    importance: "preferred",
  });
});
it("keeps a division-level address distinct from a confirmed city", () => {
  const p = emptyProfile();
  p.location = ["Pune"];
  p.modes.location = "required";
  const r = evaluate(p, {
    ...manual("Location: Pune Division, Maharashtra, India"),
    corrections: {},
  });
  expect(r.hardFilters[0].reasonCode).toBe("LOCATION_REGION_ONLY");
});
it("disagreeing assignments outside the profile are still a conflict", () => {
  const p = emptyProfile();
  p.location = ["Delhi"];
  p.modes.location = "required";
  const r = evaluate(p, {
    ...manual("Location: Pune\nLocation: Hyderabad"),
    corrections: {},
  });
  expect(r.hardFilters[0].reasonCode).toBe("LOCATION_CONFLICT");
});
