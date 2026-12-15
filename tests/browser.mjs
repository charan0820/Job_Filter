import assert from "node:assert/strict";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { chromium } from "playwright";

// Playwright creates and cleans a disposable profile for this process.
const server = createServer((req, res) => {
  const name =
    req.url === "/second"
      ? "Second synthetic employer"
      : "Example Circuits (synthetic)";
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(
    '<title>Synthetic listing</title><script type="application/ld+json">' +
      JSON.stringify({
        "@type": "JobPosting",
        title: "Backend Engineering Intern",
        hiringOrganization: { name },
        description:
          "Paid internship. Work mode: hybrid. Required skills: Python, SQL.",
        jobLocation: { address: { addressLocality: "Hyderabad" } },
      }) +
      "</script><h1>Backend Engineering Intern</h1>",
  );
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
let browser;
try {
  browser = await chromium.launchPersistentContext("", {
    channel: "chromium",
    headless: true,
    args: ["--enable-unsafe-extension-debugging"],
    ignoreDefaultArgs: ["--disable-extensions"],
  });
  const home = browser.pages()[0];

  const cdp = await browser.browser().newBrowserCDPSession();
  const { id } = await cdp.send("Extensions.loadUnpacked", {
    path: resolve("dist"),
  });
  const root = "chrome-extension://" + id + "/";
  const requests = [],
    errors = [],
    logs = [];
  browser.on("request", (req) => {
    try {
      if (req.frame().url().startsWith(root) && /^https?:/.test(req.url()))
        requests.push(req.url());
    } catch {
      /* frameless request */
    }
  });
  browser.on("console", (msg) => logs.push(msg.text()));
  browser.on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
  const page = await browser.newPage();
  const storage = () => page.evaluate(() => chrome.storage.local.get(null));
  await page.goto(root + "review.html#profile");
  const denied = await page.evaluate(() =>
    chrome.runtime.sendMessage({ type: "configure-remote", enable: true }),
  );
  assert.match(denied.error, /Allow Remote OK access first/);
  assert.equal(
    await page.evaluate(() =>
      chrome.permissions.contains({ origins: ["http://127.0.0.1/*"] }),
    ),
    false,
  );
  await page.evaluate(() =>
    chrome.runtime.sendMessage({ type: "configure", enable: true }),
  );
  assert.deepEqual(
    await page.evaluate(() => chrome.scripting.getRegisteredContentScripts()),
    [],
  );
  assert.deepEqual(await storage(), {});
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  await page.getByRole("button", { name: "Load demo values" }).click();
  await page.getByText("Suggest profile details from a résumé").click();
  await page.getByLabel("Or choose a résumé file").setInputFiles({
    name: "example.bin",
    mimeType: "application/octet-stream",
    buffer: Buffer.from("plain data"),
  });
  await page.getByRole("button", { name: "Find profile suggestions" }).click();
  await page.getByText("Choose a PDF, DOCX, or TXT file.").waitFor();
  const template = await browser.newPage();
  await template.setContent(
    "<p>private-resume-marker Docker Rust</p><p>Education</p><p>B.Tech in CSE 2021 - 2025</p><p>CGPA: 8.2/10</p><p>Work Experience</p><p>Developer Jan 2023 - Dec 2024</p>",
  );
  const pdf = await template.pdf();
  await template.setContent("<main></main>");
  const blankPdf = await template.pdf();
  await template.close();
  const { ZipWriter, Uint8ArrayWriter, TextReader } =
    await import("@zip.js/zip.js/lib/zip-core-native.js");
  const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
  await zip.add(
    "[Content_Types].xml",
    new TextReader(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
  );
  await zip.add(
    "word/document.xml",
    new TextReader(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>private-resume-marker Dock</w:t></w:r><w:r><w:t>er Rust</w:t></w:r></w:p><w:p><w:r><w:t>B.Tech in CSE 2021 - 2025</w:t></w:r></w:p><w:p><w:r><w:t>CGPA: 8.2/10</w:t></w:r></w:p><w:p><w:r><w:t>Work Experience</w:t></w:r></w:p><w:p><w:r><w:t>Developer Jan 2023 - Dec 2024</w:t></w:r></w:p></w:body></w:document>',
    ),
  );
  const docx = Buffer.from(await zip.close());
  const picker = page.getByLabel("Or choose a résumé file");
  for (const [name, buffer, message] of [
    ["scan.pdf", blankPdf, /no selectable text/],
    ["bad.docx", Buffer.from("unreadable"), /Word file could not be read/],
    ["large.pdf", Buffer.alloc(5 * 1024 * 1024 + 1), /up to 5 MiB/],
  ]) {
    await picker.setInputFiles({
      name,
      mimeType: "application/octet-stream",
      buffer,
    });
    await page
      .getByRole("button", { name: "Find profile suggestions" })
      .click();
    await page.getByRole("status").filter({ hasText: message }).waitFor();
    assert.deepEqual(await storage(), {});
  }
  for (const upload of [
    { name: "resume.pdf", mimeType: "application/pdf", buffer: pdf },
    {
      name: "resume.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      buffer: docx,
    },
    {
      name: "resume.txt",
      mimeType: "text/plain",
      buffer: Buffer.from(
        "private-resume-marker Docker Rust\nB.Tech in CSE 2021 - 2025\nCGPA: 8.2/10\nWork Experience\nDeveloper Jan 2023 - Dec 2024",
      ),
    },
  ]) {
    await picker.setInputFiles(upload);
    await page
      .getByRole("button", { name: "Find profile suggestions" })
      .click();
    for (const [field, expected] of [
      ["Degree", "B.Tech"],
      ["Branch", "CSE"],
      ["Graduation year", "2025"],
      ["CGPA", "8.2"],
      ["Professional experience (years)", "2"],
    ]) {
      assert.equal(
        await page
          .getByLabel("Suggested " + field, { exact: true })
          .inputValue(),
        expected,
      );
    }
    await page.getByRole("button", { name: "Reject CGPA" }).click();
    assert.equal(await page.getByLabel("Your CGPA out of 10").inputValue(), "");
    await page.getByRole("button", { name: "Reject Rust" }).click();
    await page.getByRole("button", { name: "Reject Docker" }).click();
    assert.deepEqual(await storage(), {});
  }
  console.log("PASS local PDF, compressed DOCX and TXT résumé suggestions");
  await page
    .getByLabel("Paste résumé text")
    .fill(
      "private-resume-marker Docker Rust\nB.Tech in CSE 2021 - 2025\nCGPA: 8.2/10\nWork Experience\nExample Labs | May 22 - Aug 22\n• Research Intern\nAcme | Jan 23 - Dec 24\n• Software Developer\nProjects\nPortfolio dashboard",
    );
  await page.getByRole("button", { name: "Find profile suggestions" }).click();
  await page.getByLabel("Suggested CGPA").fill("8.4");
  await page.getByText("Internships", { exact: true }).click();
  await page.getByText(/Example Labs.*Aug 22\s+• Research Intern/).waitFor();
  await page.getByText("Projects", { exact: true }).click();
  await page.getByText("Portfolio dashboard", { exact: true }).waitFor();
  for (const field of [
    "Degree",
    "Branch",
    "Graduation year",
    "CGPA",
    "Professional experience (years)",
  ])
    await page
      .getByRole("button", { name: "Accept " + field, exact: true })
      .click();
  assert.deepEqual(await storage(), {});
  await page.getByRole("button", { name: "Accept Docker" }).click();
  await page.getByRole("button", { name: "Reject Rust" }).click();
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByText("Profile saved on this device.").waitFor();
  const data = await storage();
  assert.deepEqual(Object.keys(data), ["profile"]);
  assert.ok(data.profile.skills.includes("Docker"));
  assert.deepEqual(data.profile.degree, ["B.Tech"]);
  assert.equal(data.profile.branch, "CSE");
  assert.equal(data.profile.graduationYear, 2025);
  assert.equal(data.profile.cgpa, 8.4);
  assert.equal(data.profile.experienceYears, 2);
  for (const key of [
    "degree",
    "branch",
    "graduationYear",
    "cgpa",
    "experience",
  ])
    assert.equal(data.profile.modes[key], "ignored");
  assert.ok(!JSON.stringify(data).includes("Developer Jan"));
  assert.ok(!JSON.stringify(data).match(/private-resume-marker|Rust/));
  await page
    .getByLabel("Listing text")
    .fill(
      "Title: Backend Engineer\nWork location: Hyderabad\nPaid internship.\nRequired skills: Python\nPreferred skills: Docker, Rust\n<script>example text only</script>",
    );
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  assert.equal(
    await page.getByLabel("Job title", { exact: true }).inputValue(),
    "Backend Engineer",
  );
  assert.equal(await page.locator("main script, main [onerror]").count(), 0);
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page.getByRole("heading", { name: "Meets requirements" }).waitFor();
  const comparison = page.getByText("Compare résumés for this job", {
    exact: true,
  });
  await comparison.click();
  const versions = page.getByLabel("Résumé files");
  await versions.setInputFiles([
    { name: "general.pdf", mimeType: "application/pdf", buffer: pdf },
    {
      name: "general.docx",
      mimeType: "application/octet-stream",
      buffer: docx,
    },
    {
      name: "targeted.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("Python"),
    },
    { name: "scan.pdf", mimeType: "application/pdf", buffer: blankPdf },
  ]);
  await page.getByRole("button", { name: "Check skill coverage" }).click();
  await page.getByText("Strongest skill coverage · targeted.txt").waitFor();
  await page.getByText(/scan.pdf.*no selectable text/).waitFor();
  assert.equal(
    await page.getByText("Required · 0/1 · Missing Python").count(),
    2,
  );
  await page.getByText("Preferred · 0/2 · Missing Docker, Rust").waitFor();
  await comparison.click();
  await page
    .getByText("Strongest skill coverage · targeted.txt")
    .waitFor({ state: "detached" });
  assert.equal(await versions.inputValue(), "");
  assert.deepEqual(await storage(), data);
  console.log(
    "PASS local résumé comparison, skill gaps, file error recovery and cleanup",
  );
  assert.equal(
    await page.getByLabel("Original posting URL (optional)").inputValue(),
    "",
  );
  await page.getByText("View evidence", { exact: true }).first().click();
  assert.ok((await page.locator("blockquote:visible").count()) > 0);
  await page.reload();
  await page.getByRole("heading", { name: "Paste a listing" }).waitFor();
  assert.deepEqual(await storage(), data);
  const pasted =
    "Company: Original Works\nWork location: Hyderabad\nPaid internship.";
  await page.getByLabel("Listing text").fill(pasted);
  await page.getByLabel("Job title (optional)").fill("Backend Engineer");
  await page.getByLabel("Employer (optional)").fill("Revised Works");
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.equal(await page.getByLabel("Listing text").inputValue(), pasted);
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  const titleRow = page
    .locator(".edit-row")
    .filter({ has: page.getByLabel("Job title", { exact: true }) });
  await titleRow.getByText("Edited", { exact: true }).waitFor();
  assert.equal(
    await page.getByLabel("Employer", { exact: true }).inputValue(),
    "Revised Works",
  );
  await page.getByText("Original employer", { exact: true }).click();
  await page.getByText("Original Works", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page.getByRole("heading", { name: "Meets requirements" }).waitFor();
  await page.reload();
  assert.deepEqual(await storage(), data);
  console.log(
    "PASS profile creation, résumé decisions, manual evaluation, evidence, reload, storage minimization",
  );
  const base = "http://127.0.0.1:" + server.address().port;
  async function captureSource(source, path, employer) {
    await source.goto(base + path);
    await source.bringToFront();
    const targets = await cdp.send("Target.getTargets", {
      filter: [{ type: "tab" }],
    });
    const targetInfo = targets.targetInfos.find((t) => t.url === source.url());
    assert.ok(targetInfo, JSON.stringify(targets));
    await cdp.send("Extensions.triggerAction", {
      id,
      targetId: targetInfo.targetId,
    });
    // Extension action popups are CDP targets, including in headless Chrome.
    let popup;
    for (let i = 0; i < 100 && !popup; i++) {
      popup = (await cdp.send("Target.getTargets")).targetInfos.find(
        (t) => t.url === root + "popup.html",
      );
      if (!popup) await new Promise((ok) => setTimeout(ok, 50));
    }
    assert.ok(popup, "Chrome opened the real toolbar popup");
    const { sessionId } = await cdp.send("Target.attachToTarget", {
      targetId: popup.targetId,
    });
    const pending = browser.waitForEvent("page", {
      predicate: (p) =>
        p.url().includes("review.html") || p.url() === "about:blank",
      timeout: 10000,
    });
    await cdp.send("Target.sendMessageToTarget", {
      sessionId,
      message: JSON.stringify({
        id: 1,
        method: "Runtime.evaluate",
        params: {
          expression:
            "(async()=>{for(let i=0;i<100;i++){const b=[...document.querySelectorAll('button')].find(b=>b.textContent==='Capture current listing');if(b){b.click();return}await new Promise(r=>setTimeout(r,50))}})()",
          awaitPromise: true,
        },
      }),
    });
    const review = await pending;
    await review
      .getByRole("heading", { name: "Review listing", exact: true })
      .waitFor({ timeout: 10000 });
    assert.equal(
      await review.getByLabel("Employer", { exact: true }).inputValue(),
      employer,
    );
    return review;
  }
  const first = await captureSource(
    home,
    "/first",
    "Example Circuits (synthetic)",
  );
  await first.getByLabel("Job title", { exact: true }).fill("Backend Engineer");
  const second = await captureSource(
    await browser.newPage(),
    "/second",
    "Second synthetic employer",
  );
  assert.equal(
    await first.getByLabel("Job title", { exact: true }).inputValue(),
    "Backend Engineer",
  );
  await second.getByRole("button", { name: "Evaluate listing" }).click();
  await second.getByRole("heading", { name: "Meets requirements" }).waitFor();
  const disclosure = second.getByText("View evidence", { exact: true }).first();
  await disclosure.focus();
  await second.keyboard.press("Enter");
  assert.ok(
    (await second.locator("details[open] blockquote:visible").count()) > 0,
  );
  await second.setViewportSize({ width: 420, height: 640 });
  await second.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  assert.ok(
    await second.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  console.log(
    "PASS toolbar permission grant, originating-tab capture, independent drafts, narrow results layout",
  );
  // The address fingerprint must fail closed if the source navigates before capture.
  const staleRoute = await first.evaluate(async (url) => {
    const tab = (await chrome.tabs.query({})).find((t) => t.url === url);
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(url),
    );
    return (
      "capture/" +
      tab.id +
      "/" +
      Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("")
    );
  }, home.url());
  await home.goto(base + "/changed");
  const changed = await browser.newPage();
  await changed.goto(root + "review.html#" + staleRoute);
  await changed.getByRole("heading", { name: "Paste a listing" }).waitFor();
  assert.match(
    await changed.getByRole("status").innerText(),
    /changed|unavailable/i,
  );
  await page.getByRole("button", { name: "Try a sample" }).click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page.getByRole("heading", { name: "Meets requirements" }).waitFor();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  await page
    .getByLabel("Location (comma-separated)", { exact: true })
    .fill("Pune");
  await page.getByText("Unsaved profile changes", { exact: true }).waitFor();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  assert.deepEqual(await storage(), data);
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Clear saved profile" }).click();
  await page.getByText("Saved profile cleared.").waitFor();
  assert.deepEqual(await storage(), {});
  await page.evaluate(() =>
    chrome.storage.local.set({ profile: { version: 99 } }),
  );
  await page.goto("about:blank");
  await page.goto(root + "review.html#profile");
  await page.getByText(/saved profile could not be loaded/).waitFor();
  await page.getByRole("button", { name: "Save profile" }).click();
  await page.getByText("Profile saved on this device.").waitFor();
  assert.equal((await storage()).profile.version, 1);
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  await page.getByLabel("Work authorization priority").selectOption("required");
  await page.getByLabel("Country of work").selectOption("india");
  await page.getByLabel("Visa sponsorship needs").selectOption("future");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await page.getByText("Profile saved on this device.").waitFor();
  await page.reload();
  await page
    .getByLabel("Listing text")
    .fill("Location: Pune, India\nNo visa sponsorship available.");
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page
    .getByRole("heading", { name: "Incompatible", exact: true })
    .waitFor();
  const authRow = page
    .locator(".result-row")
    .filter({ hasText: "SPONSORSHIP_UNAVAILABLE" });
  await authRow.getByText("View evidence").click();
  await authRow
    .getByText("No visa sponsorship available.", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Review another listing" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  assert.equal(
    await page.getByLabel("Visa sponsorship needs").inputValue(),
    "future",
  );
  await page.getByLabel("Work authorization priority").selectOption("ignored");
  await page.getByLabel("Certifications priority").selectOption("required");
  await page.getByLabel("Certifications (comma-separated)").fill("PMP");
  await page.getByLabel("This lists all my current certifications").check();
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await page.getByText("Profile saved on this device.").waitFor();
  await page.reload();
  await page
    .getByLabel("Listing text")
    .fill("Required certification: PMP\nCCNA certification preferred.");
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page
    .getByRole("heading", { name: "Meets requirements", exact: true })
    .waitFor();
  const credentialRow = page
    .locator(".result-row")
    .filter({ hasText: "preferred · CERTIFICATIONS_FAIL" });
  await credentialRow.getByText("View evidence").click();
  await credentialRow
    .getByText("CCNA certification preferred.", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Review another listing" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  await page.getByLabel("Certifications (comma-separated)").fill("CCNA");
  assert.equal(
    await page
      .getByLabel("This lists all my current certifications")
      .isChecked(),
    false,
  );
  await page.getByLabel("Certifications priority").selectOption("ignored");
  await page.getByLabel("Academic marks priority").selectOption("required");
  await page.getByLabel("Class 10 percentage").fill("80");
  await page.getByLabel("Class 12 percentage").fill("65");
  await page.getByLabel("Graduation percentage").fill("70.5");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await page.getByText("Profile saved on this device.").waitFor();
  await page.reload();
  await page
    .getByLabel("Listing text")
    .fill("Minimum 70% in 10th, 12th and graduation");
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page
    .getByRole("heading", { name: "Incompatible", exact: true })
    .waitFor();
  const marksRow = page
    .locator(".result-row")
    .filter({ hasText: "MARKS_BELOW_MINIMUM" });
  await marksRow.getByText(/Class 12 · 65% · minimum 70%/).waitFor();
  await marksRow.getByText("View evidence").click();
  await marksRow
    .getByText("Minimum 70% in 10th, 12th and graduation", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Review another listing" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  assert.equal(
    await page.getByLabel("Graduation percentage").inputValue(),
    "70.5",
  );
  await page.getByLabel("Academic marks priority").selectOption("ignored");
  await page.getByLabel("Education gaps priority").selectOption("required");
  await page.getByLabel("Total education gap in months").fill("13");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await page.getByText("Profile saved on this device.").waitFor();
  await page.reload();
  await page.getByLabel("Listing text").fill("Maximum education gap: 1 year");
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page
    .getByRole("heading", { name: "Incompatible", exact: true })
    .waitFor();
  const gapRow = page
    .locator(".result-row")
    .filter({ hasText: "Your total education gap is 13 months" });
  await gapRow.getByText("View evidence").click();
  await gapRow
    .getByText("Maximum education gap: 1 year", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Review another listing" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  assert.equal(
    await page.getByLabel("Total education gap in months").inputValue(),
    "13",
  );
  await page.getByLabel("Education gaps priority").selectOption("ignored");
  const conditions = [
    "Notice period",
    "Shifts",
    "Relocation",
    "Service agreements",
  ];
  for (const name of conditions)
    await page.getByLabel(name + " priority").selectOption("required");
  await page.getByLabel("Remaining notice in days").fill("15");
  await page.getByLabel("Day shifts", { exact: true }).check();
  const cities = page.getByLabel("Relocation cities (comma-separated)");
  assert.equal(await cities.isVisible(), false);
  await page.getByLabel("Willingness to relocate").selectOption("selected");
  await cities.fill("Pune");
  const agreement = page.getByLabel("Maximum service agreement in months");
  await agreement.fill("12");
  await page.getByRole("button", { name: "Save profile", exact: true }).click();
  await page.getByText("Profile saved on this device.").waitFor();
  await page.reload();
  const rules = [
    ["NOTICE_MATCH", "Notice period: 15 days"],
    ["SHIFTS_OUTSIDE", "Night shift required"],
    ["RELOCATION_MATCH", "Must relocate to Pune."],
    ["AGREEMENT_OUTSIDE", "Service bond: 2 years"],
  ];
  await page
    .getByLabel("Listing text")
    .fill(rules.map(([, rule]) => rule).join("\n"));
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page
    .getByRole("heading", { name: "Incompatible", exact: true })
    .waitFor();
  for (const [code, rule] of rules) {
    const row = page
      .locator(".result-row")
      .filter({ hasText: "required · " + code });
    await row.getByText("View evidence").click();
    await row.getByText(rule, { exact: true }).waitFor();
  }
  await page.getByRole("button", { name: "Review another listing" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  assert.equal(
    await page.getByLabel("Remaining notice in days").inputValue(),
    "15",
  );
  assert.equal(
    await page.getByLabel("Day shifts", { exact: true }).isChecked(),
    true,
  );
  assert.equal(await cities.inputValue(), "Pune");
  assert.equal(await agreement.inputValue(), "12");
  for (const name of conditions)
    await page.getByLabel(name + " priority").selectOption("ignored");
  console.log(
    "PASS notice, shift, relocation and service agreement persistence, screening and evidence",
  );
  console.log("PASS education gap persistence, year conversion and evidence");
  console.log("PASS academic marks persistence, combined cutoff and evidence");
  console.log(
    "PASS certification persistence, preferred evidence and confirmation reset",
  );
  console.log(
    "PASS work authorization persistence, future sponsorship exclusion and evidence",
  );
  await page
    .getByLabel("Professional experience priority")
    .selectOption("required");
  await page.getByLabel("Total years of professional experience").fill("1.5");
  await page.getByRole("button", { name: "Add skill", exact: true }).click();
  await page.getByLabel("Skill 1", { exact: true }).fill("Python");
  await page.getByLabel("Years using skill 1", { exact: true }).fill("1.5");
  await page.getByRole("button", { name: "Save profile" }).click();
  assert.equal((await storage()).profile.experienceYears, 1.5);
  assert.deepEqual((await storage()).profile.skillExperience, [
    { skill: "Python", years: 1.5 },
  ]);
  await page.reload();
  for (const [text, verdict] of [
    [
      "Entry level. Three years of professional experience required.",
      "Incompatible",
    ],
    ["3 years preferred", "No applicable mandatory requirements"],
    ["3 years of Java required", "Needs verification"],
    ["18 months of Python required", "Meets requirements"],
    ["2 years of experience with Python required", "Incompatible"],
    ["18 months of experience required", "Meets requirements"],
  ]) {
    await page.getByLabel("Listing text").fill(text);
    await page
      .getByRole("button", { name: "Review listing", exact: true })
      .click();
    await page.getByRole("button", { name: "Evaluate listing" }).click();
    await page.getByRole("heading", { name: verdict, exact: true }).waitFor();
    const row = page.locator(".result-row").filter({
      has: page.getByRole("heading", { name: "Professional experience" }),
    });
    await row.getByText("View evidence").click();
    assert.ok(
      text.includes(await row.locator("blockquote p").first().innerText()),
    );
    await page.getByRole("button", { name: "Review another listing" }).click();
  }
  console.log(
    "PASS professional experience profile, required and preferred thresholds, scoped uncertainty and evidence",
  );
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  await page
    .getByRole("combobox", { name: /^Location priority/ })
    .selectOption("required");
  await page
    .getByLabel("Location (comma-separated)", { exact: true })
    .fill("Hyderabad");
  await page.getByLabel("Employment type priority").selectOption("preferred");
  await page.getByLabel("Employment type (comma-separated)").fill("full-time");
  await page.getByLabel("Compensation priority").selectOption("required");
  await page.getByLabel("Pay policy").selectOption("minimum");
  await page.getByLabel("Minimum pay", { exact: true }).fill("20000");
  await page.getByRole("button", { name: "Save profile" }).click();
  assert.deepEqual((await storage()).profile.minimumPay, {
    amount: 20000,
    currency: "INR",
    period: "month",
  });
  await page.getByLabel("Listing text").fill("Stipend: ₹18,000/month");
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page.getByText(/required · PAY_BELOW_MINIMUM/).waitFor();
  await page.getByRole("button", { name: "Review another listing" }).click();
  await page.getByRole("button", { name: "Edit profile" }).click();
  await page.getByLabel("Profile section", { exact: true }).selectOption("all");
  console.log("PASS saved minimum stipend and below-minimum verdict");
  await page.getByLabel("Pay policy").selectOption("amount_required");
  await page.getByRole("button", { name: "Save profile" }).click();
  await page
    .getByLabel("Listing text")
    .fill(
      [
        "Location: India",
        "7 years of professional experience required.",
        "4 years of Go required.",
        "Employment type: FULL_TIME",
        "This is an initial paid contract position.",
        "Conversion to full-time employment is possible.",
        "Stipend: 18,000/Month.",
      ].join("\n"),
    );
  await page
    .getByRole("button", { name: "Review listing", exact: true })
    .click();
  await page.getByRole("button", { name: "Evaluate listing" }).click();
  await page
    .getByRole("heading", { name: "Incompatible", exact: true })
    .waitFor();
  for (const [criterion, status, code, quotes] of [
    ["Location", "Unknown", "required · LOCATION_COUNTRY_ONLY", ["India"]],
    [
      "Professional experience",
      "Fail",
      "required · EXPERIENCE_BELOW_MINIMUM",
      ["7 years of professional experience required."],
    ],
    [
      "Employment type",
      "Unknown",
      "preferred · EMPLOYMENT_CONVERSION_CONFLICT",
      [
        "FULL_TIME",
        "This is an initial paid contract position.",
        "Conversion to full-time employment is possible.",
      ],
    ],
    [
      "Compensation",
      "Unknown",
      "required · PAY_CURRENCY_UNSPECIFIED",
      ["Stipend: 18,000/Month."],
    ],
  ]) {
    const row = page.locator(".result-row").filter({
      has: page.getByRole("heading", { name: criterion, exact: true }),
    });
    assert.ok(
      (await row.locator(".row-title strong").innerText()).includes(status),
    );
    assert.equal(await row.locator(":scope > small").innerText(), code);
    await row.getByText("View evidence", { exact: true }).click();
    const excerpts = await row.locator("blockquote p").allTextContents();
    for (const quote of quotes)
      assert.ok(excerpts.some((excerpt) => excerpt.includes(quote)));
  }
  console.log(
    "PASS benchmark fixes, verdict, filter priorities and cited evidence",
  );
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  assert.ok(!logs.some((s) => s.includes("private-resume-marker")));
  console.log(
    "PASS deletion, no external requests from extension frames, no résumé marker logged, no page errors",
  );
} finally {
  try {
    await browser?.close();
  } finally {
    await new Promise((ok) => server.close(ok));
  }
}
