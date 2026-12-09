import { chromium } from "playwright";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const browser = await chromium.launchPersistentContext("", {
  channel: "chromium",
  headless: true,
  args: ["--enable-unsafe-extension-debugging"],
  ignoreDefaultArgs: ["--disable-extensions"],
});
try {
  browser.setDefaultTimeout(10000);
  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", {
    path: resolve("dist"),
  });
  const root = "chrome-extension://" + id + "/";
  const page = browser.pages()[0];
  const requests = [];
  browser.on("request", (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  await page.goto(root + "review.html#import");
  const input = page.getByLabel("Listing text");
  await input.evaluate((node) => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      '<ul><li><a href="https://www.linkedin.com/jobs/view/engineer-12345/?trackingId=private">Backend Engineer</a><p>Company: Test Works</p><img src="https://example.org/tracker"></li><li><a href="https://www.naukri.com/job-listings-analyst-123456?track=1">Analyst</a></li><li><a href="https://internshala.com/internship/detail/role-abc">Design Internship</a><p>Stipend: ₹20,000/month</p></li></ul>',
    );
    node.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }),
    );
  });
  assert.ok(!(await input.inputValue()).includes("trackingId"));
  assert.match(await input.inputValue(), /\nCompany: Test Works/);
  await page.getByText("Preview listings").click();
  await page.getByText("3 listings to review").waitFor();
  await page.getByLabel("Select all").check();
  await page.getByLabel("Analyst").uncheck();
  await page.getByText("Save selected to Opportunities").click();
  await page.getByText("2 saved · 0 already tracked.").waitFor();
  await page.getByText("Preview listings").click();
  await page.getByLabel("Backend Engineer · Test Works").check();
  await page.getByText("Save selected to Opportunities").click();
  await page.getByText("0 saved · 1 already tracked.").waitFor();
  await page.getByText("Open Opportunities").click();
  await page.getByText("Showing 2 of 2").waitFor();
  assert.deepEqual(requests, []);
  console.log(
    "PASS local rich-paste import, selection, tracking removal, no requests",
  );
  if (process.argv.includes("--live")) {
    const feed = await browser.newPage();
    await feed.goto("https://remoteok.com/api", { timeout: 30000 });
    await feed.bringToFront();
    const targets = await cdp.send("Target.getTargets", {
      filter: [{ type: "tab" }],
    });
    const target = targets.targetInfos.find((t) => t.url === feed.url());
    await cdp.send("Extensions.triggerAction", {
      id,
      targetId: target.targetId,
    });
    let popup;
    for (let i = 0; i < 100 && !popup; i++) {
      popup = (await cdp.send("Target.getTargets")).targetInfos.find(
        (t) => t.url === root + "popup.html",
      );
      if (!popup) await new Promise((ok) => setTimeout(ok, 50));
    }
    assert.ok(popup);
    const { sessionId } = await cdp.send("Target.attachToTarget", {
      targetId: popup.targetId,
    });
    const pending = browser.waitForEvent("page");
    await cdp.send("Target.sendMessageToTarget", {
      sessionId,
      message: JSON.stringify({
        id: 1,
        method: "Runtime.evaluate",
        params: {
          expression:
            "(async()=>{for(let i=0;i<100;i++){const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Preview Remote OK jobs');if(b){b.click();return}await new Promise(r=>setTimeout(r,50))}})()",
          awaitPromise: true,
        },
      }),
    });
    const preview = await pending;
    await preview
      .locator("fieldset")
      .waitFor({ timeout: 15000 })
      .catch(async (e) => {
        console.log(await preview.getByRole("status").innerText());
        throw e;
      });
    await preview.locator(".result-row input").first().check();
    await preview.getByText("Save selected to Opportunities").click();
    await preview.getByText("1 saved · 0 already tracked.").waitFor();
    await page.getByText("View on Remote OK").waitFor();
    console.log(
      "PASS live Remote OK feed via toolbar and saved attributed posting",
    );
  }
} finally {
  await browser.close();
}
