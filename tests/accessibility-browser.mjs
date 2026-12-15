import assert from "node:assert/strict";
import { chromium } from "playwright";
import { resolve } from "node:path";
import axe from "axe-core";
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
    p = browser.pages()[0],
    issues = new Set();
  await p.goto(root + "review.html#paste");
  await p.evaluate(() =>
    chrome.runtime.sendMessage({
      type: "save-listing",
      capture: {
        source: "manual_text",
        values: {
          title: "Data Analyst Associate",
          employer: "Hitachi",
          location: "Bengaluru",
          employment: "Full-time",
          workMode: "Hybrid",
          compensation: "INR 6–8 LPA",
        },
        evidence: [],
      },
      corrections: {},
      url: "https://example.org/job",
    }),
  );
  for (const scheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
    for (const path of [
      "popup.html",
      "panel.html",
      "review.html#setup",
      "review.html#profile",
      "review.html#sample",
      "opportunities.html",
      "opportunities.html#list",
      "opportunities.html#board",
      "opportunities.html#settings",
    ]) {
      await p.goto("about:blank");
      await p.setViewportSize({
        width: path.startsWith("popup") ? 376 : scheme === "dark" ? 320 : 1200,
        height: 800,
      });
      await p.goto(root + path);
      await p.locator("h1").waitFor();
      await p.waitForTimeout(170);
      await p.evaluate(axe.source);
      async function audit(surface) {
        const result = await p.evaluate(async () => {
          const report = await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
            },
          });
          return {
            overflow: document.documentElement.scrollWidth - innerWidth,
            fail: report.violations.map((v) => [
              v.id,
              v.nodes[0].target,
              v.nodes[0].failureSummary,
            ]),
          };
        });
        if (result.overflow > 1)
          issues.add(surface + " overflow " + result.overflow);
        for (const issue of result.fail)
          issues.add(surface + " " + JSON.stringify(issue));
      }
      await audit(path);
      const tree = await p.locator("body").ariaSnapshot();
      assert.match(tree, /heading /);
      if (path.endsWith("#list"))
        assert.match(tree, /button "Application details"/);
      if (path.endsWith("#list")) {
        await p.getByRole("button", { name: "Application details" }).click();
        await p.locator(".job-pane").waitFor();
        await audit("details");
        await p.keyboard.press("Escape");
        await p.locator(".job-pane").waitFor({ state: "hidden" });
        assert.equal(
          await p.evaluate(() => document.activeElement.textContent),
          "Application details",
        );
      }
    }
    console.log("Completed " + scheme + " theme");
  }
  await p.emulateMedia({ forcedColors: "active", reducedMotion: "reduce" });
  for (const width of [640, 320]) {
    await p.setViewportSize({ width, height: 600 });
    await p.goto(root + "opportunities.html#list");
    await p.getByRole("button", { name: "Application details" }).waitFor();
    await p.getByRole("button", { name: "Menu", exact: true }).click();
    await p.getByRole("link", { name: "Applications", exact: true }).click();
    await p.getByLabel("Move Data Analyst Associate").waitFor();
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  console.log("PASS forced colors and 200% / 400% equivalent reflow widths");
  for (const issue of issues) console.log(issue);
  assert.equal(issues.size, 0);
} finally {
  await browser.close();
}
