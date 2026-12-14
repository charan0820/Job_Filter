import { compareJobs, titleOf } from "./comparison";
import type { RankedJobs } from "./rank-presets";
import type { Opportunity } from "./opportunity-store";
import { el, action, details, group, label } from "./ui";
import { externalLink, safetyPanel } from "./safety-ui";

export function comparisonControls() {
  const ids = new Set<string>();
  let ranked: RankedJobs = new Map();
  let related = new Set<string>();
  const tray = el("section", undefined, "compare-tray");
  const count = el("span");
  count.setAttribute("role", "status");
  const picks = el("div", undefined, "picks");
  const buttons = new Map<string, HTMLInputElement>();
  const view = el("dialog", undefined, "comparison");
  view.setAttribute("aria-label", "Compare jobs");
  const differences = el("input");
  differences.type = "checkbox";
  differences.checked = true;
  const frame = el("div", undefined, "comparison-scroll");
  frame.tabIndex = 0;
  frame.setAttribute("role", "region");
  frame.setAttribute("aria-label", "Job comparison table");
  const message = el("p", undefined, "hint");
  const back = action("Back to opportunities", () => view.close());
  view.append(
    group(
      back,
      el("h2", "Compare jobs"),
      label("Differences only", differences),
    ),
    message,
    frame,
  );
  document.body.append(view);
  const compare = action(
    "Compare jobs",
    () => {
      differences.checked = true;
      render();
      view.showModal();
      frame.scrollTo(0, 0);
    },
    true,
  );
  const clear = action("Clear selection", () => {
    const first = buttons.get([...ids][0]);
    ids.clear();
    sync();
    first?.focus({ preventScroll: true });
  });
  tray.append(group(count, compare, clear), picks);
  function selected() {
    return [...ids].map((id) => ranked.get(id)!.job);
  }
  function remove(id: string) {
    ids.delete(id);
    sync();
    if (ids.size)
      (compare.disabled ? clear : compare).focus({ preventScroll: true });
    else buttons.get(id)?.focus({ preventScroll: true });
  }
  function sync() {
    tray.hidden = !ids.size;
    compare.disabled = ids.size < 2;
    count.textContent =
      ids.size === 4
        ? "4 of 4 selected. Remove one to add another."
        : ids.size +
          " of 4 selected" +
          (ids.size === 1 ? " · Choose at least two" : "");
    picks.replaceChildren(
      ...selected().map((j) => {
        const name = titleOf(j);
        const button = action(name + " ×", () => remove(j.id));
        button.title = name;
        button.setAttribute(
          "aria-label",
          "Remove " + name + " from comparison",
        );
        return button;
      }),
    );
    for (const [id, box] of buttons) {
      box.checked = ids.has(id);
      box.disabled = !box.checked && ids.size >= 4;
    }
    if (view.open) {
      if (ids.size < 2) view.close();
      else render();
    }
  }
  function checkbox(job: Opportunity) {
    const box = el("input");
    box.type = "checkbox";
    box.setAttribute("aria-label", "Compare " + titleOf(job));
    buttons.set(job.id, box);
    box.onchange = () => {
      if (!box.checked) ids.delete(job.id);
      else if (ids.size < 4) ids.add(job.id);
      sync();
    };
    return label("Compare", box);
  }
  function render() {
    const jobs = selected();
    const rows = compareJobs([...ids], ranked);
    const same = rows.filter((row) => !row.different).length;
    message.textContent =
      (differences.checked
        ? (same === rows.length ? "No differences found. " : "") +
          same +
          " shared rows hidden. "
        : "Showing all criteria. ") +
      "Monthly pay is multiplied by 12. Different currencies stay separate.";
    const table = el("table");
    table.setAttribute("aria-label", "Selected opportunities");
    const head = table.createTHead().insertRow();
    for (const [index, name] of ["Criterion", ...jobs.map(titleOf)].entries()) {
      const th = el("th");
      th.append(el("span", name));
      th.scope = "col";
      const job = jobs[index - 1];
      if (job) {
        const source = job.url ? new URL(job.url).hostname : "Manual entry";
        const risk = job.evaluation!.safety[0]?.severity;
        th.append(
          el(
            "small",
            source +
              (risk === "urgent"
                ? " · Urgent warning"
                : risk === "caution"
                  ? " · Caution"
                  : ""),
          ),
        );
      }
      head.append(th);
    }
    const body = table.createTBody();
    function row(title: string) {
      const tr = body.insertRow();
      const th = el("th", title);
      th.scope = "row";
      tr.append(th);
      return tr;
    }
    for (const data of rows) {
      if (differences.checked && !data.different) continue;
      const tr = row(data.label);
      data.cells.forEach((cell, i) => {
        const td = tr.insertCell();
        const findings = jobs[i].evaluation!.safety;
        if (data.label === "Job safety" && findings.length)
          td.append(safetyPanel(findings, true));
        else td.append(el("span", cell.text));
        const evidence = [
          ...new Set(
            cell.evidence?.map(
              (e) =>
                (e.source === "user_correction" ? "Your correction · " : "") +
                e.excerpt,
            ),
          ),
        ];
        if (cell.notes?.length || evidence.length)
          td.append(
            details(
              "Details",
              ...(cell.notes ?? []).map((n) => el("p", n)),
              ...evidence.map((text) => el("blockquote", text)),
            ),
          );
      });
    }
    const links = row("Review");
    for (const j of jobs) {
      const cell = links.insertCell();
      if (related.has(j.id))
        cell.append(
          el(
            "p",
            "Possible duplicate or repost. Check prior applications.",
            "warning",
          ),
        );
      const review = el("a", "Review evidence");
      review.href = "review.html#opportunity/" + encodeURIComponent(j.id);
      review.target = "_blank";
      review.rel = "noopener noreferrer";
      cell.append(review);
      if (j.url)
        cell.append(
          externalLink("Original posting", j.url, j.evaluation!.safety),
        );
      if (j.apply && j.apply !== j.url)
        cell.append(
          externalLink("Open application", j.apply, j.evaluation!.safety),
        );
    }
    frame.replaceChildren(table);
  }
  differences.onchange = render;
  function update(entries: RankedJobs, duplicates: Set<string>) {
    ranked = entries;
    related = duplicates;
    for (const id of ids) if (!ranked.has(id)) ids.delete(id);
    sync();
  }
  return { tray, checkbox, update, resetRows: () => buttons.clear() };
}
