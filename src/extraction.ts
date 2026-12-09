import {
  MAX_TEXT,
  plainRecord,
  type CaptureResult,
  type Field,
  type RawListingCapture,
  type Source,
} from "./core/model";
export function manual(
  text: string,
  source: Source = "manual_text",
): RawListingCapture {
  if (!text.trim() || text.length > MAX_TEXT)
    throw Error("Enter 1–64,000 characters of listing text.");
  const listing: RawListingCapture = {
    source,
    values: { description: text },
    evidence: [
      { field: "description", path: "description", excerpt: text, source },
    ],
  };
  const labels: Record<string, Field> = {
    title: "title",
    "job title": "title",
    "position title": "title",
    "job role": "title",
    employer: "employer",
    company: "employer",
    "company name": "employer",
    location: "location",
    "work location": "location",
    "work mode": "workMode",
    "employment type": "employment",
    compensation: "compensation",
  };
  const entries = new Map<Field, { excerpt: string; path: string }[]>();
  for (const [index, line] of text.split(/\r?\n/).entries()) {
    const match = /^([a-z ]{1,24}):\s*(.+)$/i.exec(line.trim());
    if (!match) continue;
    const key = match[1].toLowerCase();
    if (!Object.hasOwn(labels, key)) continue;
    const field = labels[key];
    const value =
      field === "title" ? match[2].replace(/^(?:sr|jr)\.\s+/i, "") : match[2];
    if (/[.!?]\s/.test(value)) continue;
    const values = entries.get(field) ?? [];
    values.push({ excerpt: match[2], path: "line " + (index + 1) });
    entries.set(field, values);
  }
  for (const [field, values] of entries) {
    if (values.length !== 1) continue;
    listing.values[field] = values[0].excerpt;
    listing.evidence.push({ field, source, ...values[0] });
  }
  return listing;
}
function readable(s: string) {
  return s
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<\/?(?:p|li|div|br)\b[^>]*>/gi, "\n")
    .replace(/<[^<>]{1,512}>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .trim();
}
export function posting(obj: Record<string, unknown>): RawListingCapture {
  const listing: RawListingCapture = {
    source: "json_ld",
    values: {},
    evidence: [],
  };
  function add(field: Field, path: string, v: unknown, display?: string) {
    if (typeof v !== "string" && typeof v !== "number") return;
    const raw = String(v);
    if (raw.length > MAX_TEXT)
      throw Error("Listing field exceeds the size limit.");
    const value =
      display ?? (field === "description" ? readable(raw) : raw.trim());
    if (!value) return;
    listing.values[field] = [listing.values[field], value]
      .filter(Boolean)
      .join("\n");
    if (
      listing.values[field]!.length > MAX_TEXT ||
      listing.evidence.length >= 256
    )
      throw Error("Listing has too many or excessively long fields.");
    listing.evidence.push({ field, path, source: "json_ld", excerpt: raw });
  }
  for (const [field, key] of [
    ["title", "title"],
    ["description", "description"],
    ["workMode", "jobLocationType"],
    ["employment", "employmentType"],
    ["skills", "skills"],
    ["qualifications", "qualifications"],
    ["education", "educationRequirements"],
    ["deadline", "validThrough"],
    ["startDate", "jobStartDate"],
    ["compensation", "incentiveCompensation"],
  ] as const) {
    const values = obj[key];
    if (Array.isArray(values))
      values.forEach((v, i) => add(field, key + "[" + i + "]", v));
    else add(field, key, values);
  }
  if (plainRecord(obj.hiringOrganization))
    add("employer", "hiringOrganization.name", obj.hiringOrganization.name);
  const exp = obj.experienceRequirements;
  for (const [index, value] of (Array.isArray(exp) ? exp : [exp]).entries()) {
    const path = Array.isArray(exp)
      ? "experienceRequirements[" + index + "]"
      : "experienceRequirements";
    if (!plainRecord(value)) {
      add("experience", path, value);
      continue;
    }
    const months = value.monthsOfExperience;
    if (
      value["@type"] === "OccupationalExperienceRequirements" &&
      typeof months === "number" &&
      Number.isInteger(months) &&
      months >= 0 &&
      Object.keys(value).every((k) =>
        ["@type", "monthsOfExperience"].includes(k),
      )
    ) {
      add(
        "experience",
        path + ".monthsOfExperience",
        months,
        months + " months",
      );
    } else {
      add("experience", path, JSON.stringify(value));
    }
  }
  for (const [i, loc] of [obj.jobLocation].flat().entries()) {
    if (!plainRecord(loc) || !plainRecord(loc.address)) continue;
    const prefix = "jobLocation[" + i + "].address.";
    const { addressLocality, addressCountry } = loc.address;
    if (typeof addressLocality === "string" && addressLocality.trim())
      add("location", prefix + "addressLocality", addressLocality);
    else if (plainRecord(addressCountry))
      add("location", prefix + "addressCountry.name", addressCountry.name);
    else add("location", prefix + "addressCountry", addressCountry);
  }
  for (const [i, region] of [obj.applicantLocationRequirements]
    .flat()
    .entries())
    add(
      "region",
      "applicantLocationRequirements[" + i + "]",
      plainRecord(region) ? region.name : region,
    );
  const salary = obj.baseSalary;
  if (
    plainRecord(salary) ||
    typeof salary === "number" ||
    typeof salary === "string"
  ) {
    const raw = JSON.stringify(salary);
    let display: string | undefined;
    if (plainRecord(salary)) {
      const quantity = salary.value;
      const value = plainRecord(quantity) ? quantity.value : quantity;
      if (typeof value === "number" || typeof value === "string") {
        const currency =
          typeof salary.currency === "string" ? salary.currency : "";
        const unit =
          plainRecord(quantity) && typeof quantity.unitText === "string"
            ? quantity.unitText
            : "";
        display = [
          currency,
          String(value),
          unit ? "per " + unit.toLowerCase() : "",
        ]
          .filter(Boolean)
          .join(" ");
      }
    }
    add("compensation", "baseSalary", raw, display);
  }
  return listing;
}
export const readableDescription = readable;
export function extract(scripts: string[], selection: string): CaptureResult {
  const warnings: string[] = [];
  const listings: RawListingCapture[] = [];
  const seen = new Set<string>();
  let visited = 0;
  try {
    if (
      scripts.length > 48 ||
      scripts.reduce((n, s) => n + s.length, 0) > 256000
    )
      throw Error("Structured data exceeds capture limits.");
    for (const script of scripts) {
      let root: unknown;
      try {
        root = JSON.parse(script);
      } catch {
        warnings.push("Skipped malformed structured data.");
        continue;
      }
      const stack: unknown[] = [root];
      while (stack.length) {
        const v = stack.pop();
        if (++visited > 5000) throw Error("Too many structured records.");
        if (Array.isArray(v)) {
          for (const item of v) stack.push(item);
          continue;
        }
        if (!plainRecord(v)) continue;
        if (v["@graph"]) stack.push(v["@graph"]);
        if (![v["@type"]].flat().includes("JobPosting")) continue;
        const key = JSON.stringify(v);
        if (seen.has(key)) continue;
        seen.add(key);
        if (listings.length >= 20)
          throw Error("Too many listings to select reliably.");
        listings.push(posting(v));
      }
    }
  } catch (e) {
    return {
      kind: "failed",
      reason: e instanceof Error ? e.message : "Unable to read this page.",
    };
  }
  if (listings.length === 1)
    return { kind: "success", listing: listings[0], warnings };
  if (listings.length > 1) {
    const names = listings.map((l) =>
      [l.values.title, l.values.employer, l.values.location]
        .filter(Boolean)
        .join(" · "),
    );
    if (names.some((n) => !n) || new Set(names).size !== names.length)
      return {
        kind: "failed",
        reason:
          "These listings cannot be distinguished. Select the intended text or paste it.",
      };
    return { kind: "ambiguous", listings, warnings };
  }
  if (selection.trim() && selection.length <= MAX_TEXT)
    return {
      kind: "success",
      listing: manual(selection, "selected_text"),
      warnings,
    };
  return {
    kind: "failed",
    reason: [
      ...warnings,
      "Select listing text on the page and capture again, or paste it here.",
    ].join(" "),
  };
}
