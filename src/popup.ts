import { app, action, notice, screen, el, digest } from "./ui";
import { loadProfile } from "./profile";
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
    action(saved ? "Edit profile" : "Set up profile", () => open("profile")),
    action("Try a sample", () => open("sample")),
    el(
      "p",
      "Your profile stays on this device. Capture reads the page only when you ask.",
      "hint",
    ),
  );
}
void start();
