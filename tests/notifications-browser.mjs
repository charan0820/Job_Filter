import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const temp = await mkdtemp(join(tmpdir(), "job-lens-reminder-"));
let browser;
try {
  await cp("dist", temp, { recursive: true });
  const path = join(temp, "manifest.json"),
    m = JSON.parse(await readFile(path, "utf8"));
  assert.deepEqual(m.optional_permissions, ["notifications"]);
  m.permissions.push("notifications");
  delete m.optional_permissions;
  await writeFile(path, JSON.stringify(m));
  browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--enable-unsafe-extension-debugging"],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", { path: temp });
  const p = browser.pages()[0];
  await p.goto("chrome-extension://" + id + "/review.html#paste");
  const result = await p.evaluate(async () => {
    const day = new Date(),
      today = [
        day.getFullYear(),
        String(day.getMonth() + 1).padStart(2, "0"),
        String(day.getDate()).padStart(2, "0"),
      ].join("-");
    const job = await chrome.runtime.sendMessage({
      type: "save-listing",
      capture: {
        source: "manual_text",
        values: { title: "Reminder fixture" },
        evidence: [],
      },
      corrections: {},
    });
    await chrome.storage.local.set({
      desktopReminders: true,
      reminderDefaults: {
        deadline: [1440],
        interview: [1440, 60],
        followUp: [1440],
      },
    });
    return chrome.runtime.sendMessage({
      type: "edit-opportunity",
      action: "followUp",
      id: job.id,
      original: "",
      value: today,
    });
  });
  assert.ok(result?.ok, JSON.stringify(result));
  await p.waitForFunction(
    async () =>
      Object.hasOwn(await chrome.notifications.getAll(), "job-lens-agenda"),
    undefined,
    { timeout: 5000 },
  );
  await p.evaluate(() => chrome.notifications.clear("job-lens-agenda"));
  console.log("PASS Chrome registered the opt-in reminder notification");
} finally {
  await browser?.close();
  await rm(temp, { recursive: true, force: true, maxRetries: 3 });
}
