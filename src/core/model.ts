export const fields = [
  "title",
  "employer",
  "location",
  "region",
  "workMode",
  "compensation",
  "employment",
  "description",
  "qualifications",
  "skills",
  "experience",
  "education",
  "deadline",
  "startDate",
] as const;
export type Field = (typeof fields)[number];
export type Source =
  | "json_ld"
  | "page_card"
  | "public_feed"
  | "lever_feed"
  | "selected_text"
  | "manual_text"
  | "user_correction"
  | "sample";
export interface Evidence {
  source: Source;
  field: Field;
  path: string;
  excerpt: string;
}
export interface RawListingCapture {
  links?: import("./safety-links").LinkHint[];
  source: Source;
  values: Partial<Record<Field, string>>;
  evidence: Evidence[];
}
export interface NormalizedListing extends RawListingCapture {
  url?: string;
  apply?: string;
  corrections: Partial<Record<Field, string>>;
}
export type CaptureResult =
  | { kind: "success"; listing: RawListingCapture; warnings: string[] }
  | { kind: "ambiguous"; listings: RawListingCapture[]; warnings: string[] }
  | { kind: "failed"; reason: string };
export type Mode = "required" | "preferred" | "ignored";
export const academicFilters = [
  "degree",
  "graduationYear",
  "cgpa",
  "branch",
  "backlogs",
  "studentStatus",
] as const;
export const eligibilityFilters = [
  ...academicFilters,
  "educationGap",
  "duration",
  "joining",
  "notice",
  "shifts",
  "relocation",
  "agreement",
] as const;
export const shiftOptions = [
  "day",
  "evening",
  "night",
  "rotating",
  "weekend",
] as const;
export type Shift = (typeof shiftOptions)[number];
export const relocationOptions = {
  yes: "Willing to relocate",
  selected: "Only to selected cities",
  no: "Unable to relocate",
} as const;
export const studentStatuses = {
  enrolled: "Enrolled before final year",
  final: "Final-year student",
  graduated: "Graduated and no longer enrolled",
} as const;
export const workStatuses = {
  independent: "Authorized without sponsorship now or later",
  future: "Authorized now, need sponsorship later",
  now: "Need sponsorship to start",
} as const;
export const markLabels = {
  class10: "Class 10",
  class12: "Class 12",
  graduation: "Graduation",
} as const;
export type MarkLevel = keyof typeof markLabels;
export const filters = [
  "target",
  "excluded",
  "location",
  "workMode",
  "compensation",
  "employment",
  "experience",
  "authorization",
  "certifications",
  "marks",
  ...eligibilityFilters,
] as const;
export type Filter = (typeof filters)[number];
export interface CandidateProfile {
  version: 1;
  modes: Record<Filter, Mode>;
  target: string[];
  excluded: string[];
  location: string[];
  workMode: string[];
  compensation: "any" | "must_be_paid" | "amount_required" | "minimum";
  minimumPay?: { amount: number; currency: string; period: "month" | "year" };
  employment: string[];
  experienceYears: number | null;
  authorization: { country: string; status: keyof typeof workStatuses | "" };
  certifications: string[];
  certificationsComplete: boolean;
  marks: Record<MarkLevel, number | null>;
  skillExperience: { skill: string; years: number }[];
  degree: string[];
  graduationYear: number | null;
  cgpa: number | null;
  branch: string;
  backlogs: number | null;
  clearedBacklogs: boolean | null;
  studentStatus: keyof typeof studentStatuses | null;
  duration: number | null;
  educationGap: number | null;
  durationUnit: "weeks" | "months";
  joining: string;
  notice: number | null;
  shifts: Shift[];
  relocation: keyof typeof relocationOptions | "";
  relocationCities: string[];
  agreement: number | null;
  remoteAnywhere: boolean;
  skills: string[];
}
export type Status = "pass" | "fail" | "unknown" | "not_applicable";
export interface FilterResult {
  filter: Filter;
  mode: Mode;
  status: Status;
  reasonCode: string;
  explanation: string;
  evidence: Evidence[];
}
export interface SkillMention {
  name: string;
  evidence: Evidence;
  importance: "required" | "preferred" | "mentioned";
}
export interface EvaluationResult {
  safety: import("./safety").SafetyFinding[];
  verdict:
    | "meets_requirements"
    | "incompatible"
    | "needs_verification"
    | "no_requirements_configured";
  hardFilters: FilterResult[];
  preferences: FilterResult[];
  results: FilterResult[];
  technicalFit: { matched: SkillMention[]; unrecorded: SkillMention[] };
}
export const MAX_TEXT = 64000;
export const clean = (value: string) =>
  value.trim().replace(/\s+/g, " ").toLowerCase();
export function plainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
