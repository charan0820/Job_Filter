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
  browser.setDefaultTimeout(5000);
  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", {
    path: resolve("dist"),
  });
  const root = "chrome-extension://" + id + "/",
    page = browser.pages()[0],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.goto(root + "opportunities.html");
  await page.locator("html[data-scheme=dark]").waitFor();
  await page.evaluate(() => chrome.storage.local.set({ theme: "light" }));
  await page.locator("html[data-scheme=light]").waitFor();
  await page.reload();
  await page.locator("html[data-scheme=light]").waitFor();
  console.log("PASS system theme and saved override");
  await page.getByRole("heading", { name: "Upcoming", exact: true }).waitFor();
  await page.locator('nav a[href="#settings"]').click();
  await page.getByLabel("Appearance", { exact: true }).selectOption("dark");
  await page.locator("html[data-scheme=dark]").waitFor();
  await page.goBack();
  await page.getByRole("heading", { name: "Upcoming", exact: true }).waitFor();
  console.log("PASS default workspace, settings and history");
  await page.goto(root + "review.html#setup");
  await page.getByText("Enter details manually").click();
  const section = page.getByLabel("Profile section", { exact: true });
  assert.equal(await section.inputValue(), "basics");
  await page.getByLabel("Target roles priority").selectOption("preferred");
  await page.getByLabel("Target roles (comma-separated)").fill("Engineer");
  await section.selectOption("education");
  await section.selectOption("career");
  assert.equal(
    await page.getByLabel("Target roles (comma-separated)").inputValue(),
    "Engineer",
  );
  await page.getByText("Save profile", { exact: true }).click();
  await page.getByText("Your profile is ready").waitFor();
  console.log("PASS quick setup and preserved edits");
  await page.goto(root + "popup.html");
  await page.getByText("Capture current listing").waitFor();
  await page.getByText("More tools").click();
  await page.getByText("Edit profile", { exact: true }).waitFor();
  console.log("PASS popup actions");
  await page.goto(root + "opportunities.html");
  await page.getByRole("heading", { name: "Upcoming", exact: true }).waitFor();
  await page.keyboard.press("Control+k");
  await page.getByLabel("Find an action").fill("Go to Jobs");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await page.getByRole("heading", { name: "Jobs", exact: true }).waitFor();
  console.log("PASS keyboard actions");
  await page.goto(root + "review.html#paste");
  await page.evaluate(() =>
    chrome.runtime.sendMessage({
      type: "save-listing",
      capture: {
        source: "manual_text",
        values: { title: "UX verification" },
        evidence: [],
      },
      corrections: {},
    }),
  );
  await page.goto(root + "opportunities.html#board");
  const move = page.getByLabel("Move UX verification");
  await move.selectOption("Applied");
  await page.getByText("Applied · 1", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.getByText("Saved · 1", { exact: true }).waitFor();
  await page.locator('nav a[href="#upcoming"]').click();
  await page.getByText("Add follow-up", { exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Follow-up date", { exact: true }).fill("2035-06-09");
  await page.getByText("Save date", { exact: true }).click();
  await page.getByText("Complete follow-up").click();
  await page.getByText("No upcoming events.").waitFor();
  await page.getByRole("button", { name: "Undo", exact: true }).click();
  await page.getByText("Complete follow-up").waitFor();
  console.log("PASS individual stage and follow-up undo");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
