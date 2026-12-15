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
  await page.goto(root + "review.html#profile");
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  for (const name of [
    "Degrees",
    "Graduation year",
    "CGPA",
    "Branch or specialization",
    "Academic backlogs",
    "Student eligibility",
    "Internship duration",
    "Joining availability",
  ])
    await page.getByLabel(name + " priority").selectOption("required");
  await page.getByLabel("Degrees (comma-separated)").fill("B.Tech");
  await page.getByLabel("Actual or expected graduation year").fill("2026");
  await page.getByLabel("Your CGPA out of 10").fill("7.8");
  await page.getByLabel("Your branch or specialization").fill("CSE");
  await page.getByLabel("Number of active backlogs").fill("0");
  await page
    .getByLabel("Have you cleared any past backlogs?")
    .selectOption("yes");
  await page.getByLabel("Current student status").selectOption("final");
  await page.getByLabel("Longest internship you can commit to").fill("4");
  await page.getByLabel("Earliest date you can join").fill("2090-06-15");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByLabel("Listing text").waitFor();
  await page
    .getByLabel("Listing text")
    .fill(
      "B.Tech in CSE\nBatch: 2026\nMinimum CGPA: 7\nNo history of backlogs\nFinal-year students only\nDuration: 6 months\nStart date: 2090-06-01\nApply by 1 Jan 2001",
    );
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page
    .getByRole("heading", { name: "Incompatible", exact: true })
    .waitFor();
  await page.getByText("required · ACADEMIC_OUTSIDE").waitFor();
  await page.getByText("required · DURATION_OUTSIDE").waitFor();
  await page.getByText("required · JOINING_OUTSIDE").waitFor();
  await page.getByText("Application deadline passed · 2001-01-01").waitFor();
  await page.goto(root + "review.html#import");
  await page.reload();
  await page
    .getByLabel("Listing text")
    .fill(
      "Title: Dev\nB.Tech in Computer Science and Engineering\nBatch: 2026\nMinimum CGPA: 7\nNo active backlogs\nCurrent students only\nDuration: 4 months\nJoin by 2090-06-15\n---\nTitle: Analyst\nB.Tech in ECE\nBatch: 2026\nMinimum CGPA: 7\nNo active backlogs\nGraduates only\nDeadline: 2001-01-01",
    );
  await page.getByText("Preview listings").click();
  await page.getByText("Meets requirements", { exact: true }).waitFor();
  await page.getByText("Incompatible", { exact: true }).waitFor();
  await page.getByText("Application deadline passed · 2001-01-01").waitFor();
  await page.getByLabel("Analyst").check();
  await page.getByText("Save selected to Opportunities").click();
  await page.getByText("1 saved · 0 already tracked.").waitFor();
  await page.goto(root + "opportunities.html#list");
  await page.getByText("Filters", { exact: true }).click();
  await page.getByLabel("Availability", { exact: true }).selectOption("closed");
  await page.getByText("Showing 1 of 3").waitFor();
  await page.getByText("Application deadline passed · 2001-01-01").waitFor();
  await page.getByLabel("Availability", { exact: true }).selectOption("all");
  console.log("PASS persisted academic criteria and bulk verdicts");
  async function clickToolbar(feed, buttonName) {
    await feed.bringToFront();
    const before = (await cdp.send("Target.getTargets")).targetInfos.map(
      (t) => t.targetId,
    );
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
        (t) => t.url === root + "popup.html" && !before.includes(t.targetId),
      );
      if (!popup) await new Promise((ok) => setTimeout(ok, 50));
    }
    assert.ok(popup);
    const { sessionId } = await cdp.send("Target.attachToTarget", {
      targetId: popup.targetId,
    });
    await cdp.send("Target.sendMessageToTarget", {
      sessionId,
      message: JSON.stringify({
        id: 1,
        method: "Runtime.evaluate",
        params: {
          expression:
            "(async()=>{for(let i=0;i<100;i++){const b=[...document.querySelectorAll('button')].find(b=>b.textContent===" +
            JSON.stringify(buttonName) +
            ");if(b){b.click();return}await new Promise(r=>setTimeout(r,50))}})()",
          awaitPromise: true,
        },
      }),
    });
  }
  for (const url of [
    "https://www.linkedin.com/jobs/view/12345678/",
    "https://internshala.com/internship/detail/test-role",
  ]) {
    const board = await browser.newPage();
    await board.route(url, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<script type="application/ld+json">{"@type":"JobPosting","title":"Unselected job"}</script><main>Title: Selected internship<br>Duration: 6 months</main>',
      }),
    );
    await board.goto(url);
    assert.equal(
      await page.evaluate(
        (origin) => chrome.permissions.contains({ origins: [origin] }),
        new URL(url).origin + "/*",
      ),
      false,
    );
    await board
      .locator("main")
      .evaluate((node) => window.getSelection().selectAllChildren(node));
    const opened = browser.waitForEvent("page");
    await clickToolbar(board, "Screen highlighted job");
    const result = await opened;
    await result
      .getByRole("heading", { name: "Incompatible", exact: true })
      .waitFor();
    await result.getByText("required · DURATION_OUTSIDE").waitFor();
    await result.close();
    await board.close();
  }
  console.log(
    "PASS LinkedIn and Internshala selection-only automatic screening",
  );
  const employer = await browser.newPage();
  const uuid = "11111111-2222-3333-4444-555555555555";
  const url = "https://api.lever.co/v0/postings/hevodata?mode=json";
  await employer.route("https://api.lever.co/**", (route) =>
    route.fulfill({
      contentType: "application/json",
      body: JSON.stringify([
        {
          text: "Data Engineer Intern",
          categories: { location: "Bangalore, India" },
          id: uuid,
          hostedUrl: "https://jobs.lever.co/hevodata/" + uuid,
        },
        {
          text: "Senior Sales Manager",
          id: uuid.replace("1111", "2222"),
          hostedUrl:
            "https://jobs.lever.co/hevodata/" + uuid.replace("1111", "2222"),
        },
      ]),
    }),
  );
  await employer.goto(url);
  await clickToolbar(employer, "Check internships only");
  await page.getByRole("heading", { name: "Data Engineer Intern" }).waitFor();
  await page.getByText("Showing 4 of 4").waitFor();
  assert.equal(await page.getByText("Senior Sales Manager").count(), 0);
  await employer.close();
  assert.equal(
    await page.evaluate(() =>
      chrome.permissions.contains({ origins: ["https://api.lever.co/*"] }),
    ),
    false,
  );
  console.log(
    "PASS one-time Lever import via toolbar without persistent host access",
  );
  const pasted = await browser.newPage();
  await pasted.goto(root + "review.html#import");
  await pasted
    .getByLabel("Listing text")
    .fill(
      "Title: Data Engineer Intern\nCompany: Hevo Data\nLocation: Bengaluru\nhttps://www.linkedin.com/jobs/view/1234567/",
    );
  await pasted.getByText("Preview listings").click();
  await pasted.getByLabel("Select all").check();
  await pasted.getByText("Save selected to Opportunities").click();
  await pasted.getByText("1 saved · 0 already tracked.").waitFor();
  await pasted.close();
  await page.getByLabel("Role type").selectOption("intern");
  await page.getByLabel("Related listings").selectOption("matches");
  await page.getByText("Showing 2 of 5").waitFor();
  await page.getByText("Possible duplicate", { exact: true }).first().click();
  await page.locator("article details[open] a").first().waitFor();
  await page.getByText("Reset filters").click();
  await page.getByText("Showing 4 of 5").waitFor();
  await page.getByLabel("Availability", { exact: true }).selectOption("all");
  await page.getByText("Showing 5 of 5").waitFor();
  console.log(
    "PASS internship subset and cross-site matches stay separately reviewable",
  );
  const boardPaste = await browser.newPage();
  await boardPaste.goto(root + "review.html#import");
  const boardText = boardPaste.getByLabel("Listing text");
  await boardText.evaluate((node) => {
    const data = new DataTransfer();
    const description =
      "Develop API integrations for our product and build automated integration tests with the engineering team using Python, SQL and other tools.";
    const card = (key, title) =>
      '<div class="job_seen_beacon"><a href="https://in.indeed.com/rc/clk?jk=' +
      key +
      '&amp;ref=private">' +
      title +
      '</a><span data-testid="company-name">Example</span><div data-testid="text-location">Pune</div><p>' +
      description +
      "</p></div>";
    data.setData(
      "text/html",
      card("0123456789abcdef", "Backend Engineer") +
        card("abcdef0123456789", "Back-End Engineer") +
        '<a href="https://unstop.com/internships/dev-intern-12345/amp?ref=private"><h3>Developer Intern</h3><p>Company: Demo</p></a>',
    );
    node.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }),
    );
  });
  assert.doesNotMatch(await boardText.inputValue(), /ref=private|\/amp/);
  assert.match(
    await boardText.inputValue(),
    /Company: Example\nLocation: Pune/,
  );
  await boardPaste.getByText("Preview listings").click();
  await boardPaste.getByText("3 listings to review").waitFor();
  await boardPaste.getByLabel("Select all").check();
  await boardPaste.getByText("Save selected to Opportunities").click();
  await boardPaste.getByText("3 saved · 0 already tracked.").waitFor();
  await boardPaste.close();
  await page.getByLabel("Related listings").selectOption("reposts");
  await page.getByText("Showing 2 of 8").waitFor();
  await page.getByText("Possible repost", { exact: true }).first().click();
  await page.locator("article details[open] a").first().waitFor();
  await page.getByText("Reset filters").click();
  console.log(
    "PASS copied Indeed and Unstop cards, tracking removal and same-site reposts",
  );
  if (process.argv.includes("--live")) {
    const feed = await browser.newPage();
    await feed.goto("https://remoteok.com/api", { timeout: 30000 });
    const pending = browser.waitForEvent("page");
    await clickToolbar(feed, "Preview Remote OK jobs");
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
