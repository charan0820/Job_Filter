import { action, app, details, el, group, label, notice, screen } from "./ui";
import { copiedCards, splitListings, remoteFeed } from "./import-listings";
import { readRemote, remoteUrl } from "./remote-source";
import type { CandidateProfile } from "./core/model";
import { evaluate } from "./core/evaluate";
import { applicationWindow } from "./core/timing";
import { verdictLabels } from "./ranking";
import { safetyPanel } from "./safety-ui";

export async function importScreen(profile: CandidateProfile, tabId: number) {
  screen(
    "Import multiple listings",
    "Paste copied job cards from LinkedIn, Naukri, Internshala, Indeed or Unstop. For plain text, separate jobs with --- on its own line and include one posting URL per job.",
  );
  const input = el("textarea");
  input.rows = 10;
  input.placeholder =
    "Title: Backend Engineer\nCompany: Example\nLocation: Hyderabad\nSalary: 6 LPA\nhttps://example.org/jobs/42\n---\nTitle: Data Analyst";
  const preview = el("section");
  const source = el("a", "Open Remote OK feed");
  source.href = remoteUrl;
  source.target = "_blank";
  source.rel = "noopener noreferrer";
  const tag = el("input");
  tag.placeholder = "python, react";
  tag.maxLength = 410;
  const filtered = action("Open filtered feed", async () => {
    const tags = tag.value
      .toLowerCase()
      .split(",")
      .map((s) => s.trim());
    if (tags.length > 10 || tags.some((t) => !/^[a-z0-9_-]{1,40}$/.test(t)))
      throw Error(
        "Enter 1–10 comma-separated tags using letters, numbers, hyphens or underscores.",
      );
    await chrome.tabs.create({
      url:
        remoteUrl + (tags.length === 1 ? "?tag=" : "?tags=") + tags.join(","),
    });
  });
  const instructions = details(
    "Import from Remote OK",
    source,
    el(
      "p",
      "Open Job Lens on the feed tab. Preview jobs to save selected listings, or enable discovery to save up to 100 automatically on each visit. Opening a filtered feed sends only the tags you enter to Remote OK.",
    ),
    label("Remote OK tags", tag),
    filtered,
  );
  const pages = el("div");
  function invalidate() {
    preview.replaceChildren();
    notice("");
  }
  input.oninput = invalidate;
  input.onpaste = (event) => {
    const cards = copiedCards(event.clipboardData?.getData("text/html") ?? "");
    const pasted = cards || event.clipboardData?.getData("text/plain");
    if (!pasted || input.readOnly) return;
    event.preventDefault();
    input.setRangeText(pasted, input.selectionStart, input.selectionEnd, "end");
    try {
      show();
    } catch (e) {
      notice(e instanceof Error ? e.message : "Check the listing text.");
    }
  };
  function show(scroll = true) {
    invalidate();
    const listings = splitListings(input.value);
    const choices = listings.map(({ capture, url }, index) => {
      const result = evaluate(profile, { ...capture, url, corrections: {} });
      const box = el("input");
      box.type = "checkbox";
      const row = el("section", undefined, "result-row");
      const name =
        [capture.values.title, capture.values.employer]
          .filter(Boolean)
          .join(" · ") || "Listing " + (index + 1);
      const info = el("small", url || "No posting link");
      const windowInfo = applicationWindow(capture);
      const reason =
        result.hardFilters.find((r) => r.status === "fail") ??
        result.hardFilters.find((r) => r.status === "unknown");
      row.append(
        label(name, box),
        el("strong", verdictLabels[result.verdict]),
        safetyPanel(result.safety, true),
        ...(windowInfo.message
          ? [
              el(
                "p",
                windowInfo.message,
                windowInfo.closed ? "warning" : "hint",
              ),
            ]
          : []),
        el("p", reason?.explanation ?? ""),
        info,
        details(
          "Review listing text",
          el("p", capture.values.description, "import-text"),
        ),
      );
      return { capture, url, box, row, info };
    });
    const toggle = el("input");
    toggle.type = "checkbox";
    function syncToggle() {
      const available = choices.filter((c) => !c.box.disabled);
      const checked = available.filter((c) => c.box.checked).length;
      toggle.disabled = !available.length;
      toggle.checked = checked > 0 && checked === available.length;
      toggle.indeterminate = checked > 0 && checked < available.length;
    }
    for (const { box } of choices) box.onchange = syncToggle;
    toggle.onchange = () => {
      for (const { box } of choices)
        if (!box.disabled) box.checked = toggle.checked;
    };
    const controls = el("fieldset");
    const save = action(
      "Save selected to Opportunities",
      async () => {
        const selected = choices.filter(
          (c) => c.box.checked && !c.box.disabled,
        );
        if (!selected.length) throw Error("Choose at least one listing.");
        controls.disabled = true;
        input.readOnly = true;
        pages.inert = true;
        previewButton.disabled = true;
        let added = 0,
          existing = 0;
        try {
          for (const { box, url, capture, info } of selected) {
            notice(
              "Saving " +
                (added + existing + 1) +
                " of " +
                selected.length +
                "…",
            );
            const result = await chrome.runtime.sendMessage({
              type: "save-listing",
              capture,
              corrections: {},
              url,
            });
            if (!result?.ok)
              throw Error(result?.error ?? "Could not save listing.");
            if (result.existing) existing++;
            else added++;
            info.textContent = result.existing ? "Already tracked" : "Saved";
            box.disabled = true;
            box.checked = false;
          }
          notice(added + " saved · " + existing + " already tracked.");
        } finally {
          controls.disabled = false;
          input.readOnly = false;
          pages.inert = false;
          previewButton.disabled = false;
          syncToggle();
        }
      },
      true,
    );
    const dashboard = el("a", "Open Opportunities");
    dashboard.href = "opportunities.html#list";
    controls.append(label("Select all", toggle), ...choices.map((c) => c.row));
    preview.append(
      el("h2", listings.length + " listings to review"),
      group(save, dashboard),
      controls,
    );
    if (scroll) preview.scrollIntoView({ block: "start" });
  }
  const previewButton = action("Preview listings", show, true);
  app.append(
    instructions,
    pages,
    label("Listing text", input),
    previewButton,
    preview,
  );
  if (!tabId) return;
  try {
    notice("Reading the open Remote OK feed…");
    const jobs = remoteFeed(await readRemote(tabId));
    if (!jobs.length) throw Error("No identifiable Remote OK jobs were found.");
    const page = el("select");
    for (let i = 0; i < jobs.length; i += 10) {
      const option = el(
        "option",
        i + 1 + "–" + Math.min(i + 10, jobs.length) + " of " + jobs.length,
      );
      option.value = String(i);
      page.append(option);
    }
    function loadPage() {
      const start = Number(page.value);
      input.value = jobs.slice(start, start + 10).join("\n---\n");
      try {
        show(false);
      } catch (e) {
        notice(e instanceof Error ? e.message : "Check the listing text.");
      }
    }
    page.onchange = loadPage;
    pages.append(
      label("Remote OK listings", page),
      el(
        "small",
        "Save your selections before switching pages. Switching replaces edits and selections.",
      ),
    );
    loadPage();
  } catch (e) {
    notice(
      e instanceof Error ? e.message : "Unable to read the Remote OK feed.",
    );
  }
}
