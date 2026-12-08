import {
  pilotOrigin,
  pilotPage,
  pilotPermission,
  observations,
} from "./discovery";
import { merge, mutate } from "./opportunity-store";
import { notifyDashboard, refresh, screener } from "./screen-opportunities";
const access = { origins: [pilotPermission] };
const enabled = async () =>
  !!(await chrome.storage.local.get("pilotDiscovery")).pilotDiscovery &&
  (await chrome.permissions.contains(access));
let queue = Promise.resolve();
function serial<T>(work: () => Promise<T>) {
  const task = queue.then(work);
  queue = task.then(
    () => {},
    () => {},
  );
  return task;
}
async function configure() {
  const id = "local-careers-pilot";
  const existing = await chrome.scripting.getRegisteredContentScripts({
    ids: [id],
  });
  if (await enabled()) {
    if (!existing.length)
      await chrome.scripting.registerContentScripts([
        {
          id,
          matches: [pilotPermission],
          js: ["discover-page.js"],
          runAt: "document_idle",
        },
      ]);
    for (const tab of await chrome.tabs.query({ url: pilotPermission }))
      if (tab.id && tab.url && pilotPage(tab.url))
        await chrome.scripting
          .executeScript({
            target: { tabId: tab.id },
            files: ["discover-page.js"],
          })
          .catch(() => {});
  } else {
    if (existing.length)
      await chrome.scripting.unregisterContentScripts({ ids: [id] });
    for (const t of await chrome.tabs.query({}))
      if (t.id)
        await chrome.tabs
          .sendMessage(t.id, { type: "stop-discovery" })
          .catch(() => {});
  }
}
chrome.permissions.onRemoved.addListener((p) => {
  if (p.origins?.includes(pilotPermission))
    void serial(async () => {
      await chrome.storage.local.remove("pilotDiscovery");
      await configure();
    });
});
chrome.runtime.onStartup.addListener(() => void serial(configure));
chrome.runtime.onInstalled.addListener(() => void serial(configure));
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg !== "object")
    return;
  const internal = sender.url?.startsWith(chrome.runtime.getURL(""));
  if (msg.type === "refresh-opportunities" && internal) {
    serial(refresh).then(
      () => reply({ ok: true }),
      (e) => reply({ error: String(e) }),
    );
    return true;
  }
  if (msg.type === "configure" && internal) {
    serial(async () => {
      if (msg.enable === true && (await chrome.permissions.contains(access)))
        await chrome.storage.local.set({ pilotDiscovery: true });
      else await chrome.storage.local.remove("pilotDiscovery");
      await configure();
    }).then(
      () => reply({ ok: true }),
      (e) => reply({ error: String(e) }),
    );
    return true;
  }
  if (
    msg.type !== "discovery" ||
    sender.frameId !== 0 ||
    !sender.tab?.id ||
    !sender.url ||
    !pilotPage(sender.url) ||
    !pilotPage(msg.page) ||
    new URL(msg.page).origin !== pilotOrigin
  )
    return;
  const tabId = sender.tab.id;
  serial(async () => {
    if (!(await enabled())) return { disabled: true };
    const tab = await chrome.tabs.get(tabId);
    if (tab.url !== msg.page) return { ok: false };
    const items = observations(msg, msg.page);
    if (items.length)
      notifyDashboard("progress", "Screening discovered listings…");
    const { screen } = await screener();
    for (const item of items) {
      await mutate(
        item.id,
        (old) => screen(merge(old, item, Date.now())),
        item.url,
      );
    }
    if (items.length) notifyDashboard("updated");
    return { ok: true };
  }).then(reply, (e) => reply({ error: String(e) }));
  return true;
});
