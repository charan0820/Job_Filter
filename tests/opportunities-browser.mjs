import assert from "node:assert/strict";
import { resolve, join } from "node:path";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
import { startPilot } from "../scripts/pilot.mjs";
const server = await startPilot();
let browser;
const fixtureExtension = await mkdtemp(join(tmpdir(), "job-lens-test-"));
try {
  browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: [
      "--enable-unsafe-extension-debugging",
      "--extension-install-auto-confirm-for-tests=accept",
    ],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  const cdp = await browser.browser().newBrowserCDPSession();
  // Headless Chrome cannot approve its native optional-origin prompt.
  // Grant only the local fixture in this disposable copy of the built package.
  await cp(resolve("dist"), fixtureExtension, { recursive: true });
  const manifestPath = join(fixtureExtension, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  assert.deepEqual(manifest.optional_host_permissions, ["http://127.0.0.1/*"]);
  manifest.host_permissions = manifest.optional_host_permissions;
  delete manifest.optional_host_permissions;
  await writeFile(manifestPath, JSON.stringify(manifest));
  const { id } = await cdp.send("Extensions.loadUnpacked", {
    path: fixtureExtension,
  });
  const root = "chrome-extension://" + id + "/",
    url = "http://127.0.0.1:41739/job-lens-pilot/jobs";
  const page = browser.pages()[0];
  await page.goto(root + "review.html");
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
  await page.goto(root + "opportunities.html");
  await page
    .getByRole("heading", { name: "Backend Engineer", exact: true })
    .waitFor();
  await page
    .getByRole("heading", { name: "Sales Executive", exact: true })
    .waitFor();
  assert.equal(await page.locator("article").count(), 2);
  await page.goto(root + "review.html#profile");
  await page.getByRole("button", { name: "Load demo values" }).click();
  await page.getByRole("button", { name: "Save profile" }).click();
  await source.goto(url + "/backend");
  await source.bringToFront();
  await page.goto(root + "opportunities.html");
  await page.getByText("Meets requirements", { exact: true }).last().waitFor();
  assert.equal(
    await page.locator("article h2").first().innerText(),
    "Backend Engineer",
  );
  await page.locator("article").first().getByText("Why this rank").click();
  await page.getByText("Technical skills matched · 2").waitFor();
  await page.getByLabel("Show", { exact: true }).selectOption("incompatible");
  assert.equal(await page.locator("article h2").innerText(), "Sales Executive");
  console.log(
    "PASS granted pilot discovery persists two distinct result cards",
  );
} finally {
  await browser?.close();
  await new Promise((ok) => server.close(ok));
  await rm(fixtureExtension, { recursive: true, force: true });
}
