import { app, action, notice, screen, el, digest } from "./ui";
import { loadProfile } from "./profile";
import { pilotPage, pilotPermission } from "./discovery";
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
    action("Opportunities", async () => {
      await chrome.tabs.create({
        url: chrome.runtime.getURL("opportunities.html"),
      });
      window.close();
    }),
    action(saved ? "Edit profile" : "Set up profile", () => open("profile")),
    action("Try a sample", () => open("sample")),
    el(
      "p",
      "Your profile stays on this device. Capture reads the page only when you ask.",
      "hint",
    ),
  );
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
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
