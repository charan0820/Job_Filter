import { expect, it } from "vitest";
import { evaluate } from "../src/core/evaluate";
import type { CandidateProfile, Mode } from "../src/core/model";
import { manual } from "../src/extraction";
import { emptyProfile, parseProfile } from "../src/profile";

function screen(
  text: string,
  status: CandidateProfile["authorization"]["status"] = "now",
  country = "india",
  mode: Mode = "required",
) {
  const p = emptyProfile();
  p.authorization = { country, status };
  p.modes.authorization = mode;
  return evaluate(parseProfile(p), { ...manual(text), corrections: {} });
}
it.each([
  ["Location: India\nWe cannot sponsor events.", "now", "unknown"],
  [
    "Location: India\nVisa sponsorship is available for H-1B transfers.",
    "now",
    "unknown",
  ],
  ["Must be legally authorized to work in India.", "independent", "pass"],
  ["Must already be authorized to work in India.", "now", "fail"],
  ["Must currently be authorized to work in India.", "future", "unknown"],
  ["Location: Bengaluru, India\nNo visa sponsorship available.", "now", "fail"],
  [
    "Location: Pune, India\nWe do not provide visa sponsorship.",
    "future",
    "fail",
  ],
  [
    "Applicants must be authorised to work in India without sponsorship now or in the future.",
    "independent",
    "pass",
  ],
  ["Location: Hyderabad, India\nVisa sponsorship is available.", "now", "pass"],
  ["Location: India\nWe offer visa sponsorship.", "future", "pass"],
  ["Location: India\nVisa sponsorship may be available.", "now", "unknown"],
  [
    "Location: India\nVisa sponsorship is available.\nNo sponsorship.",
    "now",
    "unknown",
  ],
  [
    "Location: India\nAre you authorized to work in India?",
    "independent",
    "unknown",
  ],
  ["Location: India\nNo visa sponsorship required.", "now", "unknown"],
  [
    "Location: India\nApplicants must be authorized to work in Canada.",
    "independent",
    "unknown",
  ],
  [
    "Location: India\nVisa sponsorship is available for select roles only.",
    "now",
    "unknown",
  ],
  [
    "Location: India\nMust be authorized to work in India. Citizenship required.",
    "independent",
    "unknown",
  ],
  ["Location: India\nSoftware developer", "now", "unknown"],
  ["We offer visa sponsorship.", "now", "unknown"],
  ["Must be authorized to work in Canada.", "independent", "unknown"],
] as const)("checks %s", (text, status, expected) => {
  expect(screen(text, status).hardFilters[0].status).toBe(expected);
});
it("accepts aliases and cites the location and policy", () => {
  const r = screen(
    "Location: Boston, USA\nWe cannot sponsor visas.",
    "future",
    "united states",
  );
  expect(r.verdict).toBe("incompatible");
  expect(r.hardFilters[0].evidence.map((e) => e.excerpt)).toEqual([
    "We cannot sponsor visas.",
    "Boston, USA",
  ]);
  expect(
    screen("Must be authorized to work in the U.S.", "independent", "usa")
      .verdict,
  ).toBe("meets_requirements");
});
it("keeps preferences and ignored settings out of mandatory checks", () => {
  const text = "Location: India\nNo sponsorship.";
  expect(screen(text, "now", "india", "preferred").preferences[0].status).toBe(
    "fail",
  );
  expect(screen(text, "now", "india", "ignored").hardFilters).toEqual([]);
});
it("loads old profiles and validates enabled answers", () => {
  const { authorization, ...old } = emptyProfile();
  const { authorization: mode, ...modes } = old.modes;
  const p = parseProfile({ ...old, modes });
  expect(p.authorization).toEqual(authorization);
  expect(p.modes.authorization).toBe(mode);
  p.modes.authorization = "required";
  for (const answer of [
    authorization,
    { country: "india", status: "constructor" },
    { country: "invalid", status: "now" },
  ])
    expect(() => parseProfile({ ...p, authorization: answer })).toThrow();
});
