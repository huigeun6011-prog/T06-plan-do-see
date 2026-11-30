import { expect, it } from "vitest";
import { formatDeadline } from "../lib/ui/deadline";

it("formats in Seoul time", () => {
  expect(formatDeadline("2026-12-14T14:59:00Z")).toBe("12/14 23:59");
  expect(formatDeadline("2026-12-31T15:00:00Z")).toBe("1/1 00:00");
});
it("ignores missing or bad values", () => {
  expect(formatDeadline(undefined)).toBeNull();
  expect(formatDeadline(null)).toBeNull();
  expect(formatDeadline("nope")).toBeNull();
});
