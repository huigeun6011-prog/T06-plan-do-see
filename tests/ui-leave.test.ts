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

import { canApply } from "../lib/ui/leave";
it("one apply rule for both buttons", () => {
  expect(canApply(false, 2, null)).toBe(true);
  expect(canApply(true, 2, null)).toBe(false);
  expect(canApply(false, 0, null)).toBe(false);
  expect(canApply(false, 2, "이름을 입력하세요")).toBe(false);
});

import { discardScope, leaveCount } from "../lib/ui/leave";
import { emptyDraft } from "../lib/ui/draft";
const HOME = ["todo.done:a", "run.times:a", "pick.miss:b"];
const EDIT = ["entry.edit:x", "char.rename:y", "entries.order:z"];
it("leaving counts only the changes of the mode being left", () => {
  for (const [keys, home, edit] of [[[], 0, 0], [HOME, 3, 0], [EDIT, 0, 3], [[...HOME, ...EDIT], 3, 3]] as const) {
    expect(leaveCount("view", [...keys])).toBe(home);
    expect(leaveCount("edit", [...keys])).toBe(edit);
  }
  expect(shouldAskLeave(leaveCount("edit", HOME))).toBe(false); // Home checks never trigger the edit dialog
  expect(shouldAskLeave(leaveCount("view", EDIT))).toBe(false);
});
it("discarding one mode keeps the other mode's changes", () => {
  const d = { ...emptyDraft(), todos: { a: { done: true } }, todoDate: { a: "2026-12-03" }, entries: { ...emptyDraft().entries, deleted: ["x"] } };
  const home = discardScope(d, "view");
  expect(home.todos).toEqual({}); expect(home.entries.deleted).toEqual(["x"]);
  const edit = discardScope(d, "edit");
  expect(edit.todos).toEqual({ a: { done: true } }); expect(edit.todoDate).toEqual({ a: "2026-12-03" }); expect(edit.entries.deleted).toEqual([]);
});
