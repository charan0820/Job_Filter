import {
  clean,
  shiftOptions,
  relocationOptions,
  markLabels,
  type MarkLevel,
  eligibilityFilters,
  studentStatuses,
  workStatuses,
  filters,
  plainRecord,
  type CandidateProfile,
} from "./core/model";
import { validDate } from "./follow-up";
import { countryNames } from "./core/countries";
export function emptyProfile(): CandidateProfile {
  return {
    version: 1,
    modes: {
      target: "ignored",
      excluded: "ignored",
      location: "ignored",
      workMode: "ignored",
      compensation: "ignored",
      employment: "ignored",
      experience: "ignored",
      authorization: "ignored",
      certifications: "ignored",
      marks: "ignored",
      degree: "ignored",
      graduationYear: "ignored",
      cgpa: "ignored",
      branch: "ignored",
      backlogs: "ignored",
      studentStatus: "ignored",
      duration: "ignored",
      educationGap: "ignored",
      joining: "ignored",
      notice: "ignored",
      shifts: "ignored",
      relocation: "ignored",
      agreement: "ignored",
    },
    target: [],
    excluded: [],
    location: [],
    workMode: [],
    compensation: "any",
    employment: [],
    experienceYears: null,
    authorization: { country: "", status: "" },
    certifications: [],
    certificationsComplete: false,
    marks: { class10: null, class12: null, graduation: null },
    skillExperience: [],
    degree: [],
    graduationYear: null,
    cgpa: null,
    branch: "",
    backlogs: null,
    clearedBacklogs: null,
    studentStatus: null,
    duration: null,
    educationGap: null,
    durationUnit: "months",
    joining: "",
    notice: null,
    shifts: [],
    relocation: "",
    relocationCities: [],
    agreement: null,
    remoteAnywhere: false,
    skills: [],
  };
}
export function demoProfile(): CandidateProfile {
  const p = emptyProfile();
  Object.assign(p, {
    target: ["backend", "full-stack", "applied ML"],
    excluded: ["sales", "marketing"],
    location: ["Hyderabad"],
    compensation: "must_be_paid",
    skills: ["Python", "Java", "SQL", "React"],
  });
  for (const key of ["target", "excluded", "location", "compensation"] as const)
    p.modes[key] = "required";
  return p;
}
export function parseProfile(input: unknown): CandidateProfile {
  if (
    !plainRecord(input) ||
    input.version !== 1 ||
    !plainRecord(input.modes) ||
    typeof input.remoteAnywhere !== "boolean"
  )
    throw Error(
      "Profile format is unsupported. Review or replace the saved profile.",
    );
  const p = emptyProfile();
  for (const key of [
    "target",
    "excluded",
    "location",
    "workMode",
    "employment",
    "skills",
    "certifications",
    "degree",
  ] as const) {
    if (
      (key === "degree" || key === "certifications") &&
      input[key] === undefined
    )
      continue;
    const items = input[key];
    if (
      !Array.isArray(items) ||
      items.length > 100 ||
      !items.every(
        (v: unknown) =>
          typeof v === "string" && v.trim().length > 0 && v.length <= 100,
      )
    )
      throw Error("Use up to 100 entries per field, each 1–100 characters.");
    p[key] = Array.from(
      new Map((items as string[]).map((v) => [clean(v), v.trim()])).values(),
    );
  }
  if (
    input.compensation !== "any" &&
    input.compensation !== "must_be_paid" &&
    input.compensation !== "amount_required" &&
    input.compensation !== "minimum"
  )
    throw Error("Choose a compensation policy.");
  p.compensation = input.compensation;
  if (p.compensation === "minimum") {
    const pay = input.minimumPay;
    if (
      !plainRecord(pay) ||
      typeof pay.amount !== "number" ||
      !Number.isSafeInteger(pay.amount) ||
      pay.amount <= 0 ||
      pay.amount > 1e12 ||
      typeof pay.currency !== "string" ||
      !["INR", "USD", "EUR", "GBP"].includes(pay.currency) ||
      (pay.period !== "month" && pay.period !== "year")
    )
      throw Error(
        "Enter a positive whole-number minimum pay, currency and pay period.",
      );
    p.minimumPay = {
      amount: pay.amount,
      currency: pay.currency,
      period: pay.period,
    };
  }
  p.remoteAnywhere = input.remoteAnywhere;
  if (input.agreement != null) {
    if (
      typeof input.agreement !== "number" ||
      !Number.isSafeInteger(input.agreement) ||
      input.agreement < 0
    )
      throw Error(
        "Enter a whole number of service agreement months, including zero.",
      );
    p.agreement = input.agreement;
  }
  if (input.notice != null) {
    if (
      typeof input.notice !== "number" ||
      !Number.isSafeInteger(input.notice) ||
      input.notice < 0
    )
      throw Error("Enter a whole number of notice days, including zero.");
    p.notice = input.notice;
  }
  if (input.shifts !== undefined) {
    if (
      !Array.isArray(input.shifts) ||
      input.shifts.length > shiftOptions.length ||
      !input.shifts.every((value) => shiftOptions.includes(value))
    )
      throw Error("Choose supported shifts.");
    p.shifts = [...new Set(input.shifts)];
  }
  if (input.relocation !== undefined && input.relocation !== "") {
    if (
      typeof input.relocation !== "string" ||
      !Object.hasOwn(relocationOptions, input.relocation)
    )
      throw Error("Choose a relocation preference.");
    p.relocation = input.relocation as CandidateProfile["relocation"];
    if (p.relocation === "selected") {
      const cities = input.relocationCities;
      if (
        !Array.isArray(cities) ||
        !cities.length ||
        cities.length > 100 ||
        !cities.every(
          (city) =>
            typeof city === "string" && city.trim() && city.length <= 100,
        )
      )
        throw Error("Enter one to 100 relocation cities.");
      p.relocationCities = [
        ...new Map(cities.map((city) => [clean(city), city.trim()])).values(),
      ];
    }
  }
  if (input.educationGap != null) {
    if (
      typeof input.educationGap !== "number" ||
      !Number.isSafeInteger(input.educationGap) ||
      input.educationGap < 0
    )
      throw Error(
        "Enter a whole number of education gap months, including zero.",
      );
    p.educationGap = input.educationGap;
  }
  if (input.durationUnit !== undefined) {
    if (input.durationUnit !== "weeks" && input.durationUnit !== "months")
      throw Error("Choose weeks or months.");
    p.durationUnit = input.durationUnit;
  }
  if (input.duration != null) {
    if (
      typeof input.duration !== "number" ||
      !Number.isSafeInteger(input.duration) ||
      input.duration <= 0 ||
      input.durationUnit === undefined
    )
      throw Error(
        "Enter a positive whole number and unit for internship duration.",
      );
    p.duration = input.duration;
  }
  if (input.joining !== undefined) {
    if (
      typeof input.joining !== "string" ||
      (input.joining && !validDate(input.joining))
    )
      throw Error("Choose a valid earliest joining date.");
    p.joining = input.joining;
  }
  if (input.branch !== undefined) {
    if (typeof input.branch !== "string" || input.branch.length > 100)
      throw Error("Enter a branch of up to 100 characters.");
    p.branch = input.branch.trim();
  }
  if (input.backlogs != null) {
    if (
      typeof input.backlogs !== "number" ||
      !Number.isSafeInteger(input.backlogs) ||
      input.backlogs < 0
    )
      throw Error("Enter a non-negative whole number of active backlogs.");
    p.backlogs = input.backlogs;
  }
  if (input.clearedBacklogs != null) {
    if (typeof input.clearedBacklogs !== "boolean")
      throw Error("Choose whether you have cleared past backlogs.");
    p.clearedBacklogs = input.clearedBacklogs;
  }
  if (input.studentStatus != null) {
    if (
      typeof input.studentStatus !== "string" ||
      !Object.hasOwn(studentStatuses, input.studentStatus)
    )
      throw Error("Choose your current student status.");
    p.studentStatus = input.studentStatus as keyof typeof studentStatuses;
  }
  const year = input.graduationYear,
    cgpa = input.cgpa;
  if (year !== undefined && year !== null) {
    if (
      typeof year !== "number" ||
      !Number.isInteger(year) ||
      year < 1900 ||
      year > 2100
    )
      throw Error("Enter a graduation year between 1900 and 2100.");
    p.graduationYear = year;
  }
  if (cgpa !== undefined && cgpa !== null) {
    if (
      typeof cgpa !== "number" ||
      !Number.isFinite(cgpa) ||
      cgpa < 0 ||
      cgpa > 10
    )
      throw Error("Enter a CGPA between 0 and 10.");
    p.cgpa = cgpa;
  }
  const years = input.experienceYears;
  if (years !== undefined && years !== null) {
    if (
      typeof years !== "number" ||
      !Number.isFinite(years) ||
      years < 0 ||
      years > 100
    )
      throw Error(
        "Enter total professional experience between 0 and 100 years.",
      );
    p.experienceYears = years;
  }
  if (input.skillExperience !== undefined) {
    if (
      !Array.isArray(input.skillExperience) ||
      input.skillExperience.length > p.skills.length
    )
      throw Error("Enter one experience value per skill.");
    for (const entry of input.skillExperience) {
      if (
        !plainRecord(entry) ||
        typeof entry.skill !== "string" ||
        typeof entry.years !== "number" ||
        !Number.isFinite(entry.years) ||
        entry.years < 0 ||
        entry.years > 100
      )
        throw Error("Enter between 0 and 100 years for each skill.");
      const key = clean(entry.skill);
      const skill = p.skills.find((name) => clean(name) === key);
      if (!skill || p.skillExperience.some((item) => item.skill === skill))
        throw Error("Enter one experience value per skill.");
      p.skillExperience.push({ skill, years: entry.years });
    }
  }
  if (p.workMode.some((v) => !["remote", "hybrid", "on-site"].includes(v)))
    throw Error("Choose a supported work arrangement.");
  if (input.certificationsComplete !== undefined) {
    if (
      typeof input.certificationsComplete !== "boolean" ||
      input.certifications === undefined
    )
      throw Error("Check the certification list.");
    p.certificationsComplete = input.certificationsComplete;
  }
  if (input.marks !== undefined) {
    if (!plainRecord(input.marks)) throw Error("Check your academic marks.");
    for (const key of Object.keys(markLabels) as MarkLevel[]) {
      const score = input.marks[key];
      if (score === null || score === undefined) continue;
      if (
        typeof score !== "number" ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 100
      )
        throw Error(
          "Enter a percentage from 0 to 100 for " + markLabels[key] + ".",
        );
      p.marks[key] = score;
    }
  }
  const auth = input.authorization;
  if (auth !== undefined) {
    if (
      !plainRecord(auth) ||
      typeof auth.country !== "string" ||
      (auth.country !== "" && !countryNames.has(auth.country)) ||
      typeof auth.status !== "string" ||
      (auth.status !== "" && !Object.hasOwn(workStatuses, auth.status))
    )
      throw Error("Check your work authorization country and status.");
    p.authorization = {
      country: auth.country,
      status: auth.status as CandidateProfile["authorization"]["status"],
    };
  }
  for (const key of filters) {
    if (
      (key === "authorization" ||
        key === "marks" ||
        key === "certifications" ||
        eligibilityFilters.some((k) => k === key)) &&
      input.modes[key] === undefined &&
      input[key] === undefined
    )
      continue;
    // Profiles saved before experience tracking have neither field.
    const mode =
      key === "experience" &&
      input.modes.experience === undefined &&
      years === undefined
        ? "ignored"
        : input.modes[key];
    if (mode !== "ignored" && mode !== "required" && mode !== "preferred")
      throw Error("Choose a filter priority.");
    if (key === "marks") {
      if (
        mode !== "ignored" &&
        Object.values(p.marks).every((score) => score === null)
      )
        throw Error("Enter at least one academic percentage or choose Ignore.");
      p.modes.marks = mode;
      continue;
    }
    if (key === "certifications" && p.certificationsComplete) {
      p.modes.certifications = mode;
      continue;
    }
    if (key === "authorization") {
      if (
        mode !== "ignored" &&
        (!p.authorization.country || !p.authorization.status)
      )
        throw Error(
          "Choose a country and work authorization status or select Ignore.",
        );
      p.modes.authorization = mode;
      continue;
    }
    if (
      mode !== "ignored" &&
      (key === "compensation"
        ? p.compensation === "any"
        : key === "experience"
          ? p.experienceYears === null && !p.skillExperience.length
          : key === "graduationYear" ||
              key === "cgpa" ||
              key === "backlogs" ||
              key === "studentStatus" ||
              key === "educationGap" ||
              key === "notice" ||
              key === "agreement" ||
              key === "duration"
            ? p[key] === null
            : !p[key].length)
    )
      throw Error("Set a value for " + key + " or choose Ignore.");
    p.modes[key] = mode;
  }
  return p;
}
export async function loadProfile(): Promise<CandidateProfile | undefined> {
  const data = await chrome.storage.local.get("profile");
  return data.profile === undefined ? undefined : parseProfile(data.profile);
}
export const saveProfile = (p: CandidateProfile) =>
  chrome.storage.local.set({ profile: parseProfile(p) });
export const clearProfile = () => chrome.storage.local.remove("profile");
