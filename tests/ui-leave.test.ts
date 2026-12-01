import { expect, it } from "vitest";
import { leaveAfter, shouldAskLeave } from "../lib/ui/leave";

it("asks only with changes", () => { expect(shouldAskLeave(0)).toBe(false); expect(shouldAskLeave(2)).toBe(true); });
it("leave decisions", () => {
  expect(leaveAfter("discard")).toBe("leave");
  expect(leaveAfter("apply", true)).toBe("leave");
  expect(leaveAfter("apply", false)).toBe("stay");
  expect(leaveAfter("stay")).toBe("stay");
});

import { nextFocusIndex } from "../lib/ui/leave";
it("Tab cycles inside the dialog", () => {
  expect(nextFocusIndex(2, 3, false)).toBe(0);
  expect(nextFocusIndex(0, 3, true)).toBe(2);
  expect(nextFocusIndex(-1, 3, false)).toBe(0);
  expect(nextFocusIndex(-1, 3, true)).toBe(2);
});
