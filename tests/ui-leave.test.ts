import { expect, it } from "vitest";
import { leaveAfter, shouldAskLeave } from "../lib/ui/leave";

it("asks only with changes", () => { expect(shouldAskLeave(0)).toBe(false); expect(shouldAskLeave(2)).toBe(true); });
it("leave decisions", () => {
  expect(leaveAfter("discard")).toBe("leave");
  expect(leaveAfter("apply", true)).toBe("leave");
  expect(leaveAfter("apply", false)).toBe("stay");
  expect(leaveAfter("stay")).toBe("stay");
});
