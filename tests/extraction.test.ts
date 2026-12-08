import { test, expect } from "vitest";
import { extract, manual } from "../src/extraction";
import { capture } from "../src/capture";
const job = {
  "@type": "JobPosting",
  title: "Backend Engineer",
  hiringOrganization: { name: "Synthetic Works" },
};
for (const [id, data] of Object.entries({
  single: job,
  array: [job],
  graph: { "@graph": [{ "@graph": [job] }] },
  types: { ...job, "@type": ["Thing", "JobPosting"] },
})) {
  test("structured " + id, () => {
    const r = extract([JSON.stringify(data)], "Selected text");
    expect(r.kind).toBe("success");
    if (r.kind === "success") {
      expect(r.listing.values.title).toBe(job.title);
      expect(r.listing.source).toBe("json_ld");
      expect(r.listing.values.description).toBeUndefined();
    }
  });
}
test("multiple scripts and byte-equivalent parsed records", () => {
  const a = JSON.stringify(job);
  expect(extract([a, a], "").kind).toBe("success");
  expect(
    extract([a, JSON.stringify({ ...job, title: "Sales" })], "").kind,
  ).toBe("ambiguous");
  expect(
    extract(
      [a, JSON.stringify({ ...job, description: "Different vacancy" })],
      "",
    ).kind,
  ).toBe("failed");
});
test("malformed and missing data offer selection or manual fallback", () => {
  expect(extract(["!", "{}"], "").kind).toBe("failed");
  expect(extract(["!", "{}"], "Selected listing")).toMatchObject({
    kind: "success",
    listing: { source: "selected_text" },
    warnings: ["Skipped malformed structured data."],
  });
  expect(manual("Manual listing").evidence[0].excerpt).toBe("Manual listing");
});
test("labelled pasted headings retain line evidence", () => {
  const text = "Position title: Backend Engineer\nCompany name: Example Works";
  const listing = manual(text);
  expect(listing.values).toEqual({
    description: text,
    title: "Backend Engineer",
    employer: "Example Works",
  });
  expect(listing.evidence.map((e) => e.path)).toEqual([
    "description",
    "line 1",
    "line 2",
  ]);
});
test("unlabelled and ambiguous headings stay in the original text", () => {
  const text = "Backend Engineer\nExample Works\nCompany: One\nEmployer: Two";
  expect(manual(text).values).toEqual({ description: text });
});
test("HTML stays inert and original field survives conversion", () => {
  const html =
    '<p>Paid internship</p><script>doSomething()</script><img onerror="untrusted">';
  const r = extract(
    [JSON.stringify({ ...job, description: html, unexpected: "unused" })],
    "",
  );
  expect(r.kind).toBe("success");
  if (r.kind === "success") {
    expect(r.listing.values.description).toBe("Paid internship");
    expect(
      r.listing.evidence.find((e) => e.field === "description")?.excerpt,
    ).toBe(html);
    expect(JSON.stringify(r)).not.toContain("unused");
  }
});
test("oversized, empty and deeply nested inputs", () => {
  expect(extract(["x".repeat(256001)], "").kind).toBe("failed");
  expect(() => manual("x".repeat(64001))).toThrow();
  expect(() => manual("  ")).toThrow();
  expect(
    extract(['{"@graph":'.repeat(5010) + "{}" + "}".repeat(5010)], "").kind,
  ).toBe("failed");
});
test("restricted page offers a fallback before script injection", async () => {
  expect(await capture(1, "chrome://settings")).toMatchObject({
    kind: "failed",
  });
});
