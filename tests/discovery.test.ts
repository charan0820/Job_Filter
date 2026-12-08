import { test, expect } from "vitest";
import {
  observations,
  pilotOrigin,
  pilotPage,
  safeLink,
} from "../src/discovery";
import { merge, closed } from "../src/opportunity-store";
import { compareRank, compareSalary, payLabel } from "../src/ranking";
import { evaluate } from "../src/core/evaluate";
import { demoProfile } from "../src/profile";
const page = pilotOrigin + "/job-lens-pilot/jobs";
const card = {
  title: "Backend Engineer",
  identifier: "abc",
  url: page + "/abc",
  applicationUrl: "javascript:bad()",
};
test("unlinked neighbouring postings cannot share a detail page's identity", () => {
  const records = ["One", "Two"].map((title) => ({
    "@type": "JobPosting",
    title,
  }));
  expect(
    observations({ cards: [], scripts: [JSON.stringify(records)] }, card.url),
  ).toEqual([]);
  expect(
    observations(
      { cards: [], scripts: [JSON.stringify(records[0])] },
      card.url,
    )[0].url,
  ).toBe(card.url);
});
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
test("shared results URLs require distinguishing metadata and unsafe links cannot become posting URLs", () => {
  const base = {
    title: "Engineer",
    url: page,
    hiringOrganization: { name: "North" },
    jobLocation: { address: { addressLocality: "Pune" } },
  };
  const rows = observations(
    {
      cards: [
        base,
        { ...base, hiringOrganization: { name: "South" } },
        { ...base, jobLocation: {} },
        { ...card, url: "javascript:bad()" },
      ],
      scripts: [],
    },
    page,
  );
  expect(new Set(rows.map((row) => row.id)).size).toBe(2);
  expect(rows).toHaveLength(2);
});
test("new detail evidence replaces earlier facts and ambiguous deadlines stay open", () => {
  const input = (description?: string) =>
    observations(
      {
        cards: [],
        scripts: [
          JSON.stringify({ ...card, description, "@type": "JobPosting" }),
        ],
      },
      card.url,
    )[0];
  const job = merge(merge(undefined, input("Paid position."), 1), input(), 2);
  expect(job.capture.values.description).toBeUndefined();
  expect(job.capture.evidence.some((e) => e.field === "description")).toBe(
    false,
  );
  expect(closed({ ...job, deadline: "yesterday" })).toBe(false);
  expect(closed({ ...job, deadline: "2020-01-01T12:00:00" })).toBe(false);
});
test("mandatory failures remain below incomplete jobs even with high skill overlap", () => {
  const profile = demoProfile();
  const make = (title: string, description: string, salary?: number) => {
    const item = observations(
      {
        cards: [],
        scripts: [
          JSON.stringify({
            ...card,
            title,
            description,
            "@type": "JobPosting",
            baseSalary:
              salary === undefined
                ? undefined
                : {
                    currency: "INR",
                    value: {
                      minValue: salary,
                      maxValue: salary + 5000,
                      unitText: "MONTH",
                    },
                  },
          }),
        ],
      },
      card.url,
    )[0];
    const job = merge(undefined, item, 1);
    job.evaluation = evaluate(profile, { ...job.capture, corrections: {} });
    return job;
  };
  const partial = make("Backend Engineer", ""),
    bad = make(
      "Sales Executive",
      "Required skills: Python, SQL, React.",
      25000,
    );
  expect(compareRank(partial, bad)).toBeLessThan(0);
  expect(compareSalary(partial, bad)).toBeGreaterThan(0);
  expect(payLabel(bad)).toContain("per month");
  expect(compareSalary(bad, make("Sales Executive", "", 20000))).toBeLessThan(
    0,
  );
});
