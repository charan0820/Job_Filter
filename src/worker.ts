import {
  pilotOrigin,
  pilotPage,
  pilotPermission,
  observations,
} from "./discovery";
import {
  clearJobs,
  followUpCounts,
  merge,
  mutate,
  statuses,
} from "./opportunity-store";
import { fields, MAX_TEXT, plainRecord, type Field } from "./core/model";
import { notifyDashboard, refresh, screener } from "./screen-opportunities";
import { localDay, nextMidnight, validDate } from "./follow-up";
import {
  readRemote,
  remoteObservations,
  remotePage,
  remotePermission,
  remoteRoutes,
} from "./remote-source";
const remoteAccess = { origins: [remotePermission] };
async function remoteEnabled() {
  return (
    (await chrome.storage.local.get("remoteDiscovery")).remoteDiscovery ===
      true && (await chrome.permissions.contains(remoteAccess))
  );
}
async function configureRemote() {
  const id = "remote-ok-feed";
  const scripts = await chrome.scripting.getRegisteredContentScripts({
    ids: [id],
  });
  if (await remoteEnabled()) {
    if (!scripts.length)
      await chrome.scripting.registerContentScripts([
        {
          id,
          matches: remoteRoutes,
          js: ["remote-page.js"],
          runAt: "document_idle",
        },
      ]);
  } else if (scripts.length)
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
}
async function discoverRemote(tabId: number, page: string) {
  if (!remotePage(page) || !(await remoteEnabled())) return;
  const jobs = remoteObservations(await readRemote(tabId, page));
  if (!jobs.length) throw Error("No valid Remote OK posting IDs found.");
  if ((await chrome.tabs.get(tabId)).url !== page || !(await remoteEnabled()))
    return;
  const { screen } = await screener();
  let count = 0;
  try {
    for (const item of jobs) {
      if (count % 10 === 0 && !(await remoteEnabled())) break;
      await mutate(
        item.id,
        (old) => {
          if (old && old.capture.source !== "public_feed") return old;
          return screen(merge(old, item, Date.now()));
        },
        item.url,
      );
      count++;
    }
  } finally {
    if (count) notifyDashboard("updated");
  }
  if (await remoteEnabled())
    await chrome.storage.local.set({
      remoteResult: count + " Remote OK listings checked on the last visit.",
    });
}
function runRemote(tabId: number, page: string) {
  void serial(async () => {
    try {
      await discoverRemote(tabId, page);
    } catch {
      if (await remoteEnabled())
        await chrome.storage.local.set({
          remoteResult:
            "Could not finish screening. Reopen the Remote OK feed to retry.",
        });
    }
  });
}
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
const dayAlarm = "follow-up-midnight";
async function updateBadge() {
  try {
    const counts = await followUpCounts(localDay());
    const total = counts.today + counts.overdue;
    await chrome.action.setBadgeBackgroundColor({ color: "#14586b" });
    await chrome.action.setBadgeText({
      text: total > 999 ? "999+" : total ? String(total) : "",
    });
    await chrome.action.setTitle({
      title: total
        ? `Job Lens · ${counts.overdue} overdue · ${counts.today} due today`
        : "Job Lens",
    });
  } catch {
    // A badge refresh failure must not turn a committed edit into a failed save.
    await chrome.action.setBadgeText({ text: "" });
    await chrome.action.setTitle({ title: "Job Lens" });
  }
}
async function scheduleBadge() {
  await chrome.alarms.create(dayAlarm, {
    when: nextMidnight(new Date()).getTime(),
  });
  if (
    (await indexedDB.databases()).some(
      (db) => db.name === "job-lens-opportunities",
    )
  )
    await updateBadge();
}
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === dayAlarm)
    void serial(async () => {
      await scheduleBadge();
      await refresh();
    });
});
chrome.runtime.onStartup.addListener(() => void serial(scheduleBadge));
chrome.runtime.onInstalled.addListener(() => void serial(scheduleBadge));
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
  if (p.origins?.includes(remotePermission))
    void serial(async () => {
      await chrome.storage.local.remove(["remoteDiscovery", "remoteResult"]);
      await configureRemote();
    });
  if (p.origins?.includes(pilotPermission))
    void serial(async () => {
      await chrome.storage.local.remove("pilotDiscovery");
      await configure();
    });
});
chrome.runtime.onStartup.addListener(
  () =>
    void serial(async () => {
      await configure();
      await configureRemote();
      await refresh();
    }),
);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.profile)
    void serial(refresh).catch((e) =>
      notifyDashboard(
        "progress",
        "Could not refresh opportunities. " + String(e),
      ),
    );
});
chrome.runtime.onInstalled.addListener(
  () =>
    void serial(async () => {
      await chrome.storage.local.setAccessLevel({
        accessLevel: "TRUSTED_CONTEXTS",
      });
      await configure();
      await configureRemote();
    }),
);
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg !== "object")
    return;
  const internal = sender.url?.startsWith(chrome.runtime.getURL(""));
  if (
    msg.type === "remote-feed-ready" &&
    sender.frameId === 0 &&
    sender.tab?.id &&
    sender.url &&
    remotePage(sender.url)
  ) {
    runRemote(sender.tab.id, sender.url);
    return;
  }
  if (
    msg.type === "configure-remote" &&
    internal &&
    typeof msg.enable === "boolean"
  ) {
    serial(async () => {
      if (msg.enable) {
        if (!(await chrome.permissions.contains(remoteAccess)))
          throw Error("Allow Remote OK access first.");
        await chrome.storage.local.set({ remoteDiscovery: true });
      } else
        await chrome.storage.local.remove(["remoteDiscovery", "remoteResult"]);
      try {
        await configureRemote();
      } catch (e) {
        await chrome.storage.local.remove("remoteDiscovery");
        throw e;
      }
      if (
        msg.enable &&
        Number.isInteger(msg.tabId) &&
        typeof msg.page === "string" &&
        remotePage(msg.page)
      )
        runRemote(msg.tabId, msg.page);
    }).then(
      () => reply({ ok: true }),
      (e) => reply({ error: String(e) }),
    );
    return true;
  }
  if (
    msg.type === "save-listing" &&
    internal &&
    new URL(sender.url!).pathname === "/review.html"
  ) {
    serial(async () => {
      const { capture, corrections } = msg;
      if (
        !capture ||
        !["manual_text", "selected_text", "json_ld"].includes(capture.source) ||
        !plainRecord(capture.values) ||
        !Array.isArray(capture.evidence) ||
        !plainRecord(corrections) ||
        Object.entries(corrections).some(
          ([field, value]) =>
            !fields.includes(field as Field) ||
            typeof value !== "string" ||
            value.length > MAX_TEXT,
        )
      )
        throw Error("Invalid worksheet.");
      let url = "";
      let identity = JSON.stringify([
        capture.values,
        corrections.title,
        corrections.employer,
      ]);
      if (msg.url) {
        if (
          typeof msg.url !== "string" ||
          msg.url.length > 4096 ||
          !/^https?:\/\//i.test(msg.url)
        )
          throw Error(
            "Enter a complete HTTP or HTTPS posting URL or leave it blank.",
          );
        const address = new URL(msg.url);
        if (address.username || address.password)
          throw Error("Remove credentials from the posting URL.");
        url = address.href;
        for (const key of [...address.searchParams.keys()])
          if (/^utm_/i.test(key)) address.searchParams.delete(key);
        identity = address.href;
      }
      const hash = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(identity),
      );
      const id =
        "manual:" +
        Array.from(new Uint8Array(hash), (b) =>
          b.toString(16).padStart(2, "0"),
        ).join("");
      const { screen } = await screener();
      let storedId = id;
      let existing = false;
      await mutate(
        id,
        (old) => {
          if (old) {
            existing = true;
            storedId = old.id;
            return old;
          }
          const job = merge(
            undefined,
            { id, url, capture, detail: false },
            Date.now(),
          );
          job.status = "Saved";
          job.corrections = corrections as typeof job.corrections;
          return screen(job);
        },
        url,
      );
      if (!existing) notifyDashboard("updated");
      return { ok: true, id: storedId, existing };
    }).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (internal && msg.type === "edit-opportunity") {
    serial(async () => {
      if (msg.action === "clear") {
        await clearJobs();
      } else {
        if (typeof msg.id !== "string") throw Error("Missing opportunity.");
        const check =
          msg.action === "corrections" ? await screener() : undefined;
        await mutate(msg.id, (job) => {
          if (!job) throw Error("This opportunity has been deleted.");
          switch (msg.action) {
            case "followUp": {
              const date = msg.value;
              if (typeof date !== "string" || (date && !validDate(date)))
                throw Error("Choose a valid follow-up date.");
              if (
                (job.followUp ?? "") !== msg.original &&
                (job.followUp ?? "") !== date
              )
                throw Error(
                  "Another tab changed this date. Reopen the follow-up to see it.",
                );
              if (date) job.followUp = date;
              else delete job.followUp;
              break;
            }
            case "notes":
              if (typeof msg.value !== "string" || msg.value.length > MAX_TEXT)
                throw Error("Enter up to 64,000 characters of notes.");
              if ((job.notes ?? "") !== msg.original && job.notes !== msg.value)
                throw Error(
                  "Notes changed in another tab. Copy your draft before reopening the saved notes.",
                );
              if (msg.value.trim()) job.notes = msg.value;
              else delete job.notes;
              break;
            case "delete":
              return undefined;
            case "status":
              if (!statuses.includes(msg.value))
                throw Error("Unknown application status.");
              job.status = msg.value;
              break;
            case "closed":
              if (typeof msg.value !== "boolean")
                throw Error("Unknown availability.");
              job.manualClosed = msg.value;
              break;
            case "corrections": {
              if (!plainRecord(msg.value) || !plainRecord(msg.original))
                throw Error("Invalid worksheet changes.");
              for (const [key, value] of Object.entries(msg.value)) {
                const field = key as Field;
                if (
                  !fields.includes(field) ||
                  (value !== null &&
                    (typeof value !== "string" || value.length > MAX_TEXT))
                )
                  throw Error("Invalid corrected field.");
                if (
                  (job.corrections[field] ?? null) !==
                  (msg.original[field] ?? null)
                )
                  throw Error(
                    "Another worksheet changed this field. Reopen the opportunity to review it.",
                  );
                if (value === null) delete job.corrections[field];
                else job.corrections[field] = value;
              }
              if (Object.keys(msg.value).length) {
                delete job.profileKey;
                check!.screen(job);
              }
              break;
            }
            default:
              throw Error("Unknown opportunity action.");
          }
          return job;
        });
      }
      if (["followUp", "delete", "clear"].includes(msg.action))
        await updateBadge();
      notifyDashboard("updated");
    }).then(
      () => reply({ ok: true }),
      (e) => reply({ error: String(e) }),
    );
    return true;
  }
  if (msg.type === "refresh-opportunities" && internal) {
    serial(refresh).then(
      () => reply({ ok: true }),
      (e) => reply({ error: String(e) }),
    );
    return true;
  }
  if (msg.type === "configure" && internal) {
    serial(async () => {
      if (msg.enable === true && !(await chrome.permissions.contains(access)))
        throw Error("Allow access to the pilot before enabling discovery.");
      if (msg.enable === true)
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
    new URL(sender.url).origin !== pilotOrigin ||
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
  }).then(reply, (e) => {
    notifyDashboard(
      "progress",
      "Discovery could not save this page. " + String(e),
    );
    reply({ error: String(e) });
  });
  return true;
});
