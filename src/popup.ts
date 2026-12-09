import { app, action, notice, screen, el, digest } from "./ui";
import { loadProfile } from "./profile";
import { pilotPage, pilotPermission } from "./discovery";
import { localDay } from "./follow-up";
import { followUpCounts } from "./opportunity-store";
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
  if (tab?.id && tab.url === "https://remoteok.com/api") {
    dashboard.before(
      action("Preview Remote OK jobs", () => open("import/" + tab.id)),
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
  } else
    app.append(
      el(
        "small",
        "Automatic discovery is available on the local careers pilot. You can still capture or paste a listing.",
      ),
    );
}
void start();
