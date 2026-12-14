import {
  app,
  el,
  action,
  screen,
  group,
  label,
  details,
  notice,
  names,
  digest,
} from "./ui";
import { emptyProfile, loadProfile } from "./profile";
import { profileForm } from "./profile-ui";
import { resumeComparison } from "./resume-comparison";
import { capture } from "./capture";
import { manual } from "./extraction";
import { applicationWindow } from "./core/timing";
import { evaluate } from "./core/evaluate";
import { safetyPanel } from "./safety-ui";
import { screenSafety } from "./core/safety";
import {
  fields,
  MAX_TEXT,
  type RawListingCapture,
  type CandidateProfile,
  type Field,
  type FilterResult,
  type Evidence,
  type Filter,
} from "./core/model";

let profile: CandidateProfile | undefined;
let listing: RawListingCapture | undefined;
let corrections: Partial<Record<Field, string>> = {};
let warnings: string[] = [];
let opportunityId: string | undefined;
let postingUrl = "";
let applyUrl = "";
function offerSave(raw: RawListingCapture) {
  if (opportunityId || raw.source === "sample") return;
  const section = el("section", undefined, "setting");
  const url = el("input");
  url.type = "url";
  url.maxLength = 4096;
  url.placeholder = "https://…";
  url.value = postingUrl;
  url.oninput = () => {
    postingUrl = url.value;
  };
  url.onchange = () => {
    app
      .querySelector(".safety")
      ?.replaceWith(
        safetyPanel(screenSafety({ ...raw, corrections, url: postingUrl })),
      );
  };
  section.append(
    el("h2", "Track this listing"),
    label("Original posting URL (optional)", url),
    action("Save to Opportunities", async () => {
      const result = await chrome.runtime.sendMessage({
        type: "save-listing",
        capture: raw,
        corrections,
        url: url.value.trim(),
      });
      if (!result?.ok)
        throw Error(result?.error ?? "Could not save this listing.");
      if (!section.isConnected) return;
      const path = "#opportunity/" + encodeURIComponent(result.id);
      if (result.existing) {
        const link = el("a", "Review saved opportunity");
        link.href = path;
        link.target = "_blank";
        link.rel = "noopener";
        section.replaceChildren(
          el(
            "p",
            "Already tracked. Your saved evidence and application status are intact.",
          ),
          link,
        );
        return;
      }
      opportunityId = result.id;
      savedEdits = { ...corrections };
      history.replaceState(null, "", path);
      results();
      notice("Saved to Opportunities.");
    }),
  );
  app.append(section);
}
let savedEdits: Partial<Record<Field, string>> = {};
function saveButton() {
  if (!opportunityId) return [];
  return [
    action("Save corrections to opportunity", async () => {
      const changes: Partial<Record<Field, string | null>> = {};
      const submitted = { ...corrections };
      for (const field of fields)
        if (savedEdits[field] !== corrections[field])
          changes[field] = corrections[field] ?? null;
      const result = await chrome.runtime.sendMessage({
        type: "edit-opportunity",
        action: "corrections",
        id: opportunityId,
        value: changes,
        original: savedEdits,
      });
      if (!result?.ok)
        throw Error(result?.error ?? "Could not save worksheet corrections.");
      savedEdits = submitted;
      notice("Corrections saved to this opportunity.");
    }),
  ];
}
const fieldNames: Record<Field, string> = {
  title: "Job title",
  employer: "Employer",
  location: "Assigned location",
  region: "Applicant location restrictions",
  workMode: "Work arrangement",
  employment: "Employment type",
  compensation: "Compensation",
  description: "Description",
  qualifications: "Qualifications",
  skills: "Listing skills",
  experience: "Experience requirements",
  education: "Education requirements",
  deadline: "Application deadline",
  startDate: "Joining date",
};
const sources = {
  page_card: "Publisher job card",
  public_feed: "Remote OK public feed",
  lever_feed: "Lever public employer feed",
  json_ld: "Publisher structured data",
  manual_text: "Manually pasted text",
  selected_text: "Selected page text",
  sample: "Synthetic sample",
  user_correction: "Your correction",
};
function editProfile() {
  profileForm(profile, (p) => {
    profile = p;
    if (listing) review();
    else paste();
  });
}
function begin(
  raw: RawListingCapture,
  edits: Partial<Record<Field, string>> = {},
) {
  listing = raw;
  corrections = edits;
  review();
}
function paste(message = "", draft = { text: "", title: "", employer: "" }) {
  if (opportunityId) history.replaceState(null, "", location.pathname);
  opportunityId = undefined;
  postingUrl = "";
  applyUrl = "";
  screen(
    "Paste a listing",
    "Paste the listing. If the title or employer appears separately on the job page, you can enter it here.",
  );
  const input = el("textarea");
  input.rows = 10;
  input.placeholder = "Up to 64,000 characters";
  input.value = draft.text;
  const title = el("input");
  const employer = el("input");
  title.value = draft.title;
  employer.value = draft.employer;
  title.maxLength = employer.maxLength = MAX_TEXT;
  app.append(
    label("Listing text", input),
    label("Job title (optional)", title),
    label("Employer (optional)", employer),
    group(
      action(
        "Review listing",
        () => {
          const raw = manual(input.value);
          const edits: Partial<Record<Field, string>> = {};
          for (const [key, value] of [
            ["title", title.value],
            ["employer", employer.value],
          ] as const) {
            if (value.trim() && value.trim() !== raw.values[key])
              edits[key] = value.trim();
          }
          warnings = [];
          begin(raw, edits);
        },
        true,
      ),
      action("Edit profile", () => {
        const draft = {
          text: input.value,
          title: title.value,
          employer: employer.value,
        };
        profileForm(profile, (p) => {
          profile = p;
          paste("", draft);
        });
      }),
      action("Try a sample", sample),
    ),
  );
  if (message) notice(message);
}
function sample() {
  const raw = manual(
    "Paid internship.\nWork location: Hyderabad.\nWork mode: hybrid.\nRequired skills: Python, SQL.\nPreferred skills: React.",
    "sample",
  );
  Object.assign(raw.values, {
    title: "Backend Engineering Intern",
    employer: "Example Circuits (synthetic)",
    employment: "internship",
  });
  for (const field of ["title", "employer", "employment"] as const)
    raw.evidence.push({
      field,
      source: "sample",
      path: field,
      excerpt: raw.values[field]!,
    });
  warnings = [];
  begin(raw);
}
function review() {
  if (!listing) return paste();
  screen(
    "Review listing",
    opportunityId
      ? "Review publisher evidence. Save corrections to update this opportunity’s ranking."
      : "Check the captured fields and correct extraction mistakes. Closing or reloading this tab discards the current listing.",
  );
  app.append(el("p", sources[listing.source], "source"));
  showDeadline(listing);
  warnings.forEach((w) => app.append(el("p", w, "hint")));
  const checks = emptyProfile();
  checks.compensation = "must_be_paid";
  checks.modes.compensation = "required";
  checks.modes.workMode = "required";
  checks.workMode = ["remote", "on-site", "hybrid"];
  if (profile?.location.length) {
    checks.location = profile.location;
    checks.modes.location = "required";
  }
  if (profile && profile.modes.experience !== "ignored") {
    checks.experienceYears = profile.experienceYears;
    checks.modes.experience = profile.modes.experience;
  }
  const evaluation = evaluate(checks, { ...listing, corrections });
  for (const r of evaluation.results.filter(
    (r) =>
      r.reasonCode.includes("CONFLICT") ||
      r.reasonCode === "LOCATION_ASSIGNMENT_AMBIGUOUS",
  ))
    app.append(el("p", r.explanation, "warning"));
  for (const field of fields) {
    if (
      [
        "education",
        "skills",
        "qualifications",
        "region",
        "deadline",
        "startDate",
      ].includes(field) &&
      !listing.values[field] &&
      !corrections[field]
    )
      continue;
    const original = listing.values[field] ?? "";
    const input = el("textarea");
    input.rows = field === "description" ? 7 : 1;
    input.maxLength = MAX_TEXT;
    input.value = corrections[field] ?? original;
    const state = el(
      "small",
      corrections[field] !== undefined
        ? "Edited"
        : original
          ? "Captured"
          : "Missing",
    );
    input.oninput = () => {
      if (input.value === original) delete corrections[field];
      else corrections[field] = input.value;
      state.textContent =
        corrections[field] !== undefined
          ? "Edited"
          : original
            ? "Captured"
            : "Missing";
    };
    const row = el("section", undefined, "edit-row");
    row.append(label(fieldNames[field], input), state);
    if (
      (listing.source === "manual_text" ||
        listing.source === "selected_text") &&
      (field === "title" || field === "employer") &&
      !original
    ) {
      const hint = el(
        "small",
        field === "title"
          ? "Enter the listed title if available. It helps check target and excluded roles."
          : "Enter the organization named on the listing if available.",
      );
      hint.id = "missing-" + field;
      const updateHint = () => {
        hint.hidden = !!input.value.trim();
      };
      updateHint();
      input.addEventListener("input", updateHint);
      input.setAttribute("aria-describedby", hint.id);
      row.append(hint);
    }
    if (original)
      row.append(
        details(
          "Original " + fieldNames[field].toLowerCase(),
          ...listing.evidence.filter((e) => e.field === field).map(quote),
        ),
      );
    app.append(row);
  }
  app.append(
    group(
      action("Evaluate listing", results, true),
      ...saveButton(),
      action(profile ? "Edit profile" : "Set up profile", editProfile),
      action("Paste different listing", () => paste()),
      action("Cancel review", () => {
        listing = undefined;
        corrections = {};
        paste();
      }),
    ),
  );
}

function quote(e: Evidence) {
  const b = el("blockquote");
  b.append(el("small", sources[e.source] + " · " + e.path), el("p", e.excerpt));
  return b;
}
const statusLabels = {
  pass: "Pass",
  fail: "Fail",
  unknown: "Unknown",
  not_applicable: "Ignored",
};
const marks = { pass: "✓", fail: "×", unknown: "?", not_applicable: "–" };
function resultRow(r: FilterResult) {
  const row = el("section", undefined, "result-row");
  const title = el("div", undefined, "row-title");
  title.append(
    el("h3", names[r.filter]),
    el("strong", marks[r.status] + " " + statusLabels[r.status], r.status),
  );
  row.append(title, el("p", r.explanation));
  if (r.evidence.length)
    row.append(details("View evidence", ...r.evidence.map(quote)));
  row.append(el("small", r.mode + " · " + r.reasonCode));
  return row;
}
const questions: Record<Filter, string> = {
  educationGap:
    "What education gap is allowed, and does the limit apply to each break or the total?",
  marks: "Which percentage cutoff applies to each stage of education?",
  certifications:
    "Which certifications must be current when you apply, and are equivalents accepted?",
  authorization:
    "Which country’s work authorization is required, and can the employer sponsor a visa now or later?",
  duration: "How long is the internship and is its duration flexible?",
  joining: "What is the latest acceptable joining date?",
  notice:
    "How many days of notice will the employer accept, and is that limit negotiable?",
  shifts: "Which shifts are required, and can you choose a fixed schedule?",
  relocation: "Is relocation mandatory, and which city would you move to?",
  agreement:
    "Is there a mandatory service bond, how long does it last, and what would you owe if you left early?",
  degree: "Which degrees and specializations are accepted?",
  graduationYear: "Which graduation batches are eligible?",
  cgpa: "What minimum CGPA and grading scale apply?",
  branch: "Which branches or specializations are eligible?",
  backlogs:
    "Does the limit apply to active backlogs or also to cleared backlogs?",
  studentStatus:
    "Can current students, final-year students or graduates apply?",
  target: "What are the primary responsibilities?",
  excluded: "Which role category best describes this position?",
  location: "Can you confirm the assigned work location?",
  workMode: "What is the regular work arrangement?",
  employment: "What type of employment is offered?",
  experience:
    "How much professional experience is required, and does it need to be in a particular skill or field?",
  compensation: "Can you confirm the pay and disclose the amount?",
};
function showDeadline(capture: RawListingCapture) {
  const info = applicationWindow(capture, corrections);
  if (info.message)
    app.append(el("p", info.message, info.closed ? "warning" : "hint"));
}
function results() {
  if (!listing) return paste();
  const r = evaluate(profile ?? emptyProfile(), {
    ...listing,
    corrections,
    url: postingUrl,
    apply: applyUrl,
  });
  const onlyEmployerPreference =
    !r.hardFilters.length &&
    r.preferences.some((x) => profile?.modes[x.filter] === "required");
  const titles = {
    meets_requirements: "Meets requirements",
    needs_verification: "Needs verification",
    incompatible: "Incompatible",
    no_requirements_configured: onlyEmployerPreference
      ? "No applicable mandatory requirements"
      : "No mandatory requirements configured",
  };
  screen(
    titles[r.verdict],
    r.hardFilters.find((x) => x.status === "fail")?.explanation ??
      r.hardFilters.find((x) => x.status === "unknown")?.explanation ??
      (r.hardFilters.length
        ? "All configured mandatory requirements pass."
        : onlyEmployerPreference
          ? "The listing describes these criteria as preferences. See Preference alignment for details."
          : "Set mandatory criteria in your profile to receive a compatibility verdict."),
  );
  showDeadline(listing);
  app.append(
    safetyPanel(r.safety),
    el("h2", "Mandatory requirements"),
    el(
      "p",
      r.hardFilters.filter((x) => x.status === "pass").length +
        " of " +
        r.hardFilters.length +
        " confirmed.",
    ),
  );
  const prominent: Filter[] = ["compensation", "location", "workMode"];
  for (const key of prominent)
    app.append(resultRow(r.results.find((x) => x.filter === key)!));
  r.hardFilters
    .filter((x) => !prominent.includes(x.filter))
    .forEach((x) => app.append(resultRow(x)));
  app.append(el("h2", "Technical alignment"));
  for (const [title, skills] of [
    ["Matched skills", r.technicalFit.matched],
    ["Not recorded in your profile", r.technicalFit.unrecorded],
  ] as const) {
    app.append(el("h3", title));
    if (!skills.length) app.append(el("p", "None identified."));
    for (const s of skills)
      app.append(details(s.name + " · " + s.importance, quote(s.evidence)));
  }
  app.append(
    resumeComparison([...r.technicalFit.matched, ...r.technicalFit.unrecorded]),
  );
  app.append(el("h2", "Preference alignment"));
  if (!r.preferences.length) app.append(el("p", "No preferences configured."));
  r.preferences.forEach((x) => app.append(resultRow(x)));
  app.append(el("h2", "Information to verify"));
  const unknown = r.results.filter((x) => x.status === "unknown");
  for (const x of unknown) app.append(el("p", questions[x.filter]));
  if (!unknown.length)
    app.append(el("p", "No unresolved configured criteria."));
  for (const field of [
    "region",
    "education",
    "experience",
    "qualifications",
  ] as const)
    if (listing.values[field])
      app.append(
        details(
          fieldNames[field] + " · disclosed",
          el("p", listing.values[field]),
        ),
      );
  app.append(
    el(
      "p",
      "Education and other eligibility conditions are available for your own review.",
      "hint",
    ),
    group(
      action("Edit listing", review),
      ...(opportunityId
        ? [
            action("Open Opportunities", async () => {
              await chrome.tabs.create({
                url: chrome.runtime.getURL("opportunities.html"),
              });
            }),
          ]
        : []),
      ...saveButton(),
      action("Edit profile", editProfile),
      action("Review another listing", () => {
        listing = undefined;
        corrections = {};
        paste();
      }),
    ),
  );
  offerSave(listing);
}
async function start() {
  const route = location.hash.slice(1);
  if (!route.startsWith("opportunity/"))
    history.replaceState(null, "", location.pathname);
  let issue = "";
  try {
    profile = await loadProfile();
  } catch {
    issue =
      "The saved profile could not be loaded. Open Edit profile to replace or clear it.";
  }
  if (route === "profile") editProfile();
  else if (route === "import" || route.startsWith("import/")) {
    const { importScreen } = await import("./import-ui");
    await importScreen(profile ?? emptyProfile(), Number(route.split("/")[1]));
  } else if (route.startsWith("opportunity/")) {
    try {
      const { getJob } = await import("./opportunity-store");
      const record = await getJob(
        decodeURIComponent(route.slice("opportunity/".length)),
      );
      if (!record) throw Error("This opportunity is no longer saved.");
      opportunityId = record.id;
      postingUrl = record.url;
      applyUrl = record.apply ?? "";
      savedEdits = { ...record.corrections };
      begin(record.capture, { ...record.corrections });
    } catch (e) {
      paste(String(e));
    }
  } else if (route === "sample") sample();
  else if (route.startsWith("capture/") || route.startsWith("screen/")) {
    const selectionOnly = route.startsWith("screen/");
    screen("Capturing listing", "Reading the source tab you selected.");
    const [, id, hash] = route.split("/");
    try {
      const tab = await chrome.tabs.get(Number(id));
      if (!tab.url || (await digest(tab.url)) !== hash)
        throw Error("Source page changed.");
      const result = await capture(Number(id), tab.url, selectionOnly);
      if (result.kind === "failed") paste(result.reason);
      else {
        warnings = result.warnings;
        if (result.kind === "success") {
          if (selectionOnly) {
            const { boardUrl } = await import("./import-listings");
            postingUrl = boardUrl(tab.url) ?? "";
            listing = result.listing;
            results();
          } else {
            if (/^https?:\/\//i.test(tab.url)) postingUrl = tab.url;
            begin(result.listing);
          }
        } else {
          screen(
            "Choose a listing",
            "Several distinct postings were found. Choose the one to review.",
          );
          for (const item of result.listings)
            app.append(
              action(
                [item.values.title, item.values.employer, item.values.location]
                  .filter(Boolean)
                  .join(" · "),
                () => begin(item),
              ),
            );
          app.append(action("Paste a listing", () => paste()));
        }
      }
    } catch {
      paste(
        "The source tab changed or is unavailable. Paste the listing or capture again.",
      );
    }
  } else
    paste(
      route === "unavailable"
        ? "Capture is unavailable on this tab. Paste listing text below."
        : "",
    );
  if (issue) notice(issue);
}
void start();
