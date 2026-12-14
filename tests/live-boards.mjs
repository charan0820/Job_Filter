import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdtemp, readFile, writeFile, cp, rm } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const sites = [
  ["Unstop", "https://unstop.com/jobs", 'a[href*="/jobs/"]'],
  ["Indeed", "https://in.indeed.com/jobs?q=data+analyst", "a[data-jk]"],
  ["Indeed", "https://www.indeed.com/jobs?q=data+analyst", "a[data-jk]"],
  [
    "Naukri",
    "https://www.naukri.com/software-engineer-jobs",
    'a[href*="/job-listings-"]',
  ],
  [
    "LinkedIn",
    "https://in.linkedin.com/jobs/software-engineering-jobs",
    'a[href*="/jobs/view/"]',
  ],
  [
    "Internshala",
    "https://internshala.com/internships/",
    'a[href*="/internship/detail/"]',
  ],
];
const temp = await mkdtemp(join(tmpdir(), "job-lens-live-"));
let browser;
try {
  await cp(resolve("dist"), temp, { recursive: true });
  const file = join(temp, "manifest.json");
  const manifest = JSON.parse(await readFile(file, "utf8"));
  // Supply site access in the disposable build in place of Chrome's native prompt.
  manifest.host_permissions = manifest.optional_host_permissions.filter((x) =>
    /(?:linkedin|internshala|naukri|indeed|unstop)\.com\//.test(x),
  );
  manifest.optional_host_permissions =
    manifest.optional_host_permissions.filter(
      (x) => !manifest.host_permissions.includes(x),
    );
  await writeFile(file, JSON.stringify(manifest));
  browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: !process.argv.includes("--headed"),
    args: ["--enable-unsafe-extension-debugging"],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", { path: temp });
  const control = browser.pages()[0];
  await control.goto("chrome-extension://" + id + "/review.html#profile");
  await control.getByLabel("Target roles priority").selectOption("required");
  await control
    .getByLabel("Target roles (comma-separated)")
    .fill("Lunar cartographer");
  await control
    .getByRole("button", { name: "Save profile", exact: true })
    .click();
  for (const [name, index, selector] of sites) {
    if (
      process.argv.includes("--indeed-india-only") &&
      !index.startsWith("https://in.indeed.com/")
    )
      continue;
    if (
      process.argv.includes("--indeed-us-only") &&
      !index.startsWith("https://www.indeed.com/")
    )
      continue;
    if (process.argv.includes("--unstop-only") && name !== "Unstop") continue;
    if (process.argv.includes("--indeed-only") && name !== "Indeed") continue;
    if (process.argv.includes("--internshala-only") && name !== "Internshala")
      continue;
    if (process.argv.includes("--naukri-only") && name !== "Naukri") continue;
    const page = await browser.newPage();
    try {
      const links = process.argv
        .slice(2)
        .filter((arg) => !arg.startsWith("--"))
        .filter((raw) => new URL(raw).origin === new URL(index).origin);
      const usePanel = name === "Indeed" && !links.length;
      if (!links.length) {
        const response = await page.goto(index, {
          waitUntil: "domcontentloaded",
          timeout: 40000,
        });
        console.log(name, "index", response.status(), await page.title());
        assert.ok(response.ok(), "Board returned HTTP " + response.status());
        const link = page.locator(selector).first();
        await link.waitFor({ state: "attached", timeout: 12000 });
        if (usePanel) {
          const postings = await page.locator(selector).evaluateAll((nodes) => {
            const byTitle = new Map();
            for (const node of nodes) {
              const title = node.innerText.trim().toLowerCase();
              const key = node.dataset.jk;
              if (title && !byTitle.has(title) && /^[a-f0-9]{16}$/i.test(key))
                byTitle.set(title, location.origin + "/viewjob?jk=" + key);
              if (byTitle.size === 2) break;
            }
            return [...byTitle.values()];
          });
          links.push(...postings);
        } else {
          links.push(
            ...(await page
              .locator(selector)
              .evaluateAll((nodes) =>
                [...new Set(nodes.map((n) => n.href.split("?")[0]))].slice(
                  0,
                  2,
                ),
              )),
          );
        }
      }
      assert.equal(
        new Set(links).size,
        2,
        "Expected two distinct posting URLs",
      );
      for (const url of links) {
        if (usePanel) {
          const key = new URL(url).searchParams.get("jk");
          const card = page.locator('a[data-jk="' + key + '"]').first();
          const title = (await card.innerText()).trim();
          await card.click();
          await page.waitForURL(
            (u) =>
              u.searchParams.get("vjk") === key ||
              u.searchParams.get("jk") === key,
            { timeout: 12000, waitUntil: "commit" },
          );
          await page.waitForFunction(
            (title) =>
              Array.from(
                document.querySelectorAll(
                  "[data-testid='vj-job-title'],[data-testid='jobsearch-JobInfoHeader-title'],.jobsearch-JobInfoHeader-title",
                ),
              ).some(
                (node) =>
                  node.checkVisibility() &&
                  node.innerText.toLowerCase().includes(title.toLowerCase()),
              ),
            title,
            { timeout: 10000 },
          );
          console.log(name, "selected", title, url);
        } else {
          const res = await page.goto(url, {
            waitUntil: "domcontentloaded",
            timeout: 40000,
          });
          console.log(name, res.status(), page.url(), await page.title());
          assert.ok(res.ok());
        }
        await page.bringToFront();
        const current = page.url();
        async function waitBadge(expected) {
          const until = Date.now() + 15000;
          let state;
          do {
            state = await control.evaluate(async (current) => {
              const tab = (await chrome.tabs.query({})).find(
                (t) => t.url === current,
              );
              if (!tab) return {};
              const details = { tabId: tab.id };
              return {
                badge: await chrome.action.getBadgeText(details),
                title: await chrome.action.getTitle(details),
              };
            }, current);
            if (
              /^Job Lens · /.test(state.title) &&
              expected.some((badge) => {
                const verdict = {
                  Fit: "Meets requirements",
                  Miss: "Incompatible",
                  Check: "Needs verification",
                  Setup: "No mandatory requirements",
                }[badge];
                return (
                  state.title.includes(" · " + verdict) &&
                  (state.title.startsWith("Job Lens · Urgent · ")
                    ? state.badge === "Risk"
                    : state.badge === badge)
                );
              })
            )
              return state;
            await new Promise((resolve) => setTimeout(resolve, 150));
          } while (Date.now() < until);
          throw Error(
            "Expected " +
              expected.join("/") +
              ", observed " +
              JSON.stringify(state) +
              ", page " +
              (await page.evaluate(() =>
                JSON.stringify({
                  ready: document.readyState,
                  visible: document.visibilityState,
                  heading: document.querySelector("h1")?.textContent?.trim(),
                  detail: !!document.querySelector("#tab-detail"),
                }),
              )),
          );
        }
        const setRole = (role) =>
          control.evaluate(async (role) => {
            const { profile } = await chrome.storage.local.get("profile");
            await chrome.storage.local.set({
              profile: { ...profile, target: [role] },
            });
          }, role);
        await setRole("Lunar cartographer");
        await waitBadge(["Miss", "Check"]);
        const fullHeading = (
          name === "LinkedIn" && (await page.title()).endsWith(" | LinkedIn")
            ? (await page.title()).split(" | ")[0]
            : await page
                .locator(
                  name === "Indeed"
                    ? "[data-testid='vj-job-title']:visible,.jobsearch-JobInfoHeader-title:visible,[data-testid='jobsearch-JobInfoHeader-title']:visible"
                    : "h1:visible",
                )
                .first()
                .innerText()
        )
          .trim()
          .replace(/\s+/g, " ");
        const heading = fullHeading.split(/[,;]/)[0];
        console.log(name, "matching heading", heading);
        await setRole(heading);
        await waitBadge(["Fit"]);
        console.log("PASS", name, "unrelated and matching target roles");
        {
          const popup = await browser.newPage();
          try {
            await page.bringToFront();
            await popup.goto("chrome-extension://" + id + "/popup.html");
            const save = popup.getByRole("button", {
              name: "Save current match",
              exact: true,
            });
            await save.evaluate((button) => button.click());
            await popup
              .getByText("Saved to Opportunities.", { exact: true })
              .waitFor();
            await save.evaluate((button) => button.click());
            await popup
              .getByText("Already saved in Opportunities.", { exact: true })
              .waitFor();
            const expected = new URL(url);
            if (name === "LinkedIn") {
              const jobId = expected.pathname.match(/(\d+)\/?$/)?.[1];
              assert.ok(jobId, "LinkedIn posting ID");
              expected.hostname = "www.linkedin.com";
              expected.pathname = "/jobs/view/" + jobId + "/";
            }
            if (name !== "Indeed") expected.search = "";
            const records = await control.evaluate(async (href) => {
              const db = await new Promise((resolve, reject) => {
                const req = indexedDB.open("job-lens-opportunities");
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
              });
              try {
                return await new Promise((resolve, reject) => {
                  const req = db
                    .transaction("jobs")
                    .objectStore("jobs")
                    .index("url")
                    .getAll(href);
                  req.onsuccess = () => resolve(req.result);
                  req.onerror = () => reject(req.error);
                });
              } finally {
                db.close();
              }
            }, expected.href);
            assert.equal(
              records.length,
              1,
              "One saved record at the original posting URL",
            );
            const record = records[0];
            assert.equal(record.evaluation.verdict, "meets_requirements");
            const fields = record.capture.values;
            assert.ok(
              fields.title.toLowerCase().includes(heading.toLowerCase()),
            );
            const normalize = (s) =>
              s.replace(/\s+/g, " ").trim().toLowerCase();
            if (name === "Indeed")
              assert.equal(normalize(fields.title), normalize(fullHeading));
            const visible = normalize(await page.locator("body").innerText());
            for (const key of ["employer", "location"])
              if (fields[key])
                assert.ok(
                  visible.includes(normalize(fields[key])),
                  key + " must match visible listing text",
                );
            console.log(
              "Verified record",
              expected.href,
              "fields",
              Object.keys(fields).join(","),
            );
            console.log(
              "PASS",
              name,
              "saved current posting and recognized repeat save",
            );
          } finally {
            await popup.close();
          }
        }
        if (name === "Naukri") {
          const header = await page
            .locator('[class*="styles_jhc__exp__"]:visible')
            .first()
            .innerText();
          const range = /^(\d+)\s*[-–]\s*(\d+)\s*years?$/i.exec(header.trim());
          if (range) {
            const configure = (mode) =>
              control.evaluate(async (mode) => {
                const { profile } = await chrome.storage.local.get("profile");
                await chrome.storage.local.set({
                  profile: {
                    ...profile,
                    experienceYears: 0,
                    modes: {
                      ...profile.modes,
                      target: mode === "restore" ? "required" : "ignored",
                      experience: mode === "required" ? "required" : "ignored",
                    },
                  },
                });
              }, mode);
            await configure("ignored");
            await waitBadge(["Setup"]);
            await configure("required");
            try {
              const expected =
                Number(range[1]) > 0 ? ["Miss", "Check"] : ["Fit", "Check"];
              const state = await waitBadge(expected);
              console.log(name, "zero years against", header, state);
            } finally {
              await configure("restore");
            }
          }
        }
      }
    } catch (e) {
      console.error("FAIL", name, String(e), page.url().split(/[?#]/)[0]);
      process.exitCode = 1;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser?.close();
  await rm(temp, { recursive: true, force: true });
}
