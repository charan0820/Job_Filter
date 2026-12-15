import assert from "node:assert/strict";
import { resolve, join } from "node:path";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { startPilot } from "../scripts/pilot.mjs";
const server = process.argv.includes("--reuse-pilot")
  ? undefined
  : await startPilot();
let browser;
const fixtureExtension = await mkdtemp(join(tmpdir(), "job-lens-test-"));
const profileDir = await mkdtemp(join(tmpdir(), "job-lens-browser-"));
try {
  const launch = () =>
    chromium.launchPersistentContext(profileDir, {
      channel: "chromium",
      headless: true,
      args: [
        "--enable-unsafe-extension-debugging",
        "--extension-install-auto-confirm-for-tests=accept",
      ],
      ignoreDefaultArgs: ["--disable-extensions"],
    });
  browser = await launch();
  const cdp = await browser.browser().newBrowserCDPSession();
  // Headless Chrome cannot approve its native optional-origin prompt.
  // Grant only the local fixture in this disposable copy of the built package.
  await cp(resolve("dist"), fixtureExtension, { recursive: true });
  const manifestPath = join(fixtureExtension, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  assert.deepEqual(manifest.optional_host_permissions, [
    "http://127.0.0.1/*",
    "https://remoteok.com/*",
    "https://api.lever.co/*",
    "https://www.linkedin.com/*",
    "https://in.linkedin.com/*",
    "https://linkedin.com/*",
    "https://internshala.com/*",
    "https://www.internshala.com/*",
    "https://www.naukri.com/*",
    "https://naukri.com/*",
    "https://in.indeed.com/*",
    "https://www.indeed.com/*",
    "https://indeed.com/*",
    "https://unstop.com/*",
    "https://www.unstop.com/*",
  ]);
  manifest.host_permissions = ["http://127.0.0.1/*"];
  manifest.optional_host_permissions = ["https://remoteok.com/*"];
  await writeFile(manifestPath, JSON.stringify(manifest));
  const { id } = await cdp.send("Extensions.loadUnpacked", {
    path: fixtureExtension,
  });
  const root = "chrome-extension://" + id + "/",
    url = "http://127.0.0.1:41739/job-lens-pilot/jobs";
  const outgoing = [];
  browser.on("request", (req) => {
    if (!/^https?:/.test(req.url())) return;
    if (req.serviceWorker()?.url().startsWith(root)) outgoing.push(req.url());
    else if (
      !req.serviceWorker() &&
      !req.isNavigationRequest() &&
      req.frame().url().startsWith(root)
    )
      outgoing.push(req.url());
  });
  const page = browser.pages()[0];
  await page.goto(root + "review.html");
  // Reproduce the previous store layout before opening the upgraded popup.
  await page.evaluate(async () => {
    const request = indexedDB.open("job-lens-opportunities", 2);
    request.onupgradeneeded = () => {
      const jobs = request.result.createObjectStore("jobs", { keyPath: "id" });
      jobs.createIndex("url", "url");
      jobs.createIndex("sourceKey", "sourceKey", { unique: true });
      jobs.put({ id: "old", followUp: "2000-01-01" });
      jobs.put({ id: "later", followUp: "2999-01-01" });
      jobs.put({ id: "undated" });
    };
    await new Promise((resolve, reject) => {
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  });
  const upgradePopup = await browser.newPage();
  await upgradePopup.goto(root + "popup.html");
  await upgradePopup
    .getByRole("button", { name: "Follow-ups · 1 overdue", exact: true })
    .waitFor();
  await upgradePopup.close();
  await page.evaluate(() =>
    chrome.runtime.sendMessage({ type: "edit-opportunity", action: "clear" }),
  );
  const source = await browser.newPage();
  await source.goto(url);
  assert.deepEqual(
    await page.evaluate(() => chrome.scripting.getRegisteredContentScripts()),
    [],
  );
  const enabled = await page.evaluate(() =>
    chrome.runtime.sendMessage({ type: "configure", enable: true }),
  );
  assert.equal(enabled.ok, true, JSON.stringify(enabled));
  await source.bringToFront();
  await page.goto(root + "opportunities.html#list");
  await page
    .getByRole("heading", { name: "Backend Engineer", exact: true })
    .waitFor();
  await page
    .getByRole("heading", { name: "Sales Executive", exact: true })
    .waitFor();
  assert.equal(await page.locator("article").count(), 2);
  // Exercise the same document as a board appends results and changes filters.
  await source.evaluate(() => {
    const card = document.querySelector("[data-job-card]").cloneNode(true);
    card.dataset.jobId = "dynamic";
    const a = card.querySelector("a");
    a.href += "-dynamic";
    a.textContent = "Newly loaded role";
    document.querySelector("[data-job-results]").append(card);
    history.pushState({}, "", "?page=2");
  });
  const added = page
    .locator("article")
    .filter({ hasText: "Newly loaded role" });
  await added.getByRole("heading", { name: "Newly loaded role" }).waitFor();

  await added.getByText("Track application").click();
  page.once("dialog", (d) => d.accept());
  await added.getByRole("button", { name: "Delete opportunity" }).click();
  await added.waitFor({ state: "detached" });
  const sourcePeer = await browser.newPage();
  await sourcePeer.goto(url + "/backend");
  await page.goto(root + "review.html#profile");
  await page.getByRole("button", { name: "Load demo values" }).click();
  await page.getByRole("button", { name: "Save profile" }).click();
  await source.goto(url + "/backend");
  await source.bringToFront();
  await page.goto(root + "opportunities.html#list");
  await page.getByText("Meets requirements", { exact: true }).last().waitFor();
  assert.equal(
    await page.locator("article h2").first().innerText(),
    "Backend Engineer",
  );
  await page.locator("article").first().getByText("Why this rank").click();
  await page.getByText("Technical skills matched · 2").waitFor();
  await page.getByText("Filters", { exact: true }).click();
  await page
    .getByLabel("Eligibility", { exact: true })
    .selectOption("incompatible");
  assert.equal(await page.locator("article h2").innerText(), "Sales Executive");
  assert.match(await page.locator("article > small").innerText(), /^Rank 2 ·/);
  await sourcePeer.close();
  console.log("PASS discovery, detail enrichment, verdict ranking and filters");
  await page.getByLabel("Eligibility", { exact: true }).selectOption("all");
  const backend = page.locator("article").filter({
    has: page.getByRole("heading", { name: "Backend Engineer", exact: true }),
  });
  await backend.getByText("Track application").click();
  await backend
    .getByLabel("Application status", { exact: true })
    .selectOption("Applied");
  await backend.getByText(/Rank .*Applied/).waitFor();
  await backend.getByText("Set follow-up").click();
  const today = await page.evaluate(() =>
    new Date().toLocaleDateString("sv-SE"),
  );
  await page.getByLabel("Follow-up date", { exact: true }).fill(today);
  await page.getByText("Save date", { exact: true }).click();
  await backend.getByText(/Follow-up · Due today/).waitFor();
  const badge = (tab) => tab.evaluate(() => chrome.action.getBadgeText({}));
  assert.equal(await badge(page), "1");
  // Force the scheduled refresh without changing the machine's clock.
  await page.evaluate(async () => {
    await chrome.action.setBadgeText({ text: "" });
    await chrome.alarms.create("follow-up-midnight", {
      when: Date.now() + 300,
    });
  });
  let offset;
  for (let i = 0; i < 80; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    offset = await page.evaluate(async () => {
      const alarm = await chrome.alarms.get("follow-up-midnight");
      const midnight = new Date();
      midnight.setHours(24, 0, 0, 0);
      return alarm?.scheduledTime - midnight.getTime();
    });
    if (Math.abs(offset) < 1000 && (await badge(page)) === "1") break;
  }
  assert.equal(await badge(page), "1");
  assert.ok(
    Math.abs(offset) < 1000,
    `Alarm offset from local midnight: ${offset} ms`,
  );
  const dueFilter = page.getByLabel("Follow-up", { exact: true });
  await dueFilter.selectOption("today");
  assert.equal(await page.locator("article").count(), 1);
  await backend.getByText("Reschedule follow-up").click();
  await page.getByLabel("Follow-up date", { exact: true }).fill("2001-03-01");
  await page.getByText("Save date", { exact: true }).click();
  await page.getByText("Showing 0 of 2", { exact: true }).waitFor();
  await dueFilter.selectOption("overdue");
  await backend.getByText(/Follow-up · Overdue/).waitFor();
  await dueFilter.selectOption("all");
  const sales = page.locator("article").filter({ hasText: "Sales Executive" });
  await sales.getByText("Track application").click();
  await sales.getByText("Set follow-up").click();
  await page.getByLabel("Follow-up date", { exact: true }).fill(today);
  await page.getByText("Save date", { exact: true }).click();
  await sales.getByText(/Follow-up · Due today/).waitFor();
  assert.equal(await badge(page), "2");
  await sales.getByText("Track application").click();
  const popup = await browser.newPage();
  await popup.goto(root + "popup.html");
  const opened = browser.waitForEvent("page");
  await popup
    .getByRole("button", {
      name: "Follow-ups · 1 overdue · 1 due today",
      exact: true,
    })
    .click();
  const duePage = await opened;
  await duePage.getByText("Showing 2 of 2", { exact: true }).waitFor();
  assert.equal(
    await duePage.getByLabel("Follow-up", { exact: true }).inputValue(),
    "due",
  );
  assert.equal(
    await duePage.getByLabel("Sort by", { exact: true }).inputValue(),
    "followUp",
  );
  await duePage
    .locator("article")
    .filter({ hasText: "Sales Executive" })
    .getByText("Track application")
    .click();
  await duePage.getByRole("button", { name: "Clear follow-up" }).click();
  await duePage.getByText("Showing 1 of 2", { exact: true }).waitFor();
  assert.equal(await badge(page), "1");
  await duePage.close();
  console.log("PASS previous store upgrade, popup counts and live due list");
  await dueFilter.selectOption("all");
  await page.getByLabel("Sort by", { exact: true }).selectOption("followUp");
  assert.equal(
    await page.locator("article h2").first().innerText(),
    "Backend Engineer",
  );
  await backend.getByText("Track application").click();
  const note = "Follow up on Friday\n<script>untrusted</script>";
  const otherDashboard = await browser.newPage();
  await otherDashboard.goto(root + "opportunities.html#list");
  await otherDashboard
    .locator("article")
    .filter({ hasText: "Backend Engineer" })
    .getByText("Add notes")
    .click();
  await otherDashboard.getByLabel("Private notes").fill("Second draft");
  await backend.getByText("Add notes").click();
  await page.getByLabel("Private notes").fill(note);
  await page.getByText("Save notes", { exact: true }).click();
  await backend.getByText("Edit notes").waitFor();
  await otherDashboard.getByText("Save notes", { exact: true }).click();
  await otherDashboard.getByText(/Notes changed in another tab/).waitFor();
  assert.equal(
    await otherDashboard.getByLabel("Private notes").inputValue(),
    "Second draft",
  );
  await otherDashboard.close();
  const worksheet = await browser.newPage();
  await worksheet.goto(
    await backend.getByText("Review evidence").evaluate((a) => a.href),
  );
  const secondWorksheet = await browser.newPage();
  await secondWorksheet.goto(worksheet.url());
  await secondWorksheet
    .getByLabel("Job title", { exact: true })
    .fill("Conflicting edit");
  await worksheet
    .getByLabel("Job title", { exact: true })
    .fill("Sales Executive");
  await worksheet.getByRole("button", { name: "Evaluate listing" }).click();
  await worksheet
    .getByRole("heading", { name: "Incompatible", exact: true })
    .waitFor();
  assert.equal(
    await backend.locator("strong").innerText(),
    "Meets requirements",
  );
  await worksheet
    .getByRole("button", { name: "Save corrections to opportunity" })
    .click();
  await worksheet.getByText("Corrections saved to this opportunity.").waitFor();
  await secondWorksheet
    .getByRole("button", { name: "Save corrections to opportunity" })
    .click();
  await secondWorksheet
    .getByRole("status")
    .getByText(/Another worksheet changed this field/)
    .waitFor();
  await secondWorksheet.close();
  await page
    .getByLabel("Application stage", { exact: true })
    .selectOption("Applied");
  const applied = page.locator("article");
  await applied.getByRole("heading", { name: "Sales Executive" }).waitFor();
  assert.equal(await applied.locator("strong").innerText(), "Incompatible");
  await applied.getByText("Mark closed", { exact: true }).click();
  await page.getByText("1 closed or expired job is hidden.").waitFor();
  assert.equal(await applied.count(), 0);
  await page.getByRole("button", { name: "Include closed jobs" }).click();
  await applied.getByText(/Applied · Closed/).waitFor();
  const downloadReady = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const download = await downloadReady;
  assert.match(
    download.suggestedFilename(),
    /^job-lens-\d{4}-\d{2}-\d{2}\.csv$/,
  );
  const csv = await readFile(await download.path(), "utf8");
  assert.equal(csv.trim().split("\r\n").length, 2);
  assert.ok(csv.includes('"Sales Executive","Pilot Works"'));
  assert.ok(csv.includes('"Incompatible","Applied","Yes","2001-03-01"'));
  assert.ok(!csv.includes("Follow up on Friday"));
  console.log(
    "PASS filtered CSV download, corrections and private note exclusion",
  );
  await page
    .getByLabel("Eligibility", { exact: true })
    .selectOption("incompatible");
  await page.getByLabel("Availability", { exact: true }).selectOption("closed");
  await page
    .getByLabel("Search opportunities")
    .fill("  SALES   pilot Hyderabad ");
  await page.getByText("Showing 1 of 2", { exact: true }).waitFor();
  await page.getByLabel("Availability", { exact: true }).selectOption("active");
  assert.ok(
    await page.getByRole("button", { name: "Export CSV" }).isDisabled(),
  );
  await page.getByText("Showing 0 of 2", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Reset filters" }).click();
  assert.equal(await page.locator("article").count(), 1);
  await page.getByLabel("Availability", { exact: true }).selectOption("all");
  assert.equal(await page.locator("article").count(), 2);
  await page.setViewportSize({ width: 360, height: 700 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page
    .getByLabel("Application stage", { exact: true })
    .selectOption("Applied");
  await worksheet.goto("about:blank");
  await worksheet.goto(root + "review.html#profile");
  worksheet.once("dialog", (d) => d.accept());
  await worksheet.getByRole("button", { name: "Clear saved profile" }).click();
  await applied
    .locator("strong")
    .getByText("No mandatory requirements", { exact: true })
    .waitFor();
  console.log(
    "PASS temporary versus saved corrections, independent closure, and profile-change re-evaluation",
  );
  const profileKeys = await page.evaluate(() => chrome.storage.local.get(null));
  assert.deepEqual(Object.keys(profileKeys), ["pilotDiscovery"]);
  await page.evaluate(() =>
    chrome.runtime.sendMessage({ type: "configure", enable: false }),
  );
  assert.deepEqual(
    await page.evaluate(() => chrome.scripting.getRegisteredContentScripts()),
    [],
  );
  assert.deepEqual(outgoing, []);
  const extSession = await browser.newCDPSession(page);
  await extSession.send("ServiceWorker.enable");
  await extSession.send("ServiceWorker.stopAllWorkers");
  await page.reload();
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Availability", { exact: true }).selectOption("all");
  await page.getByText(/Applied · Closed/).waitFor();
  await browser.close();
  browser = await launch();
  const restored = await browser.browser().newBrowserCDPSession();
  await restored.send("Extensions.loadUnpacked", { path: fixtureExtension });
  const dashboard = browser.pages()[0];
  await dashboard.goto(root + "opportunities.html#list");
  await dashboard.getByText("Filters", { exact: true }).click();
  await dashboard
    .getByLabel("Availability", { exact: true })
    .selectOption("all");
  await dashboard
    .getByLabel("Application stage", { exact: true })
    .selectOption("Applied");
  await dashboard.getByText(/Applied · Closed/).waitFor();
  await dashboard.getByText(/Follow-up · Overdue/).waitFor();
  assert.equal(await badge(dashboard), "1");
  await dashboard.getByText("Track application").click();
  await dashboard
    .getByRole("button", { name: "Clear follow-up", exact: true })
    .click();
  await dashboard.getByText("Set follow-up").waitFor();
  assert.equal(await badge(dashboard), "");
  console.log("PASS toolbar count, alarm refresh, restart and clearing");
  console.log("PASS follow-up scheduling, due filters, restart and clearing");
  await dashboard.getByText("Edit notes").click();
  assert.equal(await dashboard.getByLabel("Private notes").inputValue(), note);
  assert.equal(await dashboard.locator("dialog script").count(), 0);
  await dashboard.getByLabel("Private notes").fill("");
  await dashboard.getByText("Save notes", { exact: true }).click();
  await dashboard.getByText("Add notes").waitFor();
  console.log(
    "PASS private notes, conflicting drafts, browser restart and note removal",
  );
  assert.equal(
    await dashboard.locator("article h2").innerText(),
    "Sales Executive",
  );
  dashboard.once("dialog", (d) => d.accept());
  await dashboard.locator('nav a[href="#settings"]').click();
  await dashboard.getByRole("button", { name: "Clear opportunities" }).click();
  await dashboard.locator('nav a[href="#list"]').click();
  await dashboard.getByText(/No opportunities yet/).waitFor();
  await dashboard
    .getByLabel("Application stage", { exact: true })
    .selectOption("all");
  const manual = await browser.newPage();
  async function evaluatePaste() {
    await manual.goto("about:blank");
    await manual.goto(root + "review.html#paste");
    await manual
      .getByLabel("Listing text")
      .fill("Company: Pilot Works\nPaid internship.");
    await manual.getByLabel("Job title (optional)").fill("Backend Intern");
    await manual
      .getByRole("button", { name: "Review listing", exact: true })
      .click();
    await manual.getByRole("button", { name: "Evaluate listing" }).click();
  }
  await evaluatePaste();
  const address = manual.getByLabel("Original posting URL (optional)");
  const save = manual.getByRole("button", {
    name: "Save to Opportunities",
    exact: true,
  });
  await address.fill("javascript:alert(1)");
  await save.click();
  await manual.getByText(/Enter a complete HTTP/).waitFor();
  assert.equal(await dashboard.locator("article").count(), 0);
  await address.fill("https://example.org/jobs/42?utm_source=test");
  await save.click();
  await manual.getByText("Saved to Opportunities.", { exact: true }).waitFor();
  const saved = dashboard
    .locator("article")
    .filter({ hasText: "Backend Intern" });
  await saved.getByText(/Rank .*Saved/).waitFor();
  await saved.getByText("Track application").click();
  await saved
    .getByLabel("Application status", { exact: true })
    .selectOption("Applied");
  await saved.getByText(/Rank .*Applied/).waitFor();
  await evaluatePaste();
  await address.fill("https://example.org/jobs/42");
  await save.click();
  await manual.getByText("Review saved opportunity").waitFor();
  assert.equal(await dashboard.locator("article").count(), 1);
  await saved.getByText(/Rank .*Applied/).waitFor();
  await evaluatePaste();
  await save.click();
  await manual.getByText("Saved to Opportunities.", { exact: true }).waitFor();
  await dashboard.getByText(/Manual entry/).waitFor();
  await evaluatePaste();
  await save.click();
  await manual.getByText("Review saved opportunity").waitFor();
  assert.equal(await dashboard.locator("article").count(), 2);
  console.log(
    "PASS manual saves with and without URLs, invalid links, duplicate protection and Applied status",
  );
  const unavailable = await browser.newPage();
  await unavailable.addInitScript(() => {
    Object.defineProperty(window, "indexedDB", {
      get() {
        throw new Error("Storage unavailable in this test");
      },
    });
  });
  await unavailable.goto(root + "opportunities.html#list");
  await unavailable.getByText(/Opportunities could not be read/).waitFor();
  console.log(
    "PASS disable, browser restart, status retention and clearing saved opportunities",
  );
  const pilotTab = await browser.newPage();
  await pilotTab.goto(url);
  await pilotTab.bringToFront();
  await dashboard.evaluate(() =>
    chrome.runtime.sendMessage({ type: "configure", enable: true }),
  );
  await dashboard.getByRole("heading", { name: "Sales Executive" }).waitFor();
  const sourceSession = await browser.newCDPSession(pilotTab);
  const exceptions = [];
  sourceSession.on("Runtime.exceptionThrown", ({ exceptionDetails }) =>
    exceptions.push(
      exceptionDetails.exception?.description ?? exceptionDetails.text,
    ),
  );
  await sourceSession.send("Runtime.enable");
  async function workerId() {
    const { targetInfos } = await restored.send("Target.getTargets");
    return targetInfos.find(
      (t) => t.type === "service_worker" && t.url === root + "worker.js",
    )?.targetId;
  }
  const before = await workerId();
  assert.ok(before);
  await dashboard.evaluate(() => {
    setTimeout(() => chrome.runtime.reload(), 50);
  });
  let after;
  for (let i = 0; i < 100; i++) {
    await new Promise((resolve) => setTimeout(resolve, 100));
    after = await workerId();
    if (after !== before) break;
  }
  assert.notEqual(after, before);
  await pilotTab.bringToFront();
  await pilotTab.evaluate(
    () => (document.querySelector("[data-job-id]").dataset.closed = "false"),
  );
  // Let the invalidated collector's debounce expire before checking for exceptions.
  await pilotTab.waitForTimeout(500);
  assert.deepEqual(exceptions, []);
  console.log("PASS stale pilot observer after extension reload");
} finally {
  await browser?.close();
  if (server) await new Promise((ok) => server.close(ok));
  await rm(fixtureExtension, { recursive: true, force: true });
  await rm(profileDir, { recursive: true, force: true, maxRetries: 3 });
}
