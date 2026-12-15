import { restore } from "./backup-store";
import { bulk } from "./bulk";
import {
  browseBoard,
  captureBoardText,
  browseVerdict,
  screenedPostingUrl,
  startBrowse,
} from "./browse-board";
import {
  pilotOrigin,
  pilotPage,
  pilotPermission,
  observations,
} from "./discovery";
import { clearJobs, merge, mutate, statuses } from "./opportunity-store";
import { fields, MAX_TEXT, plainRecord, type Field } from "./core/model";
import { boardLinks } from "./core/safety-links";
import { notifyDashboard, refresh, screener } from "./screen-opportunities";
import { saveRound } from "./application-store";
import { transition, setApplicationDate, checkRevision } from "./application";
import { nextMidnight, validDate } from "./follow-up";
import { isInternship } from "./listing-matches";
import {
  readRemote,
  remoteObservations,
  remotePage,
  remotePermission,
  remoteRoutes,
} from "./remote-source";
import {
  boards,
  leverBoard,
  leverObservations,
  leverPermission,
} from "./lever-source";
const feeds = [
  {
    key: "remote",
    name: "Remote OK",
    permission: remotePermission,
    id: "remote-ok-feed",
    routes: remoteRoutes,
    accepts: remotePage,
    parse: remoteObservations,
  },
  {
    key: "lever",
    name: "Lever",
    permission: leverPermission,
    id: "lever-employer-feed",
    routes: boards.map((b) => b.url),
    accepts: (url: string) => boards.some((b) => b.url === url),
    parse: leverObservations,
  },
];
type Feed = (typeof feeds)[number];
async function feedEnabled(feed: Feed) {
  const key = feed.key + "Discovery";
  return (
    (await chrome.storage.local.get(key))[key] === true &&
    (await chrome.permissions.contains({ origins: [feed.permission] }))
  );
}
async function configureFeed(feed: Feed) {
  const { id } = feed;
  const scripts = await chrome.scripting.getRegisteredContentScripts({
    ids: [id],
  });
  if (await feedEnabled(feed)) {
    const matches =
      feed.key === "lever" &&
      !(await chrome.storage.local.get("leverExpanded")).leverExpanded
        ? boards.filter((b) => b.original).map((b) => b.url)
        : feed.routes;
    if (!scripts.length)
      await chrome.scripting.registerContentScripts([
        {
          id,
          matches,
          js: ["remote-page.js"],
          runAt: "document_idle",
        },
      ]);
    else if (
      scripts[0].matches?.length !== matches.length ||
      matches.some((url) => !scripts[0].matches?.includes(url))
    )
      await chrome.scripting.updateContentScripts([{ ...scripts[0], matches }]);
  } else if (scripts.length)
    await chrome.scripting.unregisterContentScripts({ ids: [id] });
}
async function discoverFeed(
  feed: Feed,
  tabId: number,
  page: string,
  once = false,
  internshipsOnly = false,
) {
  const accepts = once ? (url: string) => !!leverBoard(url) : feed.accepts;
  if (!accepts(page) || (!once && !(await feedEnabled(feed)))) return;
  if (
    !once &&
    feed.key === "lever" &&
    !leverBoard(page)?.original &&
    !(await chrome.storage.local.get("leverExpanded")).leverExpanded
  )
    return;
  const jobs = feed.parse(await readRemote(tabId, page, accepts), page);
  if (!jobs.length) throw Error("No identifiable postings found in this feed.");
  if ((await chrome.tabs.get(tabId)).url !== page)
    throw Error("Feed tab changed. Retry on the original page.");
  const { screen } = await screener();
  let count = 0;
  try {
    for (const item of jobs) {
      if (internshipsOnly && !isInternship(item.capture.values)) continue;
      if (!once && count % 10 === 0 && !(await feedEnabled(feed))) break;
      await mutate(
        item.id,
        (old) => {
          if (old && old.capture.source !== item.capture.source) return old;
          return screen(merge(old, item, Date.now()));
        },
        item.url,
      );
      count++;
    }
  } finally {
    if (count) {
      await updateBadge();
      notifyDashboard("updated");
    }
  }
  const name = leverBoard(page)?.name ?? feed.name;
  const result = internshipsOnly
    ? count + " internship listings checked out of " + jobs.length + " jobs."
    : count + " " + name + " listings checked.";
  if (!once && (await feedEnabled(feed)))
    await chrome.storage.local.set({ [feed.key + "Result"]: result });
  return result;
}
function runFeed(feed: Feed, tabId: number, page: string) {
  void serial(async () => {
    try {
      await discoverFeed(feed, tabId, page);
    } catch {
      if (await feedEnabled(feed))
        await chrome.storage.local.set({
          [feed.key + "Result"]:
            "Could not finish screening. Reopen the " +
            feed.name +
            " feed to retry.",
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
import { dueCounts, scheduleReminders, alarm } from "./reminders";
import { offsets } from "./interviews";
async function updateBadge() {
  try {
    const counts = await dueCounts();
    const total = counts.today + counts.overdue + counts.upcoming;
    await chrome.action.setBadgeBackgroundColor({ color: "#14586b" });
    await chrome.action.setBadgeText({
      text: total > 999 ? "999+" : total ? String(total) : "",
    });
    await chrome.action.setTitle({
      title: total
        ? `Job Lens · ${counts.overdue} overdue · ${counts.today} due today · ${counts.upcoming} upcoming alerts`
        : "Job Lens",
    });
  } catch {
    // A badge refresh failure must not turn a committed edit into a failed save.
    await chrome.action.setBadgeText({ text: "" });
    await chrome.action.setTitle({ title: "Job Lens" });
  }
  await scheduleReminders().catch(() =>
    notifyDashboard(
      "progress",
      "Check Upcoming. Desktop reminders could not be scheduled.",
    ),
  );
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
chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === alarm) void serial(updateBadge);
});
function openAgenda(id: string) {
  if (id === "job-lens-agenda")
    void chrome.tabs.create({
      url: chrome.runtime.getURL("opportunities.html#upcoming"),
    });
}
function listenForNotifications() {
  const clicked = chrome.notifications?.onClicked;
  if (clicked && !clicked.hasListener(openAgenda))
    clicked.addListener(openAgenda);
}
listenForNotifications();
chrome.permissions.onAdded.addListener((p) => {
  if (p.permissions?.includes("notifications")) listenForNotifications();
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
async function clearBrowse(tabId: number) {
  if (
    !["Risk", "Fit", "Check", "Miss", "Setup", "…"].includes(
      await chrome.action.getBadgeText({ tabId }),
    )
  )
    return;
  await chrome.action.setBadgeText({ tabId });
  await chrome.action.setBadgeBackgroundColor({ tabId, color: "#14586b" });
  await chrome.action.setTitle({
    tabId,
    title: await chrome.action.getTitle({}),
  });
}
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.url || change.status === "loading")
    void serial(() => clearBrowse(id)).catch(() => {});
  if (change.url || change.status === "complete")
    void startBrowse(tab).catch(() => {});
});
chrome.tabs.onActivated.addListener(({ tabId }) => {
  void chrome.tabs
    .get(tabId)
    .then(startBrowse)
    .catch(() => {});
});
chrome.permissions.onRemoved.addListener((p) => {
  if (p.permissions?.includes("notifications"))
    void chrome.storage.local.set({ desktopReminders: false });
  for (const origin of p.origins ?? []) {
    if (
      !browseBoard(origin.replace("*", "jobs/")) &&
      !["https://www.naukri.com/*", "https://naukri.com/*"].includes(origin)
    )
      continue;
    void chrome.tabs
      .query({})
      .then((tabs) =>
        Promise.all(
          tabs.map(async (tab) => {
            if (!tab.id) return;
            const stopped = await chrome.tabs
              .sendMessage(tab.id, { type: "stop-board", origin })
              .catch(() => false);
            if (stopped) await serial(() => clearBrowse(tab.id!));
          }),
        ),
      )
      .catch(() => {});
  }
  for (const feed of feeds)
    if (p.origins?.includes(feed.permission))
      void serial(async () => {
        await chrome.storage.local.remove([
          feed.key + "Discovery",
          feed.key + "Result",
          feed.key + "Expanded",
        ]);
        await configureFeed(feed);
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
      await Promise.all(feeds.map(configureFeed));
      await refresh();
    }),
);
chrome.storage.onChanged.addListener((changes, area) => {
  if (
    area === "local" &&
    (changes.desktopReminders || changes.reminderDefaults)
  )
    void serial(updateBadge);
  if (area === "local" && changes.profile)
    void chrome.tabs
      .query({ active: true })
      .then((tabs) => Promise.all(tabs.map(startBrowse)))
      .catch(() => {});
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
      await Promise.all(feeds.map(configureFeed));
    }),
);
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || !msg || typeof msg !== "object")
    return;
  const internal = sender.url?.startsWith(chrome.runtime.getURL(""));
  if (internal && msg.type === "start-board" && Number.isInteger(msg.tabId)) {
    chrome.tabs
      .get(msg.tabId)
      .then(startBrowse)
      .then(
        () => reply({ ok: true }),
        () => reply({ ok: false }),
      );
    return true;
  }
  if (msg.type === "browse-verdict" && sender.tab?.id && sender.frameId === 0) {
    const tabId = sender.tab.id;
    serial(async () => {
      const board = browseBoard(msg.page);
      if (
        !board ||
        !sender.url ||
        new URL(sender.url).origin !== new URL(msg.page).origin ||
        !(await chrome.permissions.contains({ origins: [board.origin] }))
      )
        return { stop: true };
      if (
        typeof msg.text !== "string" ||
        msg.text.length > MAX_TEXT ||
        (await chrome.tabs.get(tabId)).url !== msg.page
      )
        return { ok: false };
      const verdict = msg.text
        ? await browseVerdict(msg.text, boardLinks(msg.links))
        : {
            badge: "…",
            safety: [],
            postingTitle: undefined,
            title: "Job Lens · Waiting for a supported job description",
          };
      if ((await chrome.tabs.get(tabId)).url !== msg.page) return { ok: false };
      await chrome.action.setTitle({ tabId, title: verdict.title });
      await chrome.action.setBadgeBackgroundColor({
        tabId,
        color: verdict.badge === "Risk" ? "#a32222" : "#14586b",
      });
      await chrome.action.setBadgeText({ tabId, text: verdict.badge });
      return {
        ok: true,
        title: verdict.title,
        safety: verdict.safety,
        postingTitle: verdict.postingTitle,
      };
    }).then(reply, () => reply({ ok: false }));
    return true;
  }
  if (
    msg.type === "remote-feed-ready" &&
    sender.frameId === 0 &&
    sender.tab?.id &&
    sender.url
  ) {
    const feed = feeds.find((f) => f.accepts(sender.url!));
    if (feed) runFeed(feed, sender.tab.id, sender.url);
    return;
  }
  if (
    internal &&
    msg.type === "check-lever" &&
    Number.isInteger(msg.tabId) &&
    typeof msg.page === "string" &&
    leverBoard(msg.page)
  ) {
    serial(() =>
      discoverFeed(
        feeds.find((f) => f.key === "lever")!,
        msg.tabId,
        msg.page,
        true,
        msg.internshipsOnly === true,
      ),
    ).then(
      (result) => reply({ ok: true, result }),
      (e) => reply({ error: String(e) }),
    );
    return true;
  }
  const feed = internal && feeds.find((f) => msg.type === "configure-" + f.key);
  if (feed && typeof msg.enable === "boolean") {
    serial(async () => {
      const key = feed.key + "Discovery";
      if (msg.enable) {
        if (
          !(await chrome.permissions.contains({ origins: [feed.permission] }))
        )
          throw Error("Allow " + feed.name + " access first.");
        await chrome.storage.local.set({
          [key]: true,
          ...(feed.key === "lever" ? { leverExpanded: true } : {}),
        });
      } else
        await chrome.storage.local.remove([
          key,
          feed.key + "Result",
          feed.key + "Expanded",
        ]);
      try {
        await configureFeed(feed);
      } catch (e) {
        await chrome.storage.local.remove(key);
        throw e;
      }
      if (
        msg.enable &&
        Number.isInteger(msg.tabId) &&
        typeof msg.page === "string" &&
        feed.accepts(msg.page)
      )
        runFeed(feed, msg.tabId, msg.page);
    }).then(
      () => reply({ ok: true }),
      (e) => reply({ error: String(e) }),
    );
    return true;
  }
  const saveCurrent =
    internal &&
    msg.type === "save-current-match" &&
    ["/popup.html", "/panel.html"].includes(new URL(sender.url!).pathname);
  if (
    saveCurrent ||
    (msg.type === "save-listing" &&
      internal &&
      new URL(sender.url!).pathname === "/review.html")
  ) {
    serial(async () => {
      let { capture, corrections, url: postingUrl } = msg;
      if (saveCurrent) {
        if (
          !Number.isInteger(msg.tabId) ||
          typeof msg.token !== "string" ||
          !msg.token
        )
          throw Error("Open the current listing again.");
        const tab = await chrome.tabs.get(msg.tabId);
        const board = browseBoard(tab.url);
        if (
          !tab.active ||
          !board ||
          !(await chrome.permissions.contains({ origins: [board.origin] }))
        )
          throw Error("Enable screening on the active job page.");
        const snapshot = await chrome.tabs.sendMessage(
          msg.tabId,
          { type: "current-match", token: msg.token },
          { frameId: 0 },
        );
        if (
          !snapshot ||
          snapshot.token !== msg.token ||
          snapshot.page !== tab.url ||
          typeof snapshot.text !== "string" ||
          !snapshot.text.trim() ||
          snapshot.text.length > MAX_TEXT ||
          (await chrome.tabs.get(msg.tabId)).url !== snapshot.page
        )
          throw Error(
            "The listing changed. Reopen Job Lens to save the new match.",
          );
        postingUrl = screenedPostingUrl(snapshot.page);
        if (!postingUrl)
          throw Error("Open the individual posting to save its original link.");
        capture = captureBoardText(snapshot.text);
        capture.links = boardLinks(snapshot.links);
        corrections = {};
      }
      if (
        !capture ||
        !(saveCurrent
          ? capture.source === "page_card"
          : ["manual_text", "selected_text", "json_ld"].includes(
              capture.source,
            )) ||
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
      if (postingUrl) {
        if (
          typeof postingUrl !== "string" ||
          postingUrl.length > 4096 ||
          !/^https?:\/\//i.test(postingUrl)
        )
          throw Error(
            "Enter a complete HTTP or HTTPS posting URL or leave it blank.",
          );
        const address = new URL(postingUrl);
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
      let enriched = false;
      await mutate(
        id,
        (old) => {
          if (old) {
            existing = true;
            storedId = old.id;
            if (
              saveCurrent &&
              old.capture.source === "page_card" &&
              JSON.stringify(old.capture.links ?? []) !==
                JSON.stringify(capture.links)
            ) {
              old.capture.links = capture.links;
              old.updated = Date.now();
              old.profileKey = undefined;
              enriched = true;
            }
            if (
              saveCurrent &&
              old.capture.source === "page_card" &&
              !old.capture.values.employment &&
              capture.values.employment
            ) {
              old.capture.values.employment = capture.values.employment;
              old.capture.evidence.push({
                source: "page_card",
                field: "employment",
                path: "Current posting",
                excerpt: capture.values.employment,
              });
              old.updated = Date.now();
              old.profileKey = undefined;
              enriched = true;
              return screen(old);
            }
            return enriched ? screen(old) : old;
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
      if (!existing || enriched) {
        notifyDashboard("updated");
        await updateBadge();
      }
      return { ok: true, id: storedId, existing, enriched };
    }).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (internal && msg.type === "restore-applications") {
    serial(async () => {
      const result = await restore(msg);
      notifyDashboard("updated");
      await updateBadge();
      return { ok: true, ...result };
    }).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (internal && msg.type === "bulk-applications") {
    serial(async () => {
      const token = await bulk(msg);
      await updateBadge();
      notifyDashboard("updated");
      return { ok: true, token };
    }).then(reply, (e) => reply({ error: String(e) }));
    return true;
  }
  if (internal && msg.type === "edit-opportunity") {
    serial(async () => {
      if (msg.action === "clear") {
        await clearJobs();
      } else if (msg.action === "round" && typeof msg.id === "string") {
        await saveRound(msg.id, msg.value, msg.original);
      } else {
        if (typeof msg.id !== "string") throw Error("Missing opportunity.");
        const check =
          msg.action === "corrections" ? await screener() : undefined;
        await mutate(msg.id, (job) => {
          if (!job) throw Error("This opportunity has been deleted.");
          switch (msg.action) {
            case "reminders": {
              checkRevision(job, msg.original);
              const { deadline, followUp } = msg.value;
              job.reminders = {
                deadline:
                  deadline === undefined ? undefined : offsets(deadline),
                followUp:
                  followUp === undefined ? undefined : offsets(followUp),
              };
              break;
            }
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
              if (msg.original !== undefined && msg.original !== job.status)
                throw Error("The stage changed. Refresh and try again.");
              transition(job, msg.value);
              break;
            case "appliedOn":
              checkRevision(job, msg.original);
              setApplicationDate(job, msg.value);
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
      if (msg.action !== "notes") await updateBadge();
      notifyDashboard("updated");
    }).then(
      () => reply({ ok: true }),
      (e) => reply({ error: String(e) }),
    );
    return true;
  }
  if (msg.type === "refresh-opportunities" && internal) {
    serial(async () => {
      await refresh();
      await scheduleBadge();
    }).then(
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
    if (items.length) {
      await updateBadge();
      notifyDashboard("updated");
    }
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
