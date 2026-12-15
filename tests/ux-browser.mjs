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
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
