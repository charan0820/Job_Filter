import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdtemp, rm, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const profile = await mkdtemp(join(tmpdir(), "lens-comparison-"));
let browser;
async function start() {
  browser = await chromium.launchPersistentContext(profile, {
    channel: "chromium",
    headless: true,
    args: ["--enable-unsafe-extension-debugging"],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  browser.setDefaultTimeout(10000);
  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", {
    path: resolve("dist"),
  });
  return "chrome-extension://" + id + "/";
}
try {
  const root = await start();
  const control = browser.pages()[0];
  await control.goto(root + "review.html#paste");
  const names = ["Design", "Sales", "Data", "Engineering", "Support"];
  const ids = await control.evaluate(async (names) => {
    const ids = [];
    for (const [i, title] of names.entries()) {
      const values = {
        title,
        employer: "Example",
        location: i ? "Mumbai" : "Pune",
        description:
          "Salary: " +
          (i + 1) +
          " LPA" +
          (i === 1 ? "\nRegistration fee required" : ""),
      };
      const source = "manual_text";
      const evidence = Object.entries(values).map(([field, excerpt]) => ({
        source,
        path: field,
        field,
        excerpt,
      }));
      const result = await chrome.runtime.sendMessage({
        type: "save-listing",
        capture: { source, values, evidence },
        url: "https://example.org/" + i,
        corrections: {},
      });
      if (!result.ok) throw Error(result.error);
      ids.push(result.id);
    }
    return ids;
  }, names);
  const page = await browser.newPage();
  await page.goto(root + "opportunities.html#list");
  const preset = page.getByLabel("Ranking preset");
  await page.getByText("Showing 5 of 5").waitFor();
  await preset.selectOption("pay");
  assert.deepEqual(
    await page.locator("article h2").allTextContents(),
    [...names].reverse(),
  );
  const search = page.getByLabel("Search opportunities");
  const pick = (name) =>
    page.getByRole("checkbox", { name: "Compare " + name, exact: true });
  const compare = page.getByRole("button", {
    name: "Compare jobs",
    exact: true,
  });
  await pick("Design").check();
  assert.ok(await compare.isDisabled());
  await search.fill("Sales");
  await pick("Sales").check();
  await compare.click();
  const dialog = page.getByRole("dialog", { name: "Compare jobs" });
  const headers = dialog.locator("thead th span");
  await dialog
    .locator("thead")
    .getByText(/Urgent warning/)
    .waitFor();
  assert.deepEqual(await headers.allTextContents(), [
    "Criterion",
    "Design",
    "Sales",
  ]);
  assert.equal(await dialog.getByText("Employer", { exact: true }).count(), 0);
  await dialog.getByLabel("Differences only").uncheck();
  await dialog.getByText("Employer", { exact: true }).waitFor();
  await dialog
    .getByRole("row", { name: /Disclosed pay/ })
    .locator("summary")
    .first()
    .click();
  await dialog
    .locator("blockquote")
    .getByText("Salary: 1 LPA", { exact: true })
    .waitFor();
  await dialog.getByRole("button", { name: "Original posting" }).click();
  await page
    .getByRole("dialog", { name: "Check destination" })
    .getByText("Cancel")
    .click();
  await page.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "Sales");
  const ready = page.waitForEvent("download");
  await page.getByText("Export CSV").click();
  const csv = await readFile(await (await ready).path(), "utf8");
  assert.ok(csv.includes('"4","Sales"'));
  await search.fill("");
  await pick("Support").check();
  await compare.click();
  assert.equal(await headers.count(), 4);
  await dialog.getByText("Back to opportunities").click();
  await pick("Engineering").check();
  assert.ok(await pick("Data").isDisabled());
  await preset.selectOption("skills");
  await page.setViewportSize({ width: 360, height: 700 });
  await compare.click();
  assert.deepEqual(await headers.allTextContents(), [
    "Criterion",
    "Design",
    "Sales",
    "Support",
    "Engineering",
  ]);
  assert.ok(
    await dialog.evaluate(
      (d) =>
        d.scrollWidth <= d.clientWidth &&
        document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.ok(
    await dialog
      .locator(".comparison-scroll")
      .evaluate((d) => d.scrollWidth > d.clientWidth),
  );
  console.log(
    "PASS two to four jobs, selection limits, neutral order, evidence, navigation guards, narrow layout and CSV ranks",
  );
  const edit = async (action, id, value) =>
    assert.ok(
      await control.evaluate(
        async (msg) => (await chrome.runtime.sendMessage(msg)).ok,
        {
          type: "edit-opportunity",
          action,
          id,
          value,
          original: action === "followUp" ? "" : {},
        },
      ),
    );
  await edit("corrections", ids[0], { title: "New design" });
  await dialog.getByText("New design", { exact: true }).waitFor();
  for (const i of [0, 4, 3]) await edit("delete", ids[i]);
  await dialog.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Clear selection" }).click();
  await edit("followUp", ids[1], "2001-01-01");
  await edit("closed", ids[1], true);
  await page.getByText(/1 closed or expired job/).waitFor();
  await browser.close();
  const restored = await start();
  const dashboard = browser.pages()[0];
  await dashboard.goto(restored + "opportunities.html#due");
  await dashboard
    .getByText(/Closed \/ expired/)
    .filter({ visible: true })
    .first()
    .waitFor();
  await dashboard.locator("article h2").getByText("Sales").waitFor();
  assert.equal(
    await dashboard.getByLabel("Ranking preset").inputValue(),
    "skills",
  );
  assert.equal(await dashboard.locator(".compare-tray").isVisible(), false);
  await dashboard.getByText("Reset filters").click();
  await dashboard.getByText("Showing 1 of 2").waitFor();
  assert.equal(await dashboard.locator("article h2").innerText(), "Data");
  console.log(
    "PASS comparison refresh, deletion, restart, due view and active-only reset",
  );
} finally {
  await browser?.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 3 });
}
