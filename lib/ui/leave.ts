export type LeaveChoice = "apply" | "discard" | "stay";

// Leaving edit mode: ask only when the draft has changes.
export const shouldAskLeave = (changeCount: number): boolean => changeCount > 0;

// What happens after the human picks: "apply" leaves only when every change was applied.
export const leaveAfter = (choice: LeaveChoice, applied?: boolean): "leave" | "stay" =>
  choice === "discard" || (choice === "apply" && applied === true) ? "leave" : "stay";

// Tab inside the dialog cycles between its buttons (index -1 = focus is outside them).
export function nextFocusIndex(current: number, count: number, backwards: boolean): number {
  if (count <= 0) return -1;
  if (current < 0) return backwards ? count - 1 : 0;
  return (current + (backwards ? count - 1 : 1)) % count;
}

// The one rule for both apply buttons (bottom bar and leave dialog).
export const canApply = (busy: boolean, count: number, problem: string | null): boolean => !busy && count > 0 && !problem;
