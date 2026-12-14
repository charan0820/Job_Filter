import { el, action, label, group, select } from "./ui";
import { validate, preview } from "./backup";
import { serialize, deserialize, maxBytes } from "./backup-crypto";
import { snapshot, exportData } from "./backup-store";
import { localDay } from "./follow-up";
import type { Opportunity } from "./opportunity-store";
function field(type: string) {
  const input = el("input");
  input.type = type;
  return input;
}
function describe(j: Opportunity) {
  return [
    j.corrections.title || j.capture.values.title || "Untitled",
    j.corrections.employer || j.capture.values.employer,
    j.status,
    j.archivedAt ? "Archived" : "",
    new Date(j.updated).toLocaleString(),
  ]
    .filter(Boolean)
    .join(" · ");
}
export function backupDialog() {
  const dialog = el("dialog", undefined, "application-panel"),
    message = el("p"),
    previewArea = el("section");
  message.setAttribute("role", "status");
  dialog.setAttribute("aria-label", "Backup and restore");
  const plain = field("checkbox"),
    include = field("checkbox"),
    password = field("password"),
    repeat = field("password"),
    unlock = field("password"),
    file = field("file");
  file.accept = ".json,application/json";
  const passwords = group(
    label("New password", password),
    label("Confirm password", repeat),
  );
  plain.onchange = () => {
    passwords.hidden = plain.checked;
    password.value = repeat.value = "";
  };
  function run(name: string, fn: () => Promise<void>) {
    return action(name, async () => {
      message.textContent = "Working…";
      try {
        await fn();
      } catch (e) {
        message.textContent =
          e instanceof SyntaxError
            ? "Could not read the backup JSON."
            : String(e);
      }
      message.scrollIntoView({ block: "nearest" });
    });
  }
  const download = run("Download backup", async () => {
    if (
      !plain.checked &&
      (password.value.length < 10 || password.value !== repeat.value)
    )
      throw Error(
        "Use at least 10 characters and enter the same password twice.",
      );
    if (
      plain.checked &&
      !confirm(
        "Anyone with this file can read your notes and meeting links. Download plain JSON?",
      )
    ) {
      message.textContent = "Cancelled.";
      return;
    }
    const data = await serialize(
      await exportData(include.checked),
      plain.checked ? undefined : password.value,
    );
    const a = el("a");
    a.href = URL.createObjectURL(
      new Blob([data], { type: "application/json" }),
    );
    a.download =
      "job-lens-" +
      localDay() +
      (plain.checked ? ".plain" : ".protected") +
      ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 15000);
    password.value = repeat.value = "";
    message.textContent = "Backup prepared. Check your downloads.";
  });
  file.onchange = () => {
    previewArea.replaceChildren();
    message.textContent = "";
  };
  let generation = 0;
  file.addEventListener("change", () => generation++);
  const inspect = run("Preview merge", async () => {
    previewArea.replaceChildren();
    const selected = file.files?.[0],
      version = generation;
    if (!selected || selected.size > maxBytes * 1.34)
      throw Error("Choose a Job Lens backup up to 53.6 MiB.");
    const pack = validate(
      await deserialize(await selected.text(), unlock.value),
    );
    unlock.value = "";
    const local = await snapshot(),
      plan = preview(local, pack);
    if (version !== generation || !dialog.open) return;
    const existing = new Map(local.jobs.map((j) => [j.id, j]));
    const replace = new Set<string>();
    message.textContent =
      plan.filter((r) => r.kind === "new").length +
      " new · " +
      plan.filter((r) => r.kind === "conflict").length +
      " conflicts · " +
      plan.filter((r) => r.kind === "same").length +
      " unchanged";
    previewArea.append(
      el(
        "p",
        "New records will be added. Replacing a record also replaces its notes, history and interviews.",
      ),
    );
    for (const [i, row] of plan.entries()) {
      if (row.kind !== "conflict") continue;
      const choice = select(
        { keep: "Keep current", replace: "Use backup" },
        "keep",
      );
      choice.setAttribute("aria-label", "Resolve conflict " + (i + 1));
      choice.onchange = () => {
        if (choice.value === "replace") replace.add(row.id);
        else replace.delete(row.id);
      };
      const section = el("article", undefined, "result-row");
      section.append(
        el("p", "Current · " + describe(existing.get(row.localId!)!)),
        el("p", "Backup · " + describe(pack.jobs[i]!)),
        choice,
      );
      previewArea.append(section);
    }
    const settings = field("checkbox");
    if (pack.settings)
      previewArea.append(
        label("Replace preferences and any included profile", settings),
      );
    previewArea.append(
      run("Merge backup", async () => {
        if (
          !confirm(
            "Add " +
              plan.filter((r) => r.kind === "new").length +
              " records and replace " +
              replace.size +
              " local records" +
              (settings.checked ? " and restore settings" : "") +
              "?",
          )
        ) {
          message.textContent = "Cancelled.";
          return;
        }
        const response = await chrome.runtime.sendMessage({
          type: "restore-applications",
          pack,
          plan,
          replace: [...replace],
          settings: settings.checked,
        });
        if (!response?.ok)
          throw Error(response?.error || "Could not merge backup.");
        previewArea.replaceChildren();
        file.value = "";
        message.textContent =
          response.warning ||
          "Merged " +
            response.count +
            " records." +
            (settings.checked
              ? " Reopen Opportunities to use restored preferences."
              : "");
      }),
    );
  });
  dialog.append(
    el("h2", "Backup and restore"),
    el(
      "p",
      "Includes all opportunities, archives, notes, history and interviews. Keep your password safe. It cannot be recovered.",
    ),
    label("Include profile and preferences", include),
    label("Use plain JSON without password protection", plain),
    passwords,
    download,
    el("h3", "Restore from file"),
    label("Backup file", file),
    label("Backup password (leave blank for plain JSON)", unlock),
    inspect,
    message,
    previewArea,
    action("Close backup", () => dialog.close()),
  );
  dialog.onclose = () => {
    password.value = repeat.value = unlock.value = "";
    dialog.remove();
  };
  document.body.append(dialog);
  dialog.showModal();
}
