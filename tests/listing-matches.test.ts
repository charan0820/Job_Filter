import { it, expect } from "vitest";
import { isInternship, possibleDuplicates } from "../src/listing-matches";
import { merge } from "../src/opportunity-store";
import { manual } from "../src/extraction";

function job(id: string, site: string) {
  return merge(
    undefined,
    {
      id,
      url: site ? "https://" + site + "/jobs/" + id : "",
      detail: false,
      capture: manual(
        "Title: Engineer - Intern\nCompany: Acme Pvt Ltd\nLocation: Bangalore, India",
      ),
    },
    1,
  );
}
it("compares normalized employer, location and title while preserving user edits and status", () => {
  const a = job("1", "jobs.lever.co"),
    b = job("2", "www.linkedin.com");
  b.corrections = {
    employer: "ACME",
    location: "Bengaluru",
    title: "Engineer Intern",
  };
  b.status = "Applied";
  expect(possibleDuplicates([a, b]).get(a.id)).toEqual([b]);
  for (const change of [
    { title: "Senior Engineer Intern" },
    { employer: "Acme Labs" },
    { location: "Pune" },
    { location: "" },
  ]) {
    expect(
      possibleDuplicates([
        a,
        { ...b, corrections: { ...b.corrections, ...change } },
      ]).size,
    ).toBe(0);
  }
});
it("avoids grouping same-site and unattributed entries", () => {
  expect(
    possibleDuplicates([
      job("1", "www.linkedin.com"),
      job("2", "in.linkedin.com"),
      job("3", ""),
    ]).size,
  ).toBe(0);
});
it("only matches explicit internship titles or employment fields", () => {
  expect(isInternship({ title: "Software Engineer(Intern)- Backend" })).toBe(
    true,
  );
  expect(isInternship({ employment: "Internship" })).toBe(true);
  expect(
    isInternship({
      title: "Internal Auditor",
      description: "Past internships welcome",
    }),
  ).toBe(false);
});
