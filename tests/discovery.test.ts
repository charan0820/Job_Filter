import { test, expect } from "vitest";
import {
  observations,
  pilotOrigin,
  pilotPage,
  safeLink,
} from "../src/discovery";
import { merge, closed } from "../src/opportunity-store";
const page = pilotOrigin + "/job-lens-pilot/jobs";
const card = {
  title: "Backend Engineer",
  identifier: "abc",
  url: page + "/abc",
  applicationUrl: "javascript:bad()",
};
test("only permitted pilot pages and safe links", () => {
  expect(pilotPage(page)).toBe(true);
  expect(pilotPage(page.replace("41739", "41740"))).toBe(false);
  expect(pilotPage(page + "-other")).toBe(false);
  expect(safeLink("javascript:test", page)).toBeUndefined();
});
test("repeat and sparse sightings preserve rich evidence and application state", () => {
  const [partial] = observations({ cards: [card], scripts: [] }, page);
  const [detail] = observations(
    {
      cards: [],
      scripts: [
        JSON.stringify({
          ...card,
          "@type": "JobPosting",
          title: "Backend Engineer II",
          description: "Paid position.",
        }),
      ],
    },
    card.url,
  );
  let record = merge(undefined, partial, 1);
  record.status = "Applied";
  record = merge(record, detail, 2);
  record = merge(record, partial, 3);
  expect(record.capture.values.title).toBe("Backend Engineer II");
  expect(record.apply).toBeUndefined();
  expect(record.updated).toBe(2);
  expect(record.lastSeen).toBe(3);
  expect(record.status).toBe("Applied");
  expect(closed({ ...record, deadline: "2020-01-01" })).toBe(true);
});
