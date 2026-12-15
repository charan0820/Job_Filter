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
  await page.goto(root + "opportunities.html#list");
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
  await button("Application").click();
  await button("Activity").click();
  await page.getByText(/Saved → Applied/).waitFor();
  await page.goBack();
  await button("Save application date").waitFor();
  await field("Application date").fill("2023-02-12");
  await button("Save application date").click();
  await button("Close details").waitFor({ state: "hidden" });
  await page.reload();
  await button("Application details").click();
  await button("Application").click();
  assert.equal(await field("Application date").inputValue(), "2023-02-12");
  await button("Close details").click();
  console.log(
    "PASS saved transition, application date and timeline after reload",
  );
  await page.setViewportSize({ width: 1780, height: 900 });
  await page.locator('nav a[href="#board"]').click();
  await field("Move Design Engineer").selectOption("Interviewing");
  await text("Interviewing · 1").waitFor();
  await page.locator(".pipeline article").waitFor();
  await page
    .locator(".pipeline article")
    .dragTo(page.locator('section[aria-label="Offer received"]'));
  await text("Offer received · 1").waitFor();
  await page.reload();
  await button("Design Engineer").click();
  await button("Application").click();
  await button("Activity").click();
  await page.getByText(/Interviewing → Offer received/).waitFor();
  await button("Close details").click();
  console.log("PASS stage menu, drag and drop, board persistence");
  await button("Design Engineer").click();
  await button("Application").click();
  await button("Add interview").click();
  await field("Date and time").fill("2035-06-01T12:00");
  await field("Move application to Interviewing").check();
  await field("Preparation notes").fill("private prep");
  await button("Save round").click();
  await text("Interviewing · 1").waitFor();
  await button("Design Engineer").click();
  await button("Application").click();
  await text("Round 1 · Scheduled").click();
  await button("Edit round").click();
  await page.locator("form select").last().selectOption("Passed");
  await button("Save round").click();
  await page.locator(".application-panel").first().waitFor({ state: "hidden" });
  await button("Design Engineer").click();
  await button("Application").click();
  await text("Round 1 · Passed").waitFor();
  await button("Add interview").click();
  await field("Date and time").fill("2035-06-05T12:00");
  await button("Save round").click();
  await page.locator(".application-panel").first().waitFor({ state: "hidden" });
  console.log(
    "PASS interview outcomes, multiple rounds and explicit stage movement",
  );
  await page.locator('nav a[href="#upcoming"]').click();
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
  await page.locator('nav a[href="#list"]').click();
  await button("Bulk edit").click();
  await button("Select visible").click();
  await field("Bulk action").selectOption("archive");
  page.once("dialog", (d) => d.accept());
  await button("Apply changes").click();
  await text("Showing 0 of 0").waitFor();
  await page.locator('nav a[href="#archive"]').click();
  await button("Restore job").waitFor();
  await button("Undo").click();
  await text("Change undone.").waitFor();
  await page.locator('nav a[href="#list"]').click();
  await button("Archive job").waitFor();
  console.log("PASS archive and bulk undo");

  await page.locator('nav a[href="#settings"]').click();
  await button("Backup and restore").click();
  await field("New password").fill("disposable test password");
  await field("Confirm password").fill("disposable test password");
  const downloading = page.waitForEvent("download");
  await button("Download backup").click();
  const path = await (await downloading).path();
  await button("Close backup").click();
  await page.locator('nav a[href="#list"]').click();
  await button("Archive job").click();
  await text("Showing 0 of 0").waitFor();
  async function preview() {
    await page.locator('nav a[href="#settings"]').click();
    await button("Backup and restore").click();
    await field("Backup file").setInputFiles(path);
    await field("Backup password (leave blank for plain JSON)").fill(
      "disposable test password",
    );
    await button("Preview merge").click();
    await button("Merge backup").waitFor();
  }
  async function merge() {
    page.once("dialog", (d) => d.accept());
    await button("Merge backup").click();
    await text("Merged 1 records.").waitFor();
    await button("Close backup").click();
    await page.locator('nav a[href="#list"]').click();
    await button("Archive job").waitFor();
  }
  await preview();
  assert.equal(await field("Resolve conflict 1").inputValue(), "keep");
  await field("Resolve conflict 1").selectOption("replace");
  await merge();
  await preview();
  await text("0 new · 0 conflicts · 1 unchanged").waitFor();
  await button("Close backup").click();
  await page.locator('nav a[href="#list"]').click();
  console.log("PASS encrypted backup, default keep and explicit replacement");
  await button("Bulk edit").click();
  await button("Select visible").click();
  await field("Bulk action").selectOption("delete");
  page.once("dialog", async (d) => {
    page.once("dialog", (p) => p.accept("1"));
    await d.accept();
  });
  await button("Apply changes").click();
  await text("Deleted permanently.").waitFor();
  await preview();
  await text("1 new · 0 conflicts · 0 unchanged").waitFor();
  await merge();
  await page.locator('nav a[href="#board"]').click();
  await button("Design Engineer").click();
  await button("Application").click();
  await text("Round 1 · Passed").waitFor();
  await text("Round 2 · Scheduled").waitFor();
  await button("Activity").click();
  await page.getByText(/Interviewing → Offer received/).waitFor();
  console.log("PASS cascade delete and restoration of interviews and history");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
