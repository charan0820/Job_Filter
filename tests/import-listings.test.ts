import { expect, it } from "vitest";
import { boardUrl, remoteFeed, splitListings } from "../src/import-listings";
it("keeps direct Indeed job keys and Unstop posting paths, rejecting ambiguous links", () => {
  const key = "abcde12345678901";
  for (const route of ["rc/clk", "viewjob", "m/viewjob", "pagead/clk"])
    expect(
      boardUrl("https://in.indeed.com/" + route + "?from=search&jk=" + key),
    ).toBe("https://in.indeed.com/viewjob?jk=" + key);
  expect(
    boardUrl(
      "https://www.unstop.com/internships/data-intern-12345/amp?ref=test",
    ),
  ).toBe("https://unstop.com/internships/data-intern-12345");
  expect(boardUrl("https://unstop.com/jobs/engineer-9876?ref=test")).toBe(
    "https://unstop.com/jobs/engineer-9876",
  );
  for (const url of [
    "https://in.indeed.com/viewjob?jk=" + key + "&jk=" + key,
    "https://in.indeed.com/jobs?vjk=" + key,
    "https://indeed.com.example.org/viewjob?jk=" + key,
    "https://unstop.com/jobs/search",
    "https://unstop.com/competitions/contest-123",
    "https://unstop.com/jobs/a-123/more",
  ])
    expect(boardUrl(url)).toBeUndefined();
});

it("keeps posting identifiers and drops tracking parameters", () => {
  expect(boardUrl("https://in.linkedin.com/jobs/view/test-123/?trk=x")).toBe(
    "https://www.linkedin.com/jobs/view/123/",
  );
  expect(boardUrl("https://www.naukri.com/job-listings-dev-123?ref=x")).toBe(
    "https://www.naukri.com/job-listings-dev-123",
  );
  expect(boardUrl("https://internshala.com/job/detail/dev-45#x")).toBe(
    "https://internshala.com/job/detail/dev-45",
  );
  for (const raw of [
    "https://linkedin.com.example.com/jobs/view/123",
    "https://user@linkedin.com/jobs/view/123",
    "https://www.linkedin.com/jobs/search/",
    "javascript:alert(1)",
  ])
    expect(boardUrl(raw)).toBeUndefined();
});
it("keeps each job's evidence separate", () => {
  const jobs = splitListings(
    "Title: Analyst\r\nURL: https://example.org/1\r\n---\r\nTitle: Intern\r\nStipend: ₹18,000/month",
  );
  expect(jobs.map((j) => j.url)).toEqual(["https://example.org/1", ""]);
  expect(jobs[0].capture.values.description).toBe("Title: Analyst");
  expect(jobs[1].capture.values.title).toBe("Intern");
});
it("rejects ambiguous, unsafe and oversized batches", () => {
  for (const text of [
    "Title: Dev\nhttps://a.org\nhttps://b.org",
    "Title: Dev\nURL: javascript:alert(1)",
    "Title: Dev\nhttps://user:pass@example.org",
    "x".repeat(64001),
    Array(51).fill("Title: Job").join("\n---\n"),
  ])
    expect(() => splitListings(text)).toThrow();
});
it("ignores feed metadata and off-site links and preserves a single attributed job", () => {
  const job = {
    position: "Engineer",
    company: "Acme",
    description: "<p>Node</p>\n --- \n<p>SQL</p>",
    url: "https://remoteOK.com/remote-jobs/remote-engineer-123",
  };
  const jobs = remoteFeed([
    { legal: "terms" },
    job,
    { ...job, url: "https://example.org/remote-jobs/123" },
  ]);
  expect(jobs).toHaveLength(1);
  const listings = splitListings(jobs[0]);
  expect(listings).toHaveLength(1);
  expect(listings[0].capture.values).toMatchObject({
    employer: "Acme",
    title: "Engineer",
    workMode: "remote",
  });
  expect(listings[0].url).toBe(job.url.toLowerCase());
});
