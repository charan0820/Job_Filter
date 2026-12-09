import { expect, test } from "vitest";
import {
  followUpState,
  localDay,
  validDate,
  nextMidnight,
} from "../src/follow-up";
test("the next refresh uses the following local calendar day", () => {
  expect(nextMidnight(new Date(2026, 11, 31, 23, 59, 59))).toEqual(
    new Date(2027, 0, 1),
  );
  expect(nextMidnight(new Date(2028, 1, 28))).toEqual(new Date(2028, 1, 29));
});
test("follow-ups change at local midnight", () => {
  const before = localDay(new Date(2026, 11, 31, 23, 59));
  const after = localDay(new Date(2027, 0, 1, 0, 1));
  expect(before).toBe("2026-12-31");
  expect(after).toBe("2027-01-01");
  expect(followUpState(after, before)).toBe("upcoming");
  expect(followUpState(after, after)).toBe("today");
  expect(followUpState(before, after)).toBe("overdue");
  expect(followUpState(undefined, after)).toBe("none");
});
test("only real calendar dates are accepted", () => {
  expect(validDate("2028-02-29")).toBe(true);
  for (const day of [
    "2027-02-29",
    "2026-11-31",
    "2026-12-09T00:00:00Z",
    "0000-01-01",
    "tomorrow",
  ])
    expect(validDate(day)).toBe(false);
});
