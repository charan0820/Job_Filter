import { expect, it } from "vitest";
import { remotePage, remoteObservations } from "../src/remote-source";
import { remoteFeed, splitListings } from "../src/import-listings";
it("only recognizes HTTPS feeds with explicit tag filters", () => {
  const root = "https://remoteok.com/api";
  for (const suffix of ["", "?tag=python", "?tags=dev,full-stack"])
    expect(remotePage(root + suffix)).toBe(true);
  for (const url of [
    root + "/private",
    root + "?token=private",
    root + "?tag=x&email=a",
    root + "#id",
    "https://remoteok.com.example.com/api",
    "https://user@remoteok.com/api",
    "http://remoteok.com/api",
  ])
    expect(remotePage(url)).toBe(false);
});
it("deduplicates public postings by ID and skips malformed records", () => {
  const job = {
    url: "https://remoteok.com/remote-jobs/dev-123",
    position: "Engineer",
    company: "Team",
  };
  const jobs = remoteObservations([
    "bad",
    "Title: Unrelated\nhttps://example.org/123",
    { ...job, id: 456 },
    { ...job, url: "https://example.org/remote-jobs/dev-789" },
    job,
    {
      ...job,
      position: "Sr. Engineer",
      url: "https://remoteok.com/remote-jobs/backend-123",
    },
  ]);
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({
    id: "remoteok|id:123",
    capture: {
      source: "public_feed",
      values: { title: "Sr. Engineer", employer: "Team" },
    },
  });
  expect(
    splitListings(remoteFeed([{ ...job, position: "Sr. Engineer" }])[0])[0]
      .capture.values.title,
  ).toBe("Sr. Engineer");
});
