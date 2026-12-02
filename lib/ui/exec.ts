import type { DayPlanPick } from "../../db/day-plan";
import type { WeekTodo } from "../../db/week";
import type { Draft, TodoDraft } from "./draft";

// ---- the execution list of a confirmed plan --------------------------------------------------------

// `15 → 12 (−3)`: expected, actual, and the difference. Faster is just a number (no problem color, no tolerance).
export function diffText(expected: number, actual: number | null): string {
  if (actual === null) return "";
  const diff = actual - expected;
  return `${expected} → ${actual} (${diff === 0 ? "0" : diff < 0 ? `−${-diff}` : `+${diff}`})`;
}

// A typed number wins; else the start/stop times; else what the server recorded today.
export function actualMinutes(a: { typed?: number | null; startedAt?: string | null; endedAt?: string | null; recorded: number | null }): number | null {
  if (a.typed !== undefined && a.typed !== null) return a.typed;
  if (a.startedAt && a.endedAt) {
    const ms = Date.parse(a.endedAt) - Date.parse(a.startedAt);
    if (Number.isFinite(ms) && ms >= 0) return Math.round(ms / 60000);
  }
  return a.recorded;
}

// The minutes recorded today for a todo (the week data only keeps the latest run's minutes).
export const recordedToday = (t: Pick<WeekTodo, "last_run_date" | "last_run_minutes">, today: string): number | null =>
  t.last_run_date === today ? t.last_run_minutes : null;

// The typed field: empty removes the draft value (the times derive it), digits set it, anything else is ignored.
export function parseMinutesInput(text: string): number | undefined | "ignore" {
  const t = text.trim();
  if (t === "") return undefined;
  if (!/^\d{1,5}$/.test(t)) return "ignore";
  return Math.min(10000, Number(t));
}

// ▶ stores the start only (a restart drops an old stop); × clears both.
export const startPatch = (now: Date): TodoDraft => ({ startedAt: now.toISOString(), endedAt: undefined });
export const clearTimesPatch = (): TodoDraft => ({ startedAt: null, endedAt: null });

// ■ stores the stop and marks the pick done: the check for a plain todo, today's units up to the plan's for a counter.
export function stopPatch(now: Date, todo: Pick<WeekTodo, "target_count" | "is_done" | "today_units" | "other_days_units">, pick: Pick<DayPlanPick, "units_before" | "planned_units">): TodoDraft {
  const patch: TodoDraft = { endedAt: now.toISOString() };
  if (todo.target_count === 1) {
    if (!todo.is_done) patch.done = true;
  } else {
    const units = Math.min(todo.target_count - todo.other_days_units, pick.units_before + pick.planned_units);
    if (units > todo.today_units) patch.units = units;
  }
  return patch;
}

export type TimerState = "idle" | "running" | "stopped";
export const timerState = (t: TodoDraft | undefined): TimerState => (t?.startedAt && !t.endedAt ? "running" : t?.startedAt && t.endedAt ? "stopped" : "idle");

// The reason shown for a not-done pick: the typed draft text, else the saved one.
export function reasonText(draft: Draft, todoId: string, saved: string | null): string {
  const m = draft.pickMiss?.[todoId];
  return m ? (m.reason ?? "") : (saved ?? "");
}

// Typing a reason: empty means clear (null).
export const withReason = (draft: Draft, planId: string, todoId: string, text: string): Draft => ({
  ...draft, pickMiss: { ...draft.pickMiss, [todoId]: { planId, reason: text.trim() === "" ? null : text.slice(0, 200) } },
});
