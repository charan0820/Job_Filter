import { app, el, action, details, notice, names, screen } from "./ui";
import {
  browseBoard,
  captureBoardText,
  screenedPostingUrl,
} from "./browse-board";
import { evaluate } from "./core/evaluate";
import { loadProfile, emptyProfile } from "./profile";
import { safetyPanel } from "./safety-ui";
import { verdictLabels } from "./ranking";
import { boardLinks } from "./core/safety-links";

screen("Live match", "Open a job description on a supported board.");
const heading = app.querySelector("h1")!,
  message = app.querySelector(".intro")!,
  body = el("section"),
  footer = el("footer");
body.tabIndex = 0;
body.setAttribute("aria-label", "Match details");
app.querySelector("header")!.append(
  action("Workspace", async () => {
    await chrome.tabs.create({
      url: chrome.runtime.getURL("opportunities.html"),
    });
  }),
);
app.append(body, footer, document.querySelector("#notice")!);
message.setAttribute("role", "status");
let revision = 0,
  active: number | undefined;
function clear(reason: string) {
  message.removeAttribute("aria-label");
  heading.textContent = "Live match";
  message.textContent = reason;
  footer.replaceChildren();
  body.replaceChildren();
  notice("");
}
async function refresh() {
  const current = ++revision;
  clear("Checking the current tab…");
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (current !== revision) return;
    active = tab?.id;
    const board = browseBoard(tab?.url);
    if (!board || !tab?.id || !tab.url)
      return clear(
        "Open a supported job listing and enable automatic screening from the toolbar.",
      );
    const tabId = tab.id;
    const allowed = await chrome.permissions.contains({
      origins: [board.origin],
    });
    if (current !== revision) return;
    if (!allowed)
      return clear(
        "Enable automatic screening on " + board.name + " from the toolbar.",
      );
    const read = (token?: string) =>
      chrome.tabs
        .sendMessage(tabId, { type: "current-match", token }, { frameId: 0 })
        .catch(() => null);
    const summary = await read();
    const [snapshot, profile] = await Promise.all([
      summary?.token ? read(summary.token) : null,
      loadProfile(),
    ]);
    if (current !== revision) return;
    if (!snapshot?.text || snapshot.page !== tab.url)
      return clear(
        "Waiting for a complete job description on " + board.name + ".",
      );
    const capture = captureBoardText(snapshot.text);
    const r = evaluate(profile ?? emptyProfile(), {
      ...capture,
      links: boardLinks(snapshot.links),
      corrections: {},
    });
    const v = capture.values;
    heading.textContent = v.title || board.name + " listing";
    message.textContent =
      [v.employer, v.location, v.employment].filter(Boolean).join(" · ") ||
      board.name;
    const verdict = verdictLabels[r.verdict];
    message.setAttribute("aria-label", heading.textContent + " · " + verdict);
    const reason =
      r.hardFilters.find((x) => x.status === "fail") ??
      r.hardFilters.find((x) => x.status === "unknown");
    const save = action(
      "Save current match",
      async () => {
        if (revision !== current) return;
        const response = await chrome.runtime.sendMessage({
          type: "save-current-match",
          tabId,
          token: snapshot.token,
        });
        if (revision !== current) return;
        notice(
          response?.ok
            ? response.existing
              ? "Already saved in Jobs."
              : "Saved to Jobs."
            : response?.error || "Listing changed. Check the current job.",
        );
      },
      true,
    );
    footer.append(
      screenedPostingUrl(tab.url)
        ? save
        : el("p", "Open the individual posting to save."),
    );
    body.append(
      safetyPanel(r.safety, true),
      el("h2", verdict),
      el(
        "p",
        reason?.explanation ??
          (r.hardFilters.length
            ? "All mandatory checks passed."
            : "Set mandatory criteria in Profile for a verdict."),
      ),
      el("h2", "At a glance"),
      el(
        "p",
        [v.compensation || "Pay undisclosed", v.workMode, v.experience]
          .filter(Boolean)
          .join(" · "),
      ),
    );
    for (const [name, items] of [
      ["Mandatory requirements", r.hardFilters],
      ["Preferences", r.preferences],
    ] as const) {
      if (!items.length) continue;
      body.append(el("h2", name));
      for (const item of items)
        body.append(
          details(
            names[item.filter] + " · " + item.status.replaceAll("_", " "),
            el("p", item.explanation),
            ...item.evidence.map((e) => el("blockquote", e.excerpt)),
          ),
        );
    }
    body.append(
      el("h2", "Skills"),
      el(
        "p",
        "Matched · " +
          (r.technicalFit.matched.map((s) => s.name).join(", ") ||
            "None identified"),
      ),
      el(
        "p",
        "Unrecorded · " +
          (r.technicalFit.unrecorded.map((s) => s.name).join(", ") ||
            "None identified"),
      ),
    );
    body.scrollTop = 0;
    window.scrollTo(0, 0);
  } catch {
    if (current === revision)
      clear(
        "Unable to check this listing. Reopen the posting or check your profile.",
      );
  }
}
chrome.tabs.onActivated.addListener(() => void refresh());
chrome.tabs.onUpdated.addListener((id, change) => {
  if (id === active && (change.url || change.status)) void refresh();
});
chrome.runtime.onMessage.addListener((m, s) => {
  if (
    s.tab?.id === active &&
    s.frameId === 0 &&
    ["current-match-ready", "match-cleared"].includes(m.type)
  )
    void refresh();
});
chrome.permissions.onRemoved.addListener(() => void refresh());
chrome.permissions.onAdded.addListener(() => void refresh());
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.profile) void refresh();
});
void refresh();
