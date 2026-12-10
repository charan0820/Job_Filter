import { it, expect } from "vitest";
import {
  isInternship,
  possibleDuplicates,
  possibleReposts,
} from "../src/listing-matches";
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
it("compares harmless title variations but preserves seniority", () => {
  const a = job("1", "a.org"),
    b = job("2", "b.org");
  a.corrections.title = "Sr. Back-End Engineer (Intern)";
  b.corrections.title = "Senior Backend Engineer – Internship";
  expect(possibleDuplicates([a, b]).size).toBe(2);
  b.corrections.title = "Junior Backend Engineer – Internship";
  expect(possibleDuplicates([a, b]).size).toBe(0);
});
it("requires distinct URLs and substantial matching text for a same-site repost", () => {
  const a = job("1", "in.indeed.com"),
    b = job("2", "in.indeed.com");
  const desc =
    "Maintain our data ingestion service, write integration tests and implement dashboards for the engineering team using Python and SQL.";
  a.corrections.description = "Posted: 1 May\n" + desc;
  b.corrections.description = "Posted: 2 May\n" + desc;
  b.corrections.title = "Engineer Internship";
  a.status = "Applied";
  expect(possibleReposts([a, b]).get(b.id)).toEqual([a]);
  expect(
    possibleReposts([a, { ...b, url: a.url + "?utm_source=feed" }]).size,
  ).toBe(0);
  expect(
    possibleReposts([a, { ...b, url: "https://unstop.com/jobs/test-123" }])
      .size,
  ).toBe(0);
  b.corrections.description = desc + " Additional qualifications apply.";
  expect(possibleReposts([a, b]).size).toBe(0);
});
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
