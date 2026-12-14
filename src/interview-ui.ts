import { action, el, group, label, select, details, notice } from "./ui";
import {
  deviceZone,
  wallTime,
  instant,
  types,
  formats,
  outcomes,
  type Interview,
} from "./interviews";
import type { Opportunity } from "./opportunity-store";
import { externalLink } from "./safety-ui";
import type { Edit } from "./application-ui";
import { reminderInput, hint } from "./agenda-ui";

export function interviewSection(
  j: Opportunity,
  rounds: Interview[],
  edit: Edit,
  parent: HTMLDialogElement,
) {
  const box = el("section");
  function form(r?: Interview) {
    const dialog = el("dialog", undefined, "application-panel");
    dialog.setAttribute("aria-label", "Interview round");
    const form = el("form");
    form.append(el("h2", r ? "Edit round" : "Schedule interview"));
    const input = (name: string, value = "", type = "text", max = 200) => {
      const field = el("input");
      field.type = type;
      field.value = value;
      field.maxLength = max;
      form.append(label(name, field));
      return field;
    };
    const choose = (name: string, options: string[], initial?: string) => {
      const field = select(
        Object.fromEntries(options.map((x) => [x, x])),
        initial ?? options[0],
      );
      form.append(label(name, field));
      return field;
    };
    const name = input("Round name", r?.name ?? "Round " + (rounds.length + 1));
    name.required = true;
    const type = choose("Interview type", types, r?.type);
    const format = choose("Format", formats, r?.format);
    const when = input(
      "Date and time",
      r ? wallTime(r.at, r.zone) : "",
      "datetime-local",
    );
    when.required = true;
    const zones = [
      ...new Set([
        deviceZone(),
        "UTC",
        r?.zone ?? deviceZone(),
        ...Intl.supportedValuesOf("timeZone"),
      ]),
    ];
    const zone = choose("Time zone", zones, r?.zone);
    const duration = input(
      "Duration in minutes",
      String(r?.minutes ?? 60),
      "number",
    );
    duration.min = "1";
    duration.max = "1440";
    duration.required = true;
    const link = input("Meeting link", r?.link, "url", 4096);
    const location = input(
      "Location or instructions",
      r?.location,
      "text",
      1000,
    );
    const interviewer = input("Interviewer", r?.interviewer);
    const prep = el("textarea"),
      feedback = el("textarea");
    prep.value = r?.prep ?? "";
    feedback.value = r?.feedback ?? "";
    prep.maxLength = feedback.maxLength = 64000;
    form.append(
      label("Preparation notes", prep),
      label("Post-interview notes", feedback),
    );
    const outcome = choose("Outcome", outcomes, r?.outcome);
    const alerts = reminderInput("Interview reminders", r?.offsets);
    form.append(alerts.node, el("small", hint));
    const move = el("input");
    move.type = "checkbox";
    if (!rounds.length && j.status !== "Interviewing")
      form.append(label("Move application to Interviewing", move));
    const error = el("p", undefined, "warning");
    error.setAttribute("role", "alert");
    const save = action("Save round", async () => {
      if (!form.reportValidity()) return;
      try {
        const round: Interview = {
          jobId: j.id,
          id: r?.id ?? crypto.randomUUID(),
          name: name.value,
          type: type.value,
          format: format.value,
          zone: zone.value,
          at: instant(when.value, zone.value),
          minutes: duration.valueAsNumber,
          link: link.value,
          location: location.value,
          interviewer: interviewer.value,
          prep: prep.value,
          feedback: feedback.value,
          outcome: outcome.value,
          offsets: alerts.read(),
        };
        await edit(
          "round",
          j.id,
          { round, move: move.checked },
          j.revision ?? 0,
        );
        dialog.close();
        parent.close();
        notice("Interview saved.");
      } catch (e) {
        error.textContent = String(e);
      }
    });
    form.onsubmit = (e) => {
      e.preventDefault();
      save.click();
    };
    form.append(
      error,
      group(
        save,
        action("Cancel", () => dialog.close()),
      ),
    );
    dialog.append(form);
    dialog.onclose = () => dialog.remove();
    document.body.append(dialog);
    dialog.showModal();
  }
  box.append(
    el("h3", "Interviews"),
    action("Add interview", () => form()),
  );
  for (const r of rounds.sort((a, b) => a.at - b.at)) {
    const item = details(
      r.name + " · " + r.outcome,
      el("p", r.type + " · " + r.format + " · " + r.minutes + " min"),
      el(
        "p",
        wallTime(r.at, r.zone).replace("T", " ") +
          " " +
          r.zone +
          (r.zone !== deviceZone()
            ? " · " + new Date(r.at).toLocaleString() + " local"
            : ""),
      ),
    );
    for (const text of [
      r.interviewer,
      r.location,
      r.prep && "Preparation · " + r.prep,
      r.feedback && "Feedback · " + r.feedback,
    ])
      if (text) item.append(el("p", text));
    if (r.link)
      item.append(externalLink("Open meeting", r.link, j.evaluation!.safety));
    item.append(action("Edit round", () => form(r)));
    box.append(item);
  }
  return box;
}
