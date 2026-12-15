import assert from "node:assert/strict";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright";
const temp = await mkdtemp(join(tmpdir(), "job-lens-feed-"));
let browser;
try {
  await cp(resolve("dist"), temp, { recursive: true });
  const path = join(temp, "manifest.json");
  const manifest = JSON.parse(await readFile(path, "utf8"));
  assert.ok(!manifest.host_permissions);
  assert.ok(
    manifest.optional_host_permissions.includes("https://remoteok.com/*"),
  );
  // Headless Chromium cannot approve Chrome's native site prompt.
  manifest.host_permissions = [
    "https://remoteok.com/*",
    "https://api.lever.co/*",
    "https://www.linkedin.com/*",
    "https://internshala.com/*",
    "https://www.naukri.com/*",
    "https://unstop.com/*",
    "https://in.indeed.com/*",
    "https://www.indeed.com/*",
  ];
  manifest.optional_host_permissions = ["http://127.0.0.1/*"];
  await writeFile(path, JSON.stringify(manifest));
  browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--enable-unsafe-extension-debugging"],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  browser.setDefaultTimeout(12000);
  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", { path: temp });
  // Reload the production manifest. Chrome retains the fixture's initial
  // grants, but now treats them as optional, so real revocation is testable.
  await cp(resolve("dist/manifest.json"), path);
  await cdp.send("Extensions.loadUnpacked", { path: temp });
  const page = browser.pages()[0];
  await page.goto("chrome-extension://" + id + "/opportunities.html#list");
  const config = (enable) =>
    page.evaluate(
      (enable) =>
        chrome.runtime.sendMessage({ type: "configure-remote", enable }),
      enable,
    );
  const feed = await browser.newPage();
  let title = "Backend Engineer";
  const api = "https://remoteok.com/api";
  await feed.route("https://remoteok.com/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify([
        { legal: "test" },
        {
          position: title,
          company: "Test",
          url: "https://remoteok.com/remote-jobs/engineer-123",
        },
      ]),
    }),
  );
  await feed.goto(api);
  await page.getByText("Showing 0 of 0").waitFor();
  assert.deepEqual(
    await page.evaluate(() => chrome.scripting.getRegisteredContentScripts()),
    [],
  );
  const enabled = await page.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url });
    return chrome.runtime.sendMessage({
      type: "configure-remote",
      enable: true,
      tabId: tab.id,
      page: url,
    });
  }, api);
  assert.equal(enabled.ok, true, enabled.error);
  await page.getByRole("heading", { name: title }).waitFor();
  title = "Filtered Engineer";
  await feed.goto(api + "?tag=python");
  await page.getByRole("heading", { name: title }).waitFor();
  const record = page.locator("article").first();
  const key = await record.getAttribute("data-id");
  assert.equal(key, "remoteok|id:123");
  for (const [action, value] of [
    ["status", "Applied"],
    ["notes", "Keep my note"],
  ]) {
    const result = await page.evaluate(
      ({ action, value, key }) =>
        chrome.runtime.sendMessage({
          type: "edit-opportunity",
          action,
          id: key,
          value,
          original: action === "status" ? "Discovered" : "",
        }),
      { action, value, key },
    );
    assert.equal(result.ok, true, result.error);
  }
  title = "Updated Engineer";
  await feed.reload();
  await page.getByRole("heading", { name: title }).waitFor();
  await page.getByText("Showing 1 of 1").waitFor();
  await record
    .getByText(/Applied/)
    .first()
    .waitFor();
  await record.getByText("Edit notes").waitFor();
  title = "Unexpected job";
  await feed.goto(api + "?private=1");
  await feed.goto("https://remoteok.com/account");
  assert.equal((await config(false)).ok, true);
  assert.deepEqual(
    await page.evaluate(() => chrome.scripting.getRegisteredContentScripts()),
    [],
  );
  await feed.goto(api);
  await page.reload();
  await page.getByRole("heading", { name: "Updated Engineer" }).waitFor();
  console.log(
    "PASS opt-in feed capture, filtered route, stable ID, status, notes, restricted pages and disable",
  );
  const lever = (slug) =>
    "https://api.lever.co/v0/postings/" + slug + "?mode=json";
  const configureLever = (enable) =>
    page.evaluate(
      (enable) =>
        chrome.runtime.sendMessage({ type: "configure-lever", enable }),
      enable,
    );
  const uuid = "12345678-abcd-1234-1234-0123456789ab";
  const hosted = "https://jobs.lever.co/fampay/" + uuid;
  await feed.route("https://api.lever.co/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify([
        {
          id: uuid,
          text: "Design Intern",
          hostedUrl: hosted,
          applyUrl: hosted + "/apply",
          categories: { location: "Bengaluru", commitment: "Full Time" },
        },
      ]),
    }),
  );
  await feed.goto(lever("fampay"));
  const once = await page.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url });
    return chrome.runtime.sendMessage({
      type: "check-lever",
      tabId: tab.id,
      page: url,
    });
  }, lever("fampay"));
  assert.equal(once.ok, true, once.error);
  await page.getByRole("heading", { name: "Design Intern" }).waitFor();
  assert.equal(
    await page.getByText("Open application").getAttribute("href"),
    hosted + "/apply",
  );
  assert.deepEqual(
    await page.evaluate(() => chrome.scripting.getRegisteredContentScripts()),
    [],
  );
  assert.equal((await configureLever(true)).ok, true);
  const registered = await page.evaluate(() =>
    chrome.scripting.getRegisteredContentScripts({
      ids: ["lever-employer-feed"],
    }),
  );
  assert.equal(registered[0].matches.length, 8);
  assert.ok(registered[0].matches.every((url) => !url.includes("paytm")));
  await feed.reload();
  await page.waitForFunction(
    async () => !!(await chrome.storage.local.get("leverResult")).leverResult,
  );
  await page.getByText("Showing 2 of 2").waitFor();
  assert.equal((await configureLever(false)).ok, true);
  console.log(
    "PASS Lever one-time import, original application link, opt-in and repeat visit",
  );
  if (process.argv.includes("--live")) {
    assert.equal((await config(true)).ok, true);
    await feed.unrouteAll();
    await feed.goto(api, { timeout: 30000 });
    await page.waitForFunction(
      () =>
        document.querySelectorAll("article[data-id^='remoteok']").length > 1,
      null,
      { timeout: 30000 },
    );
    const expected = await feed.evaluate(() =>
      JSON.parse(document.querySelector("pre").textContent)
        .filter((x) => x.position && x.url)
        .slice(0, 100)
        .map((x) => String(x.id)),
    );
    const saved = await page
      .locator("article")
      .evaluateAll((rows) => rows.map((r) => r.dataset.id.split(":").at(-1)));
    const missing = expected.filter((id) => !saved.includes(id));
    if (missing.length)
      console.log(
        "Missing",
        await feed.evaluate(
          (ids) =>
            JSON.parse(document.querySelector("pre").textContent)
              .filter((x) => ids.includes(String(x.id)))
              .map((x) => [x.url, x.position, x.description?.length]),
          missing,
        ),
      );
    assert.deepEqual(missing, []);
    console.log(
      "PASS live discovery",
      (await page.locator("article[data-id^='remoteok']").count()) - 1,
      "Remote OK jobs",
    );
    assert.equal((await configureLever(true)).ok, true);
    for (const slug of [
      "fampay",
      "meesho",
      "cred",
      "Wayground",
      "hevodata",
      "merklescience",
      "weekdayworks",
      "drivetrain",
      "paytm:0",
      "paytm:100",
    ]) {
      const [board, skip] = slug.split(":");
      const address = lever(board) + (skip ? "&limit=100&skip=" + skip : "");
      await feed.goto(address, { timeout: 30000 });
      if (skip) {
        const imported = await page.evaluate(async (url) => {
          const [tab] = await chrome.tabs.query({ url });
          return chrome.runtime.sendMessage({
            type: "check-lever",
            tabId: tab.id,
            page: url,
          });
        }, address);
        assert.equal(imported.ok, true, imported.error);
      }
      const links = await feed.evaluate(() =>
        JSON.parse(document.querySelector("pre").textContent)
          .slice(0, 100)
          .map((j) => j.hostedUrl),
      );
      assert.ok(links.length);
      await page.waitForFunction(
        (expected) => {
          const urls = new Set([...document.links].map((a) => a.href));
          return expected.every((u) => urls.has(u));
        },
        links,
        { timeout: 25000 },
      );
      console.log("PASS live", slug, links.length, "original postings");
    }
  }
  for (const [origin, enable, script] of [
    ["https://remoteok.com/*", config, "remote-ok-feed"],
    ["https://api.lever.co/*", configureLever, "lever-employer-feed"],
  ]) {
    assert.equal((await enable(true)).ok, true);
    assert.equal(
      await page.evaluate(
        (origin) => chrome.permissions.remove({ origins: [origin] }),
        origin,
      ),
      true,
    );
    const until = Date.now() + 5000;
    while (
      await page.evaluate(
        async (script) =>
          (
            await chrome.scripting.getRegisteredContentScripts({
              ids: [script],
            })
          ).length,
        script,
      )
    ) {
      assert.ok(Date.now() < until, "Feed listener remained after revocation");
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.match((await enable(true)).error, /Allow .* access first/);
    console.log("PASS revoked", origin, "and blocked feed re-enable");
  }
  await page.goto("chrome-extension://" + id + "/review.html#profile");
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  await page
    .getByLabel("Internship duration priority")
    .selectOption("required");
  await page.getByLabel("Longest internship you can commit to").fill("4");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  for (const [url, selector] of [
    ["https://www.indeed.com/jobs?q=software", "jobDescriptionText"],
    ["https://unstop.com/internships/software-intern-456", "tab-detail"],
    [
      "https://in.indeed.com/jobs?q=software&vjk=0123456789abcdef",
      "jobDescriptionText",
    ],
    ["https://www.linkedin.com/jobs/view/123/", "active-description"],
    [
      "https://www.linkedin.com/jobs/search/?currentJobId=456",
      "active-description",
    ],
    [
      "https://www.naukri.com/job-listings-software-intern-123456",
      "naukri-detail",
    ],
    [
      "https://internshala.com/internship/detail/test-internship",
      "internship_details",
    ],
  ]) {
    const board = await browser.newPage();
    await board.route(url, (route) =>
      route.fulfill({
        contentType: "text/html",
        body:
          selector === "active-description"
            ? '<title>Software internship | Example | LinkedIn</title><main><section><a href="/company/example/">Example</a><h1>Software internship</h1><a href="/">Full-time</a></section><section><header><h2>About the job</h2></header><div id="active-description">Join the team for a software internship.<br>Duration: 6 months</div></section><section><h2>More jobs</h2>Duration: 12 months</section></main>'
            : selector === "jobDescriptionText"
              ? '<main><aside>Other role: Duration: 12 months</aside><section><h2 class="jobsearch-JobInfoHeader-title">Software internship</h2><div id="jobDescriptionText">Duration: 6 months</div></section></main>'
              : '<main><h1>Software internship</h1><div class="' +
                (selector === "naukri-detail"
                  ? "styles_JDC__dang-inner-html__test"
                  : "") +
                '" id="' +
                selector +
                '">Duration: 6 months</div></main>',
      }),
    );
    await board.goto(url);
    await board.bringToFront();
    const tabId = await page.evaluate(
      async (url) => (await chrome.tabs.query({ url }))[0].id,
      url,
    );
    async function badge(expected) {
      const until = Date.now() + 10000;
      while (
        (await page.evaluate(
          (id) => chrome.action.getBadgeText({ tabId: id }),
          tabId,
        )) !== expected
      ) {
        assert.ok(Date.now() < until, "Expected " + expected + " on " + url);
        await new Promise((r) => setTimeout(r, 100));
      }
    }
    if (url.startsWith("https://www.indeed.com/")) {
      await badge("…");
      await board.evaluate(() =>
        history.pushState({}, "", "?q=software&vjk=0123456789abcdef"),
      );
    }
    await badge("Miss");
    const popup = await browser.newPage();
    await board.bringToFront();
    const openPopup = async () => {
      await popup.goto("chrome-extension://" + id + "/popup.html");
      await popup
        .getByRole("button", { name: "Save current match", exact: true })
        .waitFor();
    };
    await openPopup();
    await board
      .locator("#" + selector)
      .evaluate(
        (n) =>
          (n.innerText =
            "Job title: Software internship\nJoin the team for a software internship.\nDuration: 3 months"),
      );
    await badge("Fit");
    const save = popup.getByRole("button", {
      name: "Save current match",
      exact: true,
    });
    // Invoke the popup control without activating the test harness tab.
    await save.evaluate((button) => button.click());
    await popup.getByText(/The listing changed/).waitFor();
    await openPopup();
    await save.evaluate((button) => button.click());
    await popup.getByText("Saved to Opportunities.", { exact: true }).waitFor();
    await save.evaluate((button) => button.click());
    await popup
      .getByText("Already saved in Opportunities.", { exact: true })
      .waitFor();
    const posting =
      selector === "jobDescriptionText"
        ? new URL(url).origin + "/viewjob?jk=0123456789abcdef"
        : url.includes("currentJobId=456")
          ? "https://www.linkedin.com/jobs/view/456/"
          : url;
    const records = await page.evaluate(async (posting) => {
      const db = await new Promise((res, rej) => {
        const req = indexedDB.open("job-lens-opportunities");
        req.onsuccess = () => res(req.result);
        req.onerror = () => rej(req.error);
      });
      try {
        return await new Promise((res, rej) => {
          const req = db
            .transaction("jobs")
            .objectStore("jobs")
            .index("url")
            .getAll(posting);
          req.onsuccess = () => res(req.result);
          req.onerror = () => rej(req.error);
        });
      } finally {
        db.close();
      }
    }, posting);
    assert.equal(records.length, 1);
    assert.equal(records[0].capture.source, "page_card");
    if (url.includes("/jobs/view/123/"))
      assert.equal(records[0].capture.values.employment, "Full-time");
    if (selector === "jobDescriptionText")
      assert.equal(records[0].capture.values.title, "Software internship");
    assert.match(records[0].capture.values.description, /Duration: 3 months/);
    if (selector === "jobDescriptionText") {
      await board.evaluate(() =>
        history.pushState({}, "", "?q=software&vjk=fedcba9876543210"),
      );
      await save.evaluate((button) => button.click());
      await popup.getByText(/The listing changed/).waitFor();
    }
    await board.locator("#" + selector).evaluate((n) => n.remove());
    await badge("…");
    if (!url.includes("/jobs/view/123/")) {
      const origin = new URL(url).origin + "/*";
      assert.equal(
        await page.evaluate(async (origin) => {
          const access = { origins: [origin] };
          return (
            (await chrome.permissions.contains(access)) &&
            (await chrome.permissions.remove(access)) &&
            !(await chrome.permissions.contains(access))
          );
        }, origin),
        true,
      );
      await save.evaluate((button) => button.click());
      await popup
        .getByText(/Enable screening on the active job page/)
        .waitFor();
      const deadline = Date.now() + 5000;
      while (
        await page.evaluate(
          async (id) =>
            (await chrome.action.getBadgeText({ tabId: id })) !==
            (await chrome.action.getBadgeText({})),
          tabId,
        )
      ) {
        assert.ok(
          Date.now() < deadline,
          "Stale toolbar badge after revocation on " + origin,
        );
        await new Promise((r) => setTimeout(r, 100));
      }
      console.log("PASS revoked", origin, "and rejected stale save");
    }
    await popup.close();
    await board.evaluate(() => history.pushState({}, "", "/"));
    await page.waitForFunction(
      async (tabId) =>
        (await chrome.action.getBadgeText({ tabId })) ===
        (await chrome.action.getBadgeText({})),
      tabId,
    );
    await board.close();
  }
  console.log(
    "PASS automatic verdicts, save current match, stale panel rejection and duplicate saves on five boards",
  );
} finally {
  await browser?.close();
  await rm(temp, { recursive: true, force: true });
}
