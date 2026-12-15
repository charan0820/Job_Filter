import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const temp = await mkdtemp(join(tmpdir(), "job-lens-safety-"));
let browser;
try {
  await cp("dist", temp, { recursive: true });
  const file = join(temp, "manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  manifest.host_permissions = manifest.optional_host_permissions.filter((x) =>
    /(linkedin|indeed|naukri|internshala|unstop)\.com\//.test(x),
  );
  await writeFile(file, JSON.stringify(manifest));
  browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--enable-unsafe-extension-debugging"],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", { path: temp });
  const root = "chrome-extension://" + id + "/";
  let url = "https://unstop.com/jobs/test-position-987654";
  let bodySelector = 'id="tab-detail"';
  const seen = [];
  await browser.route(/^https?:/, (route) => {
    seen.push(route.request().url());
    if (route.request().url() !== url) return route.abort();
    return route.fulfill({
      contentType: "text/html",
      body:
        '<main><h1 data-testid="vj-job-title">Test engineer</h1><a id="apply" href="https://jobs.example/start">Apply here</a><div ' +
        bodySelector +
        '>Review test plans and write release notes. <a id="inline" href="https://jobs.example">jobs.example</a><a hidden href="https://bit.ly/hidden">private</a></div></main>',
    });
  });
  const control = browser.pages()[0];
  await control.goto(root + "review.html#paste");
  const popup = await browser.newPage();
  const panel = await browser.newPage();
  const board = await browser.newPage();
  await board.goto(url);
  const state = async (badge, phrase) =>
    control.waitForFunction(
      async ([url, badge, phrase]) => {
        const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
        if (!tab) return false;
        const opt = { tabId: tab.id };
        return (
          (await chrome.action.getBadgeText(opt)) === badge &&
          (await chrome.action.getTitle(opt)).includes(phrase)
        );
      },
      [url, badge, phrase],
      { timeout: 12000, polling: 150 },
    );
  await state("Setup", "No mandatory");
  await panel.goto(root + "panel.html");
  await panel.getByRole("button", { name: "Save current match" }).waitFor();
  await control.bringToFront();
  await panel
    .getByText(/Open a supported job listing/)
    .first()
    .waitFor();
  assert.equal(
    await panel.getByRole("button", { name: "Save current match" }).count(),
    0,
  );
  await board.bringToFront();
  await panel.getByRole("button", { name: "Save current match" }).waitFor();
  console.log("PASS panel follows active tab and clears stale listing");
  await board
    .locator("#apply")
    .evaluate((a) => (a.href = "https://bit.ly/fixture?token=private"));
  await state("Setup", "Caution");
  await board
    .locator("#inline")
    .evaluate((a) => (a.href = "https://other.example/test"));
  await state("Risk", "Urgent");
  await popup.goto(root + "popup.html");
  const alert = popup.locator(".safety .urgent summary");
  await alert.waitFor();
  await alert.evaluate((b) => b.click());
  assert.match(
    await popup.locator(".safety").innerText(),
    /jobs.example → other.example/,
  );
  assert.equal(seen.length, 1);
  await popup
    .getByText("Save current match", { exact: true })
    .evaluate((b) => b.click());
  await popup.getByText("Saved to Opportunities.", { exact: true }).waitFor();
  await board
    .locator("#inline")
    .evaluate((a) => (a.href = "https://jobs.example"));
  await state("Setup", "Caution");
  await board
    .locator("#apply")
    .evaluate((a) => (a.href = "https://jobs.example/start"));
  await state("Setup", "No mandatory");
  await board
    .locator("#tab-detail")
    .evaluate((n) => n.append(" Send your OTP now."));
  await state("Risk", "private credential");
  console.log(
    "PASS local board link changes, urgency, popup evidence and save",
  );
  await control.goto(root + "opportunities.html#list");
  await control.bringToFront();
  await control.getByText("Filters", { exact: true }).click();
  const filter = control.getByLabel("Job safety", { exact: true });
  await filter.selectOption("urgent");
  const row = control.locator("article");
  await row.locator(".safety .urgent").waitFor();
  await filter.selectOption("none");
  assert.equal(await row.count(), 0);
  await control.getByText("Reset filters", { exact: true }).click();
  const open = row.getByRole("button", { name: "Open original posting" });
  // Browser-initiated tabs can navigate before Playwright intercepts the first request.
  await control.evaluate(() => {
    window.requestedTabs = [];
    chrome.tabs.create = async (options) =>
      window.requestedTabs.push(options.url);
  });
  await open.click();
  const dialog = control.getByRole("dialog");
  await dialog.getByText("unstop.com", { exact: true }).waitFor();
  assert.equal(
    await dialog
      .getByText("Cancel", { exact: true })
      .evaluate((b) => b === document.activeElement),
    true,
  );
  await control.keyboard.press("Enter");
  assert.deepEqual(await control.evaluate(() => window.requestedTabs), []);
  assert.equal(seen.length, 1);
  await open.click();
  await dialog.getByText("Continue", { exact: true }).click();
  assert.deepEqual(await control.evaluate(() => window.requestedTabs), [url]);
  assert.deepEqual(seen, [url]);
  console.log(
    "PASS saved safety filter, keyboard-accessible dialog, cancellation and explicit navigation",
  );
  await board.bringToFront();
  for (const [page, selector] of [
    ["https://www.linkedin.com/jobs/view/987654/", "id=job-details"],
    [
      "https://www.naukri.com/job-listings-fixture-987654",
      "class=dang-inner-html",
    ],
    [
      "https://in.indeed.com/viewjob?jk=1234567890abcdef",
      "id=jobDescriptionText",
    ],
    [
      "https://internshala.com/internship/detail/test-987654",
      "id=internship_details",
    ],
  ]) {
    url = page;
    bodySelector = selector;
    await board.goto(url);
    await state("Setup", "No mandatory");
    await board
      .locator("#inline")
      .evaluate((a) => (a.href = "https://other.example"));
    await state("Risk", "displayed domain");
    assert.equal(seen.at(-1), url);
  }
  assert.equal(seen.length, 5);
  console.log(
    "PASS link-only updates in fixtures for all five supported boards, no destination requests",
  );
  const paste = await browser.newPage();
  await paste.goto(root + "review.html#paste");
  await paste
    .getByLabel("Listing text")
    .fill("Title: Support intern\nSubmit Aadhaar before the interview.");
  await paste
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await paste.getByRole("button", { name: "Evaluate listing" }).click();
  await paste.locator(".safety .caution summary").click();
  await paste
    .locator(".safety blockquote")
    .getByText(/Submit … Aadhaar/)
    .waitFor();
  await paste
    .getByLabel("Original posting URL (optional)")
    .fill("https://bit.ly/fixture");
  await paste.keyboard.press("Tab");
  await paste
    .locator(".safety")
    .getByText(/shortened link/)
    .waitFor();
  await paste
    .getByRole("button", { name: "Save to Opportunities", exact: true })
    .click();
  await paste.getByText("Saved to Opportunities.", { exact: true }).waitFor();
  await control.bringToFront();
  await filter.selectOption("caution");
  await row.getByText("Support intern", { exact: true }).waitFor();
  await open.click();
  await dialog.getByText("bit.ly", { exact: true }).waitFor();
  await control.keyboard.press("Escape");
  assert.equal(seen.length, 5);
  console.log(
    "PASS manual review and destination-only confirmation for a caution",
  );
} finally {
  await browser?.close();
  await rm(temp, { recursive: true, force: true });
}
