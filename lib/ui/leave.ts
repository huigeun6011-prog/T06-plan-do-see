import { emptyDraft, type Draft } from "./draft";

export type LeaveChoice = "apply" | "discard" | "stay";

// Leaving edit mode: ask only when the draft has changes.
export const shouldAskLeave = (changeCount: number): boolean => changeCount > 0;

// Home and edit share one draft. Checks (todo / run / pick keys) belong to Home; everything else belongs to the edit mode.
const HOME_KEY = /^(todo|run|pick)\./;
type Scope = "view" | "edit";
const inScope = (scope: Scope, key: string) => HOME_KEY.test(key) === (scope === "view");

// Leaving `from`: how many unapplied changes of THAT mode are there? (Only they matter for the dialog.)
export const leaveCount = (from: Scope, keys: string[]): number => keys.filter((k) => inScope(from, k)).length;

// A draft without the changes of one mode (the other mode's changes stay).
export function discardScope(draft: Draft, from: Scope): Draft {
  const empty = emptyDraft();
  if (from === "edit") return { ...empty, todos: draft.todos, todoDate: draft.todoDate, pickMiss: draft.pickMiss };
  return { ...draft, todos: {}, todoDate: undefined, pickMiss: undefined };
}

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
