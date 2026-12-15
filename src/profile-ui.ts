import {
  app,
  action,
  el,
  label,
  select,
  group,
  notice,
  screen,
  names,
  details,
} from "./ui";
import {
  demoProfile,
  emptyProfile,
  saveProfile,
  clearProfile,
  parseProfile,
} from "./profile";
import {
  filters,
  shiftOptions,
  relocationOptions,
  markLabels,
  type MarkLevel,
  clean,
  studentStatuses,
  workStatuses,
  MAX_TEXT,
  type CandidateProfile,
  type Mode,
} from "./core/model";
import { mentions } from "./core/skills";
import { countryNames } from "./core/countries";
import { readResume } from "./resume";
import {
  resumeSections,
  resumeSuggestions,
  type ResumeField,
} from "./resume-profile";
const resumeLabels: Record<ResumeField, string> = {
  degree: "Degree",
  branch: "Branch",
  graduationYear: "Graduation year",
  cgpa: "CGPA",
  experienceYears: "Professional experience (years)",
};
export function profileForm(
  current: CandidateProfile | undefined,
  done: (p: CandidateProfile | undefined) => void,
  initial = "career",
) {
  const p = structuredClone(current ?? emptyProfile());
  const original = JSON.stringify(p);
  let active = initial;
  const categories = {
    career: ["target", "excluded", "employment"],
    skills: ["experience", "certifications"],
    education: [
      "marks",
      "degree",
      "graduationYear",
      "cgpa",
      "branch",
      "backlogs",
      "studentStatus",
      "educationGap",
    ],
    location: ["location", "workMode", "compensation"],
    availability: [
      "authorization",
      "duration",
      "joining",
      "notice",
      "shifts",
      "relocation",
      "agreement",
    ],
    basics: ["target", "location", "workMode", "compensation"],
  };
  const labels = {
    basics: "Quick setup",
    career: "Career preferences",
    skills: "Skills and experience",
    education: "Education",
    location: "Location and compensation",
    availability: "Availability and eligibility",
    resume: "Résumé intelligence",
    all: "All sections",
  };
  const changed = () => JSON.stringify(p) !== original;
  const protect = (event: BeforeUnloadEvent) => {
    if (changed()) event.preventDefault();
  };
  window.addEventListener("beforeunload", protect);
  function leave(value: CandidateProfile | undefined) {
    window.removeEventListener("beforeunload", protect);
    done(value);
  }
  function render() {
    screen(
      "Candidate profile",
      "Choose which requirements decide the verdict. Preferred criteria appear separately.",
    );
    const targets = new Map<ResumeField, HTMLInputElement>();
    const resumeSlot = el("section");
    const picker = select(labels, active);
    picker.setAttribute("aria-label", "Profile section");
    const overview = el("p", undefined, "hint"),
      error = el("p", undefined, "warning");
    error.setAttribute("role", "alert");
    app.append(label("Profile section", picker), overview, error, resumeSlot);
    const sections = new Map<string, HTMLElement>();
    for (const key of filters) {
      const section = el("section", undefined, "setting");
      section.append(el("h2", names[key]));
      const mode = select(
        { ignored: "Ignore", required: "Mandatory", preferred: "Preferred" },
        p.modes[key],
      );
      mode.onchange = () => {
        p.modes[key] = mode.value as Mode;
      };
      section.append(label(names[key] + " priority", mode));
      if (key === "marks") {
        const scores = group();
        for (const level of Object.keys(markLabels) as MarkLevel[]) {
          const score = el("input");
          score.type = "number";
          score.min = "0";
          score.max = "100";
          score.step = "any";
          score.value = p.marks[level]?.toString() ?? "";
          score.oninput = () => {
            p.marks[level] =
              score.value || score.validity.badInput
                ? score.valueAsNumber
                : null;
          };
          scores.append(label(markLabels[level] + " percentage", score));
        }
        section.append(
          scores,
          el(
            "small",
            "Enter percentages from 0 to 100. Leave unknown scores blank. Enter CGPA separately.",
          ),
        );
      } else if (key === "authorization") {
        const countries = Object.fromEntries(
          [...countryNames].map((name) => [
            name,
            name.length <= 3 || name.includes(".")
              ? name.toUpperCase()
              : name.replace(/\b\w/g, (letter) => letter.toUpperCase()),
          ]),
        );
        const country = select(
          { "": "Choose country", ...countries },
          p.authorization.country,
        );
        const status = select(
          { "": "Choose status", ...workStatuses },
          p.authorization.status,
        );
        country.onchange = () => {
          p.authorization.country = country.value;
          status.value = p.authorization.status = "";
        };
        status.onchange = () => {
          p.authorization.status =
            status.value as CandidateProfile["authorization"]["status"];
        };
        section.append(
          label("Country of work", country),
          label("Visa sponsorship needs", status),
          el(
            "small",
            "Choose one country. Listings with an unclear country or sponsorship policy may need verification.",
          ),
        );
      } else if (key === "educationGap") {
        const gap = el("input");
        gap.type = "number";
        gap.min = "0";
        gap.step = "1";
        gap.value = p.educationGap?.toString() ?? "";
        gap.oninput = () => {
          p.educationGap =
            gap.value || gap.validity.badInput ? gap.valueAsNumber : null;
        };
        section.append(
          label("Total education gap in months", gap),
          el(
            "small",
            "Add up breaks in your education. Enter 0 for uninterrupted study. Exclude employment breaks.",
          ),
        );
      } else if (key === "duration") {
        const max = el("input");
        max.type = "number";
        max.min = "1";
        max.step = "1";
        max.value = p.duration?.toString() ?? "";
        max.oninput = () => {
          p.duration = max.value === "" ? null : max.valueAsNumber;
        };
        const unit = select(
          { weeks: "Weeks", months: "Months" },
          p.durationUnit,
        );
        unit.onchange = () => {
          p.durationUnit = unit.value as CandidateProfile["durationUnit"];
        };
        section.append(
          label("Longest internship you can commit to", max),
          label("Duration unit", unit),
          el(
            "small",
            "A shorter internship fits. Different units require verification.",
          ),
        );
      } else if (key === "notice" || key === "agreement") {
        const amount = el("input");
        amount.type = "number";
        amount.min = "0";
        amount.step = "1";
        amount.value = p[key]?.toString() ?? "";
        amount.oninput = () => {
          p[key] =
            amount.value || amount.validity.badInput
              ? amount.valueAsNumber
              : null;
        };
        section.append(
          label(
            key === "notice"
              ? "Remaining notice in days"
              : "Maximum service agreement in months",
            amount,
          ),
          el(
            "small",
            key === "notice"
              ? "Enter 0 for immediate availability. A week counts as 7 days and a month as 30 days."
              : "Enter 0 to avoid service bonds. This checks commitment length only. Review any early exit fees separately.",
          ),
        );
      } else if (key === "shifts") {
        section.append(
          el(
            "small",
            "Select every schedule you can work. Rotating shifts and weekends are checked separately.",
          ),
        );
        const options = group();
        for (const shift of shiftOptions) {
          const box = el("input");
          box.type = "checkbox";
          box.checked = p.shifts.includes(shift);
          box.onchange = () => {
            p.shifts = box.checked
              ? [...p.shifts, shift]
              : p.shifts.filter((s) => s !== shift);
          };
          options.append(
            label(shift[0].toUpperCase() + shift.slice(1) + " shifts", box),
          );
        }
        section.append(options);
      } else if (key === "relocation") {
        const preference = select(
          { "": "Choose preference", ...relocationOptions },
          p.relocation,
        );
        const cities = el("input");
        cities.value = p.relocationCities.join(", ");
        cities.oninput = () => {
          p.relocationCities = cities.value
            .split(",")
            .map((city) => city.trim())
            .filter(Boolean);
        };
        const cityLabel = label("Relocation cities (comma-separated)", cities);
        cityLabel.hidden = p.relocation !== "selected";
        preference.onchange = () => {
          p.relocation = preference.value as CandidateProfile["relocation"];
          cityLabel.hidden = p.relocation !== "selected";
        };
        section.append(
          label("Willingness to relocate", preference),
          cityLabel,
          el(
            "small",
            "This checks explicit moving requirements. Set acceptable work locations separately.",
          ),
        );
      } else if (key === "joining") {
        const date = el("input");
        date.type = "date";
        date.value = p.joining;
        date.oninput = () => {
          p.joining = date.value;
        };
        section.append(
          label("Earliest date you can join", date),
          el("small", "Choose today if you can start immediately."),
        );
      } else if (key === "branch") {
        const input = el("input");
        targets.set(key, input);
        input.maxLength = 100;
        input.value = p.branch;
        input.oninput = () => {
          p.branch = input.value;
        };
        section.append(
          label("Your branch or specialization", input),
          el(
            "small",
            "Enter one field such as CSE, Information Technology or ECE.",
          ),
        );
      } else if (key === "studentStatus") {
        const status = select(
          { "": "Choose status", ...studentStatuses },
          p.studentStatus ?? "",
        );
        status.onchange = () => {
          p.studentStatus = (status.value ||
            null) as CandidateProfile["studentStatus"];
        };
        section.append(label("Current student status", status));
      } else if (key === "backlogs") {
        const active = el("input");
        active.type = "number";
        active.min = "0";
        active.step = "1";
        active.value = p.backlogs?.toString() ?? "";
        active.oninput = () => {
          p.backlogs = active.value === "" ? null : active.valueAsNumber;
        };
        const past = select(
          { "": "Unspecified", yes: "Yes", no: "No" },
          p.clearedBacklogs === null ? "" : p.clearedBacklogs ? "yes" : "no",
        );
        past.onchange = () => {
          p.clearedBacklogs = past.value === "" ? null : past.value === "yes";
        };
        section.append(
          label("Number of active backlogs", active),
          el("small", "Enter 0 if you have no pending subjects."),
          label("Have you cleared any past backlogs?", past),
        );
      } else if (key === "graduationYear" || key === "cgpa") {
        const input = el("input"),
          year = key === "graduationYear";
        targets.set(key, input);
        input.type = "number";
        input.min = year ? "1900" : "0";
        input.max = year ? "2100" : "10";
        input.step = year ? "1" : "any";
        input.value = p[key]?.toString() ?? "";
        input.oninput = () => {
          p[key] = input.value === "" ? null : input.valueAsNumber;
        };
        section.append(
          label(
            year ? "Actual or expected graduation year" : "Your CGPA out of 10",
            input,
          ),
        );
        if (!year)
          section.append(
            el(
              "small",
              "Leave blank and choose Ignore for other grading scales.",
            ),
          );
      } else if (key === "experience") {
        const years = el("input");
        targets.set("experienceYears", years);
        years.type = "number";
        years.min = "0";
        years.max = "100";
        years.step = "any";
        years.value = p.experienceYears?.toString() ?? "";
        years.oninput = () => {
          p.experienceYears = years.value === "" ? null : years.valueAsNumber;
        };
        section.append(
          label("Total years of professional experience", years),
          el(
            "small",
            "Enter 0 or a decimal such as 1.5. Add years beside individual skills below to check skill-specific minimums.",
          ),
        );
      } else if (key === "compensation") {
        const policy = select(
          {
            any: "No requirement",
            must_be_paid: "Must be confirmed paid",
            amount_required: "Positive amount disclosed",
            minimum: "Minimum salary or stipend",
          },
          p.compensation,
        );
        const floor = el("div");
        const amount = el("input");
        amount.type = "number";
        amount.min = "1";
        amount.step = "1";
        amount.value = p.minimumPay?.amount.toString() ?? "";
        const currency = select(
          { INR: "INR", USD: "USD", EUR: "EUR", GBP: "GBP" },
          p.minimumPay?.currency ?? "INR",
        );
        const period = select(
          { month: "Monthly", year: "Annual" },
          p.minimumPay?.period ?? "month",
        );
        function updateFloor() {
          floor.hidden = policy.value !== "minimum";
          if (!floor.hidden)
            p.minimumPay = {
              amount: amount.valueAsNumber,
              currency: currency.value,
              period: period.value === "month" ? "month" : "year",
            };
          else delete p.minimumPay;
        }
        amount.oninput = currency.onchange = period.onchange = updateFloor;
        floor.append(
          label("Minimum pay", amount),
          label("Currency", currency),
          label("Pay period", period),
          el(
            "small",
            "Enter whole currency units. Annual and monthly pay are compared using 12 months. A different currency needs verification.",
          ),
        );
        updateFloor();
        policy.onchange = () => {
          p.compensation = policy.value as CandidateProfile["compensation"];
          updateFloor();
        };
        section.append(label("Pay policy", policy), floor);
      } else if (key === "workMode") {
        for (const v of ["on-site", "hybrid", "remote"]) {
          const box = el("input");
          box.type = "checkbox";
          box.checked = p.workMode.includes(v);
          box.onchange = () => {
            p.workMode = box.checked
              ? [...p.workMode, v]
              : p.workMode.filter((s) => s !== v);
          };
          section.append(label(v, box));
        }
      } else {
        const input = el("input");
        input.value = p[key].join(", ");
        if (key === "degree") targets.set(key, input);
        input.maxLength = 10000;
        input.oninput = () => {
          p[key] = input.value
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean);
        };
        section.append(label(names[key] + " (comma-separated)", input));
        if (key === "certifications") {
          input.placeholder = "PMP, CCNA, AWS Certified Cloud Practitioner";
          const complete = el("input");
          complete.type = "checkbox";
          complete.checked = p.certificationsComplete;
          complete.onchange = () => {
            p.certificationsComplete = complete.checked;
          };
          input.addEventListener("input", () => {
            complete.checked = p.certificationsComplete = false;
          });
          section.append(
            label("This lists all my current certifications", complete),
            el(
              "small",
              "Check this box with an empty list if you hold none. Missing credentials need verification until you confirm the list is complete.",
            ),
          );
        }
        if (key === "degree")
          section.append(
            el(
              "small",
              "Enter degree names such as B.Tech, B.Sc or MCA. Set your branch and student status below.",
            ),
          );
      }
      if (key === "location") {
        const box = el("input");
        box.type = "checkbox";
        box.checked = p.remoteAnywhere;
        box.onchange = () => {
          p.remoteAnywhere = box.checked;
        };
        section.append(
          label(
            "Accept explicitly worldwide remote work in place of a city",
            box,
          ),
        );
      }
      sections.set(key, section);
      app.append(section);
    }
    const skillSection = el("section");
    skillSection.append(
      el("h2", "Skills"),
      el(
        "p",
        "Optional years use your Professional experience priority. Leave blank for unknown experience or enter 0 for none.",
      ),
    );
    const skillList = el("div");
    function drawSkills() {
      skillList.replaceChildren();
      p.skills.forEach((v, i) => {
        const input = el("input");
        input.value = v;
        input.maxLength = 100;
        const years = el("input");
        years.type = "number";
        years.min = "0";
        years.max = "100";
        years.step = "any";
        let entry = p.skillExperience.find(
          (item) => clean(item.skill) === clean(v),
        );
        years.value = entry?.years.toString() ?? "";
        function clearYears() {
          if (entry)
            p.skillExperience = p.skillExperience.filter(
              (item) => item !== entry,
            );
          entry = undefined;
          years.value = "";
        }
        years.oninput = () => {
          if (!years.value && !years.validity.badInput) return clearYears();
          if (!entry) {
            entry = { skill: input.value, years: years.valueAsNumber };
            p.skillExperience.push(entry);
          } else entry.years = years.valueAsNumber;
        };
        input.oninput = () => {
          if (entry && clean(entry.skill) !== clean(input.value)) clearYears();
          p.skills[i] = input.value;
        };
        skillList.append(
          group(
            label("Skill " + (i + 1), input),
            label("Years using skill " + (i + 1), years),
            action("Remove skill " + (i + 1), () => {
              clearYears();
              p.skills.splice(i, 1);
              drawSkills();
            }),
          ),
        );
      });
    }
    drawSkills();
    skillSection.append(
      skillList,
      action("Add skill", () => {
        if (p.skills.length >= 100) throw Error("Maximum 100 skills.");
        p.skills.push("");
        drawSkills();
        skillList.lastElementChild?.querySelector("input")?.focus();
      }),
    );
    const resume = el("textarea");
    resume.placeholder = "Up to 64,000 characters";
    const file = el("input");
    file.type = "file";
    file.accept = ".pdf,.docx,.txt";
    let revision = 0;
    const suggestions = el("div");
    const reset = () => {
      revision++;
      resume.value = "";
      file.value = "";
      suggestions.replaceChildren();
    };
    const parse = action("Find profile suggestions", async () => {
      const picked = file.files?.[0];
      const start = revision;
      const active = () =>
        panel.isConnected && panel.open && revision === start;
      try {
        if (picked) notice("Reading résumé on this device…");
        const text = picked ? await readResume(picked) : resume.value;
        if (!active()) return;
        if (
          !text.trim() ||
          text.length > MAX_TEXT ||
          /[\u0000-\u0008]/.test(text)
        )
          throw Error(
            "Enter readable UTF-8 plain text up to 64,000 characters.",
          );
        const found = mentions([
          {
            source: "manual_text",
            field: "skills",
            path: "résumé",
            excerpt: text,
          },
        ]).filter(
          (s) =>
            !p.skills.some((v) => v.toLowerCase() === s.name.toLowerCase()),
        );
        const proposed = resumeSuggestions(text).filter(({ field, value }) =>
          field === "degree"
            ? !p.degree.some((d) => d.toLowerCase() === value.toLowerCase())
            : String(p[field]) !== value,
        );
        reset();
        const sections = resumeSections(text);
        if (sections.length) {
          suggestions.append(el("h3", "Résumé sections"));
          for (const { heading, lines } of sections)
            suggestions.append(
              details(
                heading,
                el("blockquote", lines.join("\n"), "import-text"),
              ),
            );
        }
        if (proposed.length)
          suggestions.append(
            el("h3", "Education and experience"),
            el(
              "p",
              "Accept a suggestion to update the form. Review the values below before saving. Priorities stay unchanged.",
            ),
          );
        for (const { field, value, evidence, note } of proposed) {
          const target = targets.get(field)!;
          const row = el("section", undefined, "result-row");
          const name = resumeLabels[field];
          const edit = el("input");
          edit.type = target.type;
          edit.min = target.min;
          edit.max = target.max;
          edit.step = target.step;
          edit.maxLength = 100;
          edit.value = value;
          row.append(
            label("Suggested " + name, edit),
            el("blockquote", evidence, "import-text"),
          );
          if (note) row.append(el("small", note));
          const currentValue = target.value;
          if (currentValue)
            row.append(
              el(
                "small",
                (field === "degree"
                  ? "Add to degrees"
                  : "Replace current value") +
                  " · " +
                  currentValue,
              ),
            );
          row.append(
            group(
              action("Accept " + name, () => {
                if (
                  field !== "degree" &&
                  target.value !== currentValue &&
                  !window.confirm(
                    "Replace your updated " +
                      name.toLowerCase() +
                      " with this suggestion?",
                  )
                )
                  return;
                const candidate = edit.value.trim();
                if (
                  !candidate ||
                  !edit.checkValidity() ||
                  candidate.length > 100
                )
                  throw Error(
                    "Check the suggested " +
                      name.toLowerCase() +
                      " before accepting.",
                  );
                if (field === "degree") {
                  if (candidate.includes(","))
                    throw Error("Accept one degree at a time.");
                  if (
                    !p.degree.some(
                      (d) => d.toLowerCase() === candidate.toLowerCase(),
                    )
                  )
                    target.value = [
                      ...p.degree.filter(Boolean),
                      candidate,
                    ].join(", ");
                } else target.value = candidate;
                target.dispatchEvent(new Event("input", { bubbles: true }));
                row.remove();
                if (field !== "degree")
                  suggestions
                    .querySelectorAll('[data-field="' + field + '"]')
                    .forEach((n) => n.remove());
                notice(name + " updated in the form. Save profile to keep it.");
              }),
              action("Reject " + name, () => row.remove()),
            ),
          );
          row.dataset.field = field;
          suggestions.append(row);
        }
        if (found.length) suggestions.append(el("h3", "Skill mentions"));
        for (const { name } of found) {
          const row = group(
            el("span", name),
            action("Accept " + name, () => {
              if (p.skills.length >= 100) throw Error("Maximum 100 skills.");
              p.skills.push(name);
              drawSkills();
              row.remove();
            }),
            action("Reject " + name, () => row.remove()),
          );
          suggestions.append(row);
        }
        notice(
          found.length || proposed.length
            ? "Review each suggestion before saving."
            : sections.length
              ? "Review the identified résumé sections."
              : "No new profile suggestions found.",
        );
      } catch (e) {
        if (!active()) return;
        reset();
        throw e;
      }
    });
    file.onchange = resume.oninput = (event) => {
      if (event.target === resume) file.value = "";
      else if (file.files?.length) resume.value = "";
      revision++;
      suggestions.replaceChildren();
      notice("");
    };
    const panel = details(
      "Suggest profile details from a résumé",
      label("Paste résumé text", resume),
      label("Or choose a résumé file", file),
      el(
        "small",
        "Review education, experience and skills locally. Choose a text-based PDF or Word (.docx) up to 5 MiB, or UTF-8 text up to 64 KB. Closing this section clears unaccepted suggestions.",
      ),
      parse,
      suggestions,
    );
    panel.ontoggle = () => {
      if (!panel.open) {
        reset();
        notice("");
      }
    };
    const next = action("Continue to basics", () => {
      picker.value = "basics";
      show();
      picker.focus();
    });
    resumeSlot.append(panel, next);
    function show() {
      active = picker.value;
      const visible: string[] =
        categories[active as keyof typeof categories] ?? [];
      for (const [key, section] of sections) {
        section.hidden = active !== "all" && !visible.includes(key);
        const priority = section.querySelector("select")!;
        for (const child of Array.from(section.children).slice(2))
          if (child instanceof HTMLElement)
            child.classList.toggle(
              "inactive-setting",
              active !== "all" && priority.value === "ignored",
            );
      }
      resumeSlot.hidden = active !== "resume" && active !== "all";
      next.hidden = active !== "resume";
      if (active === "resume") panel.open = true;
      skillSection.hidden = active !== "skills" && active !== "all";
      overview.textContent =
        active === "resume"
          ? "Accept only the details you want to keep."
          : Array.from(sections.values()).filter(
              (section) =>
                !section.hidden &&
                section.querySelector("select")!.value !== "ignored",
            ).length +
            " priorities enabled in this view. Choose Mandatory for a deal-breaker or Preferred for a preference.";
    }
    picker.onchange = show;
    show();
    const dirty = el("p", "", "hint");
    const updateDirty = () => {
      dirty.textContent =
        JSON.stringify(p) === original ? "" : "Unsaved profile changes";
    };
    updateDirty();
    app.oninput = updateDirty;
    app.onchange = () => {
      show();
      updateDirty();
    };
    app.onclick = updateDirty;
    const save = action(
      "Save profile",
      async () => {
        error.textContent = "";
        const invalid = Array.from(sections.values()).flatMap((section) =>
          Array.from(
            section.querySelectorAll<HTMLInputElement>("input:invalid"),
          ),
        )[0];
        if (invalid) {
          picker.value = "all";
          show();
          invalid.focus();
          invalid.reportValidity();
          error.textContent = invalid.validationMessage;
          return;
        }
        let validated: CandidateProfile;
        try {
          validated = parseProfile(p);
        } catch (e) {
          picker.value = "all";
          show();
          error.textContent = String(e);
          error.tabIndex = -1;
          error.focus();
          return;
        }
        await saveProfile(validated);
        leave(validated);
        notice("Profile saved on this device.");
      },
      true,
    );
    const footer = group(
      dirty,
      save,
      action("Cancel", () => {
        if (!changed() || confirm("Discard unsaved profile changes?"))
          leave(current);
      }),
    );
    footer.classList.add("save-bar");
    app.append(
      skillSection,
      footer,
      group(
        action("Load demo values", () => {
          Object.assign(p, demoProfile());
          render();
          notice("Demo values loaded. Save to keep them.");
        }),
        action("Clear saved profile", async () => {
          if (
            !window.confirm(
              "Delete your saved candidate profile from this device?",
            )
          )
            return;
          await clearProfile();
          leave(undefined);
          notice("Saved profile cleared.");
        }),
      ),
    );
  }
  render();
}
