export type LeaveChoice = "apply" | "discard" | "stay";

// Leaving edit mode: ask only when the draft has changes.
export const shouldAskLeave = (changeCount: number): boolean => changeCount > 0;

// What happens after the human picks: "apply" leaves only when every change was applied.
export const leaveAfter = (choice: LeaveChoice, applied?: boolean): "leave" | "stay" =>
  choice === "discard" || (choice === "apply" && applied === true) ? "leave" : "stay";
