import { app, action, notice, screen, el, digest } from "./ui";
import { loadProfile } from "./profile";
import { pilotPage, pilotPermission } from "./discovery";
import { localDay } from "./follow-up";
import { followUpCounts } from "./opportunity-store";
import { remotePage, remotePermission, remoteUrl } from "./remote-source";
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
    const counts = await followUpCounts(localDay());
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
    url: chrome.runtime.getURL("review.html#" + route),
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
  const dashboard = action("Opportunities", () => openDashboard());
  app.append(
    el(
      "p",
      saved ? "Profile saved on this device" : "No profile configured",
      "profile-status",
    ),
    action(
      "Capture current listing",
      async () => {
        const [tab] = await chrome.tabs.query({
          active: true,
          currentWindow: true,
        });
        if (!tab?.id || !tab.url) {
          await open("unavailable");
          return;
        }
        await open("capture/" + tab.id + "/" + (await digest(tab.url)));
      },
      true,
    ),
    action("Paste a listing", () => open("paste")),
    action("Import multiple listings", () => open("import")),
    dashboard,
    action(saved ? "Edit profile" : "Set up profile", () => open("profile")),
    action("Try a sample", () => open("sample")),
    el(
      "p",
      "Your profile and discovered opportunities stay on this device.",
      "hint",
    ),
  );
  void showFollowUps(dashboard);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const feed = tab?.id && tab.url && remotePage(tab.url);
  const remote = await chrome.storage.local.get([
    "remoteDiscovery",
    "remoteResult",
  ]);
  const accessRemote = { origins: [remotePermission] };
  const onRemote =
    remote.remoteDiscovery === true &&
    (await chrome.permissions.contains(accessRemote));
  if (feed) {
    dashboard.before(
      action("Preview Remote OK jobs", () => open("import/" + tab.id)),
    );
  }
  if (feed || onRemote) {
    app.append(
      el(
        "small",
        onRemote
          ? typeof remote.remoteResult === "string"
            ? remote.remoteResult
            : "Remote OK discovery is on."
          : "With site access, Job Lens saves and ranks up to 100 jobs each time you open a Remote OK feed. Other pages are skipped.",
      ),
      action(
        onRemote ? "Disable Remote OK discovery" : "Enable Remote OK discovery",
        async () => {
          if (!onRemote && !(await chrome.permissions.request(accessRemote))) {
            notice("Access declined. You can still preview jobs manually.");
            return;
          }
          const result = await chrome.runtime.sendMessage({
            type: "configure-remote",
            enable: !onRemote,
            tabId: tab?.id,
            page: tab?.url,
          });
          if (!result?.ok)
            throw Error(
              result?.error ?? "Could not change Remote OK discovery.",
            );
          if (onRemote) await chrome.permissions.remove(accessRemote);
          window.close();
        },
      ),
    );
  }
  if (!feed)
    app.append(
      action("Open Remote OK feed", async () => {
        await chrome.tabs.create({ url: remoteUrl });
        window.close();
      }),
    );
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
  } else if (!feed)
    app.append(
      el(
        "small",
        "Use capture or paste on this page. Automatic discovery supports the Remote OK feed and the local careers pilot.",
      ),
    );
}
void start();
