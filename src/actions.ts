import { action, el, label } from "./ui";
export function commands() {
  const dialog = el("dialog", undefined, "commands"),
    search = el("input"),
    results = el("div"),
    status = el("small");
  search.type = "search";
  search.placeholder = "Search actions";
  status.setAttribute("role", "status");
  dialog.setAttribute("aria-label", "Actions");
  dialog.append(
    label("Find an action", search),
    status,
    results,
    action("Close menu", () => dialog.close()),
  );
  document.body.append(dialog);
  const shortcut = navigator.platform.includes("Mac") ? "⌘ K" : "Ctrl + K";
  const trigger = action("Actions · " + shortcut, open);
  trigger.setAttribute("aria-keyshortcuts", "Control+k Meta+k");
  document.querySelector("nav div")!.append(trigger);
  function open() {
    if (document.querySelector("dialog:modal")) return;
    const pane = document.querySelector(".job-pane[open]");
    const commands = new Map<string, () => void>();
    if (!pane) {
      for (const a of document.querySelectorAll<HTMLAnchorElement>("nav a"))
        commands.set("Go to " + a.textContent, () => a.click());
      const search = document.querySelector<HTMLInputElement>(
        'main input[type="search"]',
      );
      if (search?.checkVisibility())
        commands.set("Search jobs", () => search.focus());
    }
    for (const b of (
      pane ?? document.querySelector("main")!
    ).querySelectorAll<HTMLElement>("button,summary")) {
      if (!b.checkVisibility() || b.matches(":disabled")) continue;
      const title = b.textContent?.trim();
      if (!title || /delete|clear opportunities/i.test(title)) continue;
      const row = b.closest("article");
      if (
        row &&
        !/Application details|follow-up|notes|Archive job|Restore job/.test(
          title,
        ) &&
        !b.matches(".card-title,.event>button")
      )
        continue;
      const prefix = row?.querySelector("h2")?.textContent;
      const name = prefix ? title + " · " + prefix : title;
      let key = name,
        n = 1;
      while (commands.has(key)) key = name + " (" + ++n + ")";
      commands.set(key, () => {
        b.focus();
        b.click();
      });
    }
    const render = () => {
      results.replaceChildren();
      const q = search.value.toLowerCase().trim();
      let count = 0;
      for (const [name, run] of commands)
        if (name.toLowerCase().includes(q)) {
          if (count++ < 30)
            results.append(
              action(name, () => {
                dialog.close();
                run();
              }),
            );
        }
      status.textContent = count
        ? count + " matches · ↑ ↓ to navigate · Enter to run"
        : "No matching actions";
    };
    search.value = "";
    search.oninput = render;
    render();
    dialog.showModal();
    search.focus();
  }
  dialog.onkeydown = (e) => {
    const list = Array.from(results.querySelectorAll("button"));
    if (e.key === "Enter" && e.target === search) {
      e.preventDefault();
      list[0]?.click();
    }
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      const i = list.indexOf(document.activeElement as HTMLButtonElement);
      (list[i + (e.key === "ArrowDown" ? 1 : -1)] ?? search).focus();
    }
  };
  document.addEventListener("keydown", (e) => {
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key.toLowerCase() === "k" &&
      !e.shiftKey &&
      !e.altKey &&
      !e.isComposing &&
      !(
        e.target instanceof Element &&
        e.target.closest("input,textarea,select,[contenteditable]")
      ) &&
      !document.querySelector("dialog:modal")
    ) {
      e.preventDefault();
      open();
    }
  });
}
