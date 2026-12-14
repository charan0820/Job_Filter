import { type SkillMention } from "./core/model";
import { compareFit, resumeFit } from "./core/resume-fit";
import { readResume } from "./resume";
import { action, details, el, group, label } from "./ui";

export function resumeComparison(skills: SkillMention[]) {
  if (!skills.length)
    return el(
      "p",
      "No recognized listing skills to compare with a résumé.",
      "hint",
    );
  const files = el("input");
  files.type = "file";
  files.multiple = true;
  files.accept = ".pdf,.docx,.txt";
  const output = el("div");
  output.setAttribute("aria-live", "polite");
  let revision = 0;
  function clear() {
    revision++;
    files.value = "";
    output.replaceChildren();
  }
  files.onchange = () => {
    revision++;
    output.replaceChildren();
  };
  const compare = action(
    "Check skill coverage",
    async () => {
      const selected = Array.from(files.files ?? []);
      if (!selected.length || selected.length > 5) {
        output.textContent = "Choose one to five résumé files.";
        return;
      }
      const start = revision;
      const active = () =>
        panel.isConnected && panel.open && start === revision;
      output.textContent = "Reading files on this device…";
      const results = [];
      const errors: HTMLElement[] = [];
      for (const [index, file] of selected.entries()) {
        const name = selected.some(
          (other, i) => i !== index && other.name === file.name,
        )
          ? file.name + " (file " + (index + 1) + ")"
          : file.name;
        try {
          const text = await readResume(file);
          if (!active()) return;
          if (!text.trim() || /[\u0000-\u0008]/.test(text))
            throw Error("No readable text found.");
          results.push({ name, ...resumeFit(skills, text) });
        } catch (error) {
          if (!active()) return;
          errors.push(
            el(
              "p",
              name +
                " — " +
                (error instanceof Error
                  ? error.message
                  : "Unable to read file."),
              "warning",
            ),
          );
        }
      }
      output.replaceChildren(...errors);
      results.sort(compareFit);
      const [best, next] = results;
      if (!best) return;
      if (!best.matched.length)
        output.append(el("p", "No listed skills found in the readable files."));
      else if (next)
        output.append(
          el(
            "strong",
            compareFit(best, next) === 0
              ? "Several versions tie for the strongest skill coverage."
              : "Strongest skill coverage · " + best.name,
          ),
        );
      for (const result of results) {
        const row = el("section", undefined, "result-row");
        row.append(
          el("h3", result.name),
          el(
            "p",
            result.matched.length +
              " of " +
              skills.length +
              " listed skills found",
          ),
        );
        for (const importance of [
          "required",
          "preferred",
          "mentioned",
        ] as const) {
          const gaps = result.missing.filter(
            (skill) => skill.importance === importance,
          );
          const total = skills.filter(
            (skill) => skill.importance === importance,
          ).length;
          if (!total) continue;
          const title = {
            required: "Required",
            preferred: "Preferred",
            mentioned: "Other mentions",
          }[importance];
          const summary = title + " · " + (total - gaps.length) + "/" + total;
          row.append(
            el(
              "p",
              gaps.length
                ? summary +
                    " · Missing " +
                    gaps.map((skill) => skill.name).join(", ")
                : summary,
            ),
          );
        }
        if (result.matched.length)
          row.append(
            el(
              "p",
              "Found · " + result.matched.map((skill) => skill.name).join(", "),
            ),
          );
        output.append(row);
      }
    },
    true,
  );
  const panel = details(
    "Compare résumés for this job",
    el(
      "p",
      "Choose up to five PDF, DOCX or TXT files. Job Lens checks skill mentions locally and clears the comparison when you close it.",
    ),
    el(
      "small",
      "Versions rank by required skills found, then preferred skills, then other mentions. A missing term means the reader couldn’t find it in this file.",
    ),
    label("Résumé files", files),
    group(compare, action("Clear comparison", clear)),
    output,
  );
  panel.ontoggle = () => {
    if (!panel.open) clear();
  };
  return panel;
}
