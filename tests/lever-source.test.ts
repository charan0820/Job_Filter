import { expect, it } from "vitest";
import { leverBoard, leverObservations } from "../src/lever-source";
import { emptyProfile } from "../src/profile";
import { evaluate } from "../src/core/evaluate";

const page = "https://api.lever.co/v0/postings/fampay?mode=json";
const id = "bbbbbfd2-1855-4991-82d5-84ef57607c24";
const hostedUrl = "https://jobs.lever.co/fampay/" + id;
const item = {
  id,
  hostedUrl,
  applyUrl: hostedUrl + "/apply",
  text: "Security Engineer Intern",
  categories: { location: "Bengaluru", commitment: "Full Time" },
  workplaceType: "onsite",
  lists: [
    {
      text: "Qualifications",
      content: "<ul><li>Python</li><li>Linux</li></ul>",
    },
  ],
};
it("checks the exact Lever source and rejects unrelated or spoofed links", () => {
  for (const url of [
    page + "&token=private",
    page.replace("fampay", "unknown"),
    page.replace(".co/", ".co.example.com/"),
    page.replace("https:", "http:"),
  ])
    expect(leverBoard(url)).toBeUndefined();
  expect(leverObservations([item], page.replace("fampay", "cred"))).toEqual([]);
  expect(
    leverObservations(
      [
        { ...item, hostedUrl: hostedUrl + "?ref=bad" },
        null,
        { ...item, id: "1" },
      ],
      page,
    ),
  ).toEqual([]);
  expect(
    leverObservations(
      [{ ...item, applyUrl: "https://evil.example/apply" }],
      page,
    )[0].apply,
  ).toBeUndefined();
});
it("deduplicates employer IDs and retains role details and application links", () => {
  const jobs = leverObservations([item, item], page);
  expect(jobs).toHaveLength(1);
  expect(jobs[0]).toMatchObject({
    id: "lever:fampay|id:" + id,
    url: hostedUrl,
    apply: item.applyUrl,
    capture: {
      source: "lever_feed",
      values: { title: item.text, location: "Bengaluru", workMode: "on-site" },
    },
  });
  expect(jobs[0].capture.values.description).toContain("Python");
});
it("keeps an explicitly titled internship eligible despite full-time hours", () => {
  const p = emptyProfile();
  p.employment = ["internship"];
  p.modes.employment = "required";
  const [job] = leverObservations([item], page);
  const result = evaluate(p, { ...job.capture, corrections: {} });
  expect(result.verdict).toBe("meets_requirements");
  expect(result.hardFilters[0].evidence[0].excerpt).toBe(item.text);
  p.employment = ["full-time"];
  expect(evaluate(p, { ...job.capture, corrections: {} }).verdict).toBe(
    "needs_verification",
  );
});
