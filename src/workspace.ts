import { app, action, el, appearance, group, details, notice } from "./ui";
import { settings } from "./agenda-ui";
import { backupDialog } from "./backup-ui";
import { boards, manualBoards, leverPermission } from "./lever-source";
import { remotePermission, remoteUrl } from "./remote-source";
export const views = {
  upcoming: "Upcoming",
  list: "Jobs",
  board: "Applications",
  archive: "Archive",
  settings: "Settings",
};
export type View = keyof typeof views;
export function route(): View {
  const key = location.hash.slice(1).split("/")[0];
  return key === "due"
    ? "list"
    : Object.hasOwn(views, key)
      ? (key as View)
      : "upcoming";
}
const icons = {
  upcoming: "M4 5h16v15H4z M8 3v4m8-4v4M4 10h16M8 14h3m3 0h2",
  list: "M3 7h18v13H3zM8 7V4h8v3M3 12h18M11 12v2h2v-2",
  board: "M3 4h18v16H3zM9 4v16m6-16v16",
  archive: "M3 4h18v4H3zM5 8v12h14V8M10 12h4",
  settings: "M3 7h6m4 0h8M9 5h4v4H9zM3 17h11m4 0h3M14 15h4v4h-4z",
  profile: "M12 3a4 4 0 1 1 0 8a4 4 0 1 1 0-8M4 21a8 7 0 0 1 16 0",
};
export function navigation() {
  document.body.classList.add("workspace");
  const nav = el("nav"),
    items = el("div"),
    header = app.querySelector("header")!;
  nav.setAttribute("aria-label", "Workspace");
  const menu = action("Menu", () => {
    items.classList.toggle("expanded");
    menu.setAttribute(
      "aria-expanded",
      String(items.classList.contains("expanded")),
    );
  });
  menu.setAttribute("aria-expanded", "false");
  header.append(menu);
  nav.append(header, items);
  app.before(nav);
  for (const key of [
    "upcoming",
    "list",
    "board",
    "archive",
    "profile",
    "settings",
  ] as const) {
    const a = el("a", key === "profile" ? "Profile" : views[key]);
    a.href = key === "profile" ? "review.html#profile" : "#" + key;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"),
      path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", icons[key]);
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.append(path);
    a.prepend(svg);
    a.onclick = () => {
      items.classList.remove("expanded");
      menu.setAttribute("aria-expanded", "false");
    };
    items.append(a);
  }
  return (view: View) => {
    for (const a of items.querySelectorAll("a"))
      if (a.hash === "#" + view) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    const h = app.querySelector("h1")!;
    h.textContent = views[view];
    document.title = h.textContent + " · Job Lens";
    app.querySelector(".intro")!.textContent = {
      upcoming: "Your interviews, deadlines and follow-ups.",
      list: "Find a role and review your match.",
      board: "Track the jobs you’re pursuing.",
      archive: "Restore a job to resume tracking it.",
      settings: "Manage your preferences and local data.",
    }[view];
  };
}
export function preferences(clear: HTMLElement) {
  const root = el("section"),
    permissions = el("div");
  root.append(
    appearance(),
    action("Reminder defaults", settings),
    el("h2", "Automatic screening"),
    el("p", "Enable a board from its job listing. Revoke access here."),
    permissions,
    el("h2", "Discovery sources"),
  );
  async function refresh() {
    const grants = await chrome.permissions.getAll();
    permissions.replaceChildren();
    for (const origin of grants.origins ?? []) {
      if (!/linkedin|indeed|internshala|naukri|unstop/.test(origin)) continue;
      permissions.append(
        action("Disable " + new URL(origin).hostname, async () => {
          await chrome.permissions.remove({ origins: [origin] });
          await refresh();
        }),
      );
    }
    if (!permissions.childElementCount)
      permissions.append(el("small", "No job boards enabled."));
  }
  void refresh();
  for (const [name, key, permission] of [
    ["Remote OK", "remote", remotePermission],
    ["Lever", "lever", leverPermission],
  ] as const) {
    const access = { origins: [permission] };
    const toggle = action(name, async () => {
      const enable = toggle.getAttribute("aria-pressed") !== "true";
      if (enable && !(await chrome.permissions.request(access))) {
        notice("Access declined.");
        return;
      }
      const result = await chrome.runtime.sendMessage({
        type: "configure-" + key,
        enable,
      });
      if (!result?.ok)
        throw Error(result?.error || "Could not update discovery.");
      if (!enable) await chrome.permissions.remove(access);
      update(enable);
    });
    function update(on: boolean) {
      toggle.textContent = (on ? "Disable " : "Enable ") + name + " discovery";
      toggle.setAttribute("aria-pressed", String(on));
    }
    void chrome.storage.local
      .get(key + "Discovery")
      .then(async (p) =>
        update(
          !!p[key + "Discovery"] && (await chrome.permissions.contains(access)),
        ),
      );
    root.append(group(toggle));
  }
  root.append(
    el(
      "p",
      "Enabled feeds import roles when opened. One-time feeds require a separate check.",
    ),
    details(
      "Open a feed",
      group(
        ...[
          { name: "Remote OK", url: remoteUrl },
          ...boards,
          ...manualBoards,
        ].map((b) =>
          action(b.name, async () => {
            await chrome.tabs.create({ url: b.url });
          }),
        ),
      ),
    ),
    el("h2", "Local data"),
    group(action("Backup and restore", backupDialog), clear),
  );
  return root;
}
