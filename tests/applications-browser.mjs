import assert from "node:assert/strict";
import { chromium } from "playwright";
import { resolve } from "node:path";
const browser = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  args: ["--enable-unsafe-extension-debugging"],
  ignoreDefaultArgs: ["--disable-extensions"],
});
try {
  browser.setDefaultTimeout(6000);
  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", {
    path: resolve("dist"),
  });
  const root = "chrome-extension://" + id + "/";
  const page = browser.pages()[0];
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(root + "review.html#paste");
  const saved = await page.evaluate(async () => {
    const values = {
      title: "Design Engineer",
      employer: "Sample",
      description: "Work on product design.",
    };
    const source = "manual_text";
    return chrome.runtime.sendMessage({
      type: "save-listing",
      capture: {
        values,
        source,
        evidence: Object.entries(values).map(([field, excerpt]) => ({
          field,
          source,
          path: field,
          excerpt,
        })),
      },
      corrections: {},
      url: "https://example.org/job",
    });
  });
  assert.ok(saved.ok, JSON.stringify(saved));
  await page.goto(root + "opportunities.html");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const field = (name) => page.getByLabel(name, { exact: true });
  const text = (name) => page.getByText(name, { exact: true });
  await text("Track application").click();
  await page
    .locator("article")
    .getByLabel("Application status")
    .selectOption("Applied");
  await page
    .locator("article")
    .getByText(/Rank .*Applied/)
    .waitFor();
  await button("Application details").click();
  await page.getByText(/Saved → Applied/).waitFor();
  await field("Application date").fill("2023-02-12");
  await button("Save application date").click();
  await page.reload();
  await button("Application details").click();
  assert.equal(await field("Application date").inputValue(), "2023-02-12");
  await button("Close details").click();
  console.log(
    "PASS saved transition, application date and timeline after reload",
  );
  await page.setViewportSize({ width: 1780, height: 900 });
  await field("Workspace view").selectOption("board");
  await field("Move Design Engineer").selectOption("Interviewing");
  await text("Interviewing · 1").waitFor();
  await page.locator(".pipeline article").waitFor();
  await page
    .locator(".pipeline article")
    .dragTo(page.locator('section[aria-label="Offer received"]'));
  await text("Offer received · 1").waitFor();
  await page.reload();
  await button("Design Engineer").click();
  await page.getByText(/Interviewing → Offer received/).waitFor();
  await button("Close details").click();
  console.log("PASS stage menu, drag and drop, board persistence");
  await button("Design Engineer").click();
  await button("Add interview").click();
  await field("Date and time").fill("2035-06-01T12:00");
  await field("Move application to Interviewing").check();
  await field("Preparation notes").fill("private prep");
  await button("Save round").click();
  await text("Interviewing · 1").waitFor();
  await button("Design Engineer").click();
  await text("Round 1 · Scheduled").click();
  await button("Edit round").click();
  await page.locator("form select").last().selectOption("Passed");
  await button("Save round").click();
  await page.locator(".application-panel").first().waitFor({ state: "hidden" });
  await button("Design Engineer").click();
  await text("Round 1 · Passed").waitFor();
  await button("Add interview").click();
  await field("Date and time").fill("2035-06-05T12:00");
  await button("Save round").click();
  await page.locator(".application-panel").first().waitFor({ state: "hidden" });
  console.log(
    "PASS interview outcomes, multiple rounds and explicit stage movement",
  );
  await field("Workspace view").selectOption("upcoming");
  await page.getByText(/Interview · Round 2/).waitFor();
  assert.equal(await page.getByText(/Interview · Round 1/).count(), 0);
  assert.ok(
    await page.evaluate(
      async () => !!(await chrome.alarms.get("job-lens-next")),
    ),
  );
  await button("Reminder defaults").click();
  await page
    .getByRole("dialog")
    .getByLabel("Interview", { exact: true })
    .fill("mute");
  await button("Save defaults").click();
  await page.getByText(/· Muted/).waitFor();
  assert.equal(
    await page.evaluate(async () =>
      chrome.permissions.contains({ permissions: ["notifications"] }),
    ),
    false,
  );
  console.log(
    "PASS agenda, default alarm and muting without notifications permission",
  );
  await field("Workspace view").selectOption("list");
  await button("Bulk edit").click();
  await button("Select visible").click();
  await field("Bulk action").selectOption("archive");
  page.once("dialog", (d) => d.accept());
  await button("Apply changes").click();
  await text("Showing 0 of 0").waitFor();
  await field("Workspace view").selectOption("archive");
  await button("Restore job").waitFor();
  await button("Undo").click();
  await text("Change undone.").waitFor();
  await field("Workspace view").selectOption("list");
  await button("Archive job").waitFor();
  console.log("PASS archive and bulk undo");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
