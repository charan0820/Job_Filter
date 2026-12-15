import { app, action, notice, screen, el, digest, group, details } from "./ui";
import { boards, leverBoard, leverPermission } from "./lever-source";
import { loadProfile } from "./profile";
import { safetyPanel } from "./safety-ui";
import { browseBoard, screenedPostingUrl } from "./browse-board";
import { pilotPage, pilotPermission } from "./discovery";
import { dueCounts } from "./reminders";
import { remotePage, remotePermission } from "./remote-source";
async function openDashboard(due = false) {
  await chrome.tabs.create({
    url: chrome.runtime.getURL(
      due ? "opportunities.html#due" : "opportunities.html",
    ),
  });
  window.close();
}
async function showFollowUps(after: HTMLButtonElement) {
  try {
    const counts = await dueCounts();
    if (counts.upcoming)
      after.textContent = "Upcoming · " + counts.upcoming + " alerts";
    after.after(
      action("Jobs", async () => {
        await chrome.tabs.create({
          url: chrome.runtime.getURL("opportunities.html#list"),
        });
        window.close();
      }),
    );
    const labels = [];
    if (counts.overdue) labels.push(counts.overdue + " overdue");
    if (counts.today) labels.push(counts.today + " due today");
    if (labels.length)
      after.after(
        action("Follow-ups · " + labels.join(" · "), () => openDashboard(true)),
      );
  } catch {
    after.after(el("small", "Could not load follow-up counts."));
  }
}
const open = async (route: string) => {
  await chrome.tabs.create({
    url: chrome.runtime.getURL(
      route === "upcoming"
        ? "opportunities.html#upcoming"
        : "review.html#" + route,
    ),
  });
  window.close();
};
screen(
  "Review a listing",
  "Check one opportunity against your saved requirements.",
);
async function start() {
  let saved = false;
  try {
    saved = !!(await loadProfile());
  } catch (e) {
    notice(String(e));
  }
  const dashboard = action("Upcoming", () => openDashboard());
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab && chrome.sidePanel?.open)
    app.querySelector("header")!.append(
      action("Open panel", async () => {
        await chrome.sidePanel.open({ windowId: tab.windowId });
        window.close();
      }),
    );
  const browsing = browseBoard(tab?.url);
  const boardName = browsing?.name;
  const context = el("section"),
    more = details(
      "More tools",
      action("Import multiple listings", () => open("import")),
      action("Try a sample", () => open("sample")),
      action("Settings and feeds", async () => {
        await chrome.tabs.create({
          url: chrome.runtime.getURL("opportunities.html#settings"),
        });
        window.close();
      }),
    );
  const capture = action(
    boardName ? "Screen highlighted job" : "Capture current listing",
    async () => {
      if (!tab?.id || !tab.url) {
        await open("unavailable");
        return;
      }
      await open(
        (boardName ? "screen/" : "capture/") +
          tab.id +
          "/" +
          (await digest(tab.url)),
      );
    },
    !boardName,
  );
  const setup = action(saved ? "Edit profile" : "Set up profile", () =>
    open(saved ? "profile" : "setup"),
  );
  const first =
    !saved && !(await chrome.storage.local.get("setupComplete")).setupComplete;
  if (!first) more.append(setup);
  app.querySelector("h1")!.textContent = boardName || "Review a listing";
  app.querySelector(".intro")!.textContent = boardName
    ? "Check the current job or highlight one description."
    : saved
      ? "Compare this page with your saved requirements."
      : "Set your preferences or try a listing first.";
  app.append(
    context,
    ...(first ? [setup] : []),
    capture,
    action("Paste a listing", () => open("paste")),
    group(dashboard),
    more,
  );
  void showFollowUps(dashboard);
  if (browsing && tab.id) {
    const origins = [browsing.origin];
    const on = await chrome.permissions.contains({ origins });
    const toggle = action(
      (on ? "Disable" : "Enable") + " automatic screening on " + boardName,
      async () => {
        if (on) await chrome.permissions.remove({ origins });
        else if (!(await chrome.permissions.request({ origins }))) {
          notice("Site access was declined.");
          return;
        }
        if (!on) {
          const started = await chrome.runtime.sendMessage({
            type: "start-board",
            tabId: tab.id,
          });
          if (!started?.ok)
            throw Error(
              "Site access enabled. Reload this job page to start screening.",
            );
        }
        window.close();
      },
    );
    const title = await chrome.action.getTitle({ tabId: tab.id });
    const status = el(
      "small",
      on && title.startsWith("Job Lens · ")
        ? title
        : "Open a job description to see its verdict on the Job Lens toolbar icon.",
    );
    context.append(status);
    if (on) more.append(toggle);
    else {
      toggle.classList.add("primary");
      context.append(toggle);
    }
    if (on && tab.url) {
      const match = el("div");
      context.prepend(match);
      // Refresh warnings without silently changing what the user agreed to save.
      let initialToken: string | undefined;
      const showMatch = async () => {
        const snapshot = await chrome.tabs
          .sendMessage(tab.id!, { type: "current-match" }, { frameId: 0 })
          .catch(() => null);
        match.replaceChildren();
        if (!snapshot || snapshot.page !== tab.url) return;
        initialToken ??= snapshot.token;
        if (initialToken !== snapshot.token)
          notice(
            "The listing changed. Reopen Job Lens to save the updated match.",
          );
        status.textContent = "";
        match.append(el("p", snapshot.title, "match-verdict"));
        more.prepend(capture);
        if (snapshot.postingTitle)
          match.append(el("strong", snapshot.postingTitle));
        match.append(safetyPanel(snapshot.safety ?? [], true));
        if (screenedPostingUrl(snapshot.page)) {
          const save = action(
            "Save current match",
            async () => {
              if (initialToken !== snapshot.token)
                throw Error(
                  "The listing changed. Reopen Job Lens to save the updated match.",
                );
              const result = await chrome.runtime.sendMessage({
                type: "save-current-match",
                tabId: tab.id,
                token: snapshot.token,
              });
              if (!result?.ok)
                throw Error(result?.error ?? "Could not save this match.");
              notice(
                result.enriched
                  ? "Updated posting details in Opportunities."
                  : result.existing
                    ? "Already saved in Opportunities."
                    : "Saved to Opportunities.",
              );
            },
            true,
          );
          match.append(save);
        } else
          match.append(
            el("small", "Open the individual posting to save this match."),
          );
      };
      chrome.runtime.onMessage.addListener((msg, sender) => {
        if (
          msg?.type === "current-match-ready" &&
          sender.tab?.id === tab.id &&
          sender.frameId === 0 &&
          msg.page === tab.url
        )
          void showMatch();
      });
      await showMatch();
    }
  }
  const feed = tab?.id && tab.url && remotePage(tab.url);
  const board = leverBoard(tab?.url ?? "");
  const oneTime = board?.manual;
  const settings = await chrome.storage.local.get([
    "remoteDiscovery",
    "remoteResult",
    "leverDiscovery",
    "leverResult",
    "leverExpanded",
  ]);
  const leverOn =
    settings.leverDiscovery === true &&
    (await chrome.permissions.contains({ origins: [leverPermission] }));
  if (feed)
    context.append(
      action("Preview Remote OK jobs", () => open("import/" + tab.id)),
    );
  if (
    board &&
    (oneTime || !(leverOn && (board.original || settings.leverExpanded)))
  ) {
    if (oneTime)
      context.append(
        el("small", "Paytm is one-time only. Check each page separately."),
      );
    const check = (internshipsOnly: boolean) =>
      action(
        internshipsOnly
          ? "Check internships only"
          : "Check " + board.name + " jobs once",
        async () => {
          notice("Checking jobs against your profile…");
          const result = await chrome.runtime.sendMessage({
            type: "check-lever",
            internshipsOnly,
            tabId: tab.id,
            page: tab.url,
          });
          if (!result?.ok) throw Error(result?.error ?? "Could not read jobs.");
          notice(result.result + " Open Opportunities to review.");
        },
      );
    context.append(check(false), check(true));
  }
  for (const source of [
    {
      key: "remote",
      name: "Remote OK",
      permission: remotePermission,
      here: feed,
      scope: "the Remote OK feed",
    },
    {
      key: "lever",
      name: "Lever",
      permission: leverPermission,
      here: board && !oneTime,
      scope:
        "any of the " +
        boards.length +
        " listed employer feeds on api.lever.co",
    },
  ]) {
    const access = { origins: [source.permission] };
    const on =
      settings[source.key + "Discovery"] === true &&
      (await chrome.permissions.contains(access));
    if (!source.here) continue;
    const result = settings[source.key + "Result"];
    if (source.key === "lever" && on && !settings.leverExpanded)
      app.append(
        el(
          "small",
          "Your existing permission covers Meesho, Fam and CRED. Disable and re-enable Lever discovery to include all " +
            boards.length +
            " boards.",
        ),
      );
    app.append(
      el(
        "small",
        on
          ? typeof result === "string"
            ? result
            : source.name + " discovery is on."
          : "With site access, Job Lens saves and ranks up to 100 jobs when you open " +
              source.scope +
              ".",
      ),
      action(
        (on ? "Disable " : "Enable ") + source.name + " discovery",
        async () => {
          if (!on && !(await chrome.permissions.request(access))) {
            notice("Access declined. One-time review is still available.");
            return;
          }
          const response = await chrome.runtime.sendMessage({
            type: "configure-" + source.key,
            enable: !on,
            tabId: tab?.id,
            page: tab?.url,
          });
          if (!response?.ok)
            throw Error(response?.error ?? "Could not change discovery.");
          if (on) await chrome.permissions.remove(access);
          window.close();
        },
      ),
    );
  }
  if (tab?.url && pilotPage(tab.url)) {
    const access = { origins: [pilotPermission] };
    const on =
      !!(await chrome.storage.local.get("pilotDiscovery")).pilotDiscovery &&
      (await chrome.permissions.contains(access));
    app.append(
      action(
        on ? "Disable discovery on this site" : "Enable discovery on this site",
        async () => {
          if (!on && !(await chrome.permissions.request(access))) {
            notice("Site access was declined.");
            return;
          }
          const result = await chrome.runtime.sendMessage({
            type: "configure",
            enable: !on,
          });
          if (!result?.ok)
            throw Error(result?.error ?? "Could not update site access.");
          if (on) await chrome.permissions.remove(access);
          window.close();
        },
      ),
    );
  }
}
void start();
