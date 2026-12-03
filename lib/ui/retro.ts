import type { LatestClosedWeekRetro, WeekRetroCandidate, WeekRetroChips, WeekRetroRow, WeekRetroTodo, WeeklyRetro } from "../../db/weekly-retro";
import { diffText } from "./exec";
import { RETRO_TEXT } from "./retro-text";

export const DRILL_VALUES = ["all", "done", "late", "blocked", "time"] as const;
export type DrillValue = (typeof DRILL_VALUES)[number];

// The time comparison uses the same underlying rows as the plan count.
export const drillOf = (value: string | undefined): DrillValue | null => (DRILL_VALUES.find((v) => v === value) ?? null);

export const retroHref = (weekId: string, show?: DrillValue | null): string => `/retro?week=${encodeURIComponent(weekId)}${show ? `&show=${show}` : ""}`;

// The weeks come newest first: "previous" is the older neighbour, "next" the newer one.
export function weekNeighbors(weekIds: readonly string[], selected: string): { prev: string | null; next: string | null } {
  const i = weekIds.indexOf(selected);
  if (i < 0) return { prev: null, next: null };
  return { prev: weekIds[i + 1] ?? null, next: i > 0 ? weekIds[i - 1] : null };
}

export type StatusView = { label: string; text: string };

// One caught (or not caught) boss of the week: `15 → 17 (+2)` with a calm word; faster is only a word, never a problem.
export function rowStatus(row: Pick<WeekRetroRow, "status" | "expectedMinutes" | "actualMinutes">): StatusView {
  const expected = row.expectedMinutes ?? 0;
  switch (row.status) {
    case "undone": return { label: RETRO_TEXT.undone, text: "" };
    case "late": return { label: RETRO_TEXT.late, text: diffText(expected, row.actualMinutes) };
    case "early": return { label: RETRO_TEXT.early, text: diffText(expected, row.actualMinutes) };
    case "on-time": return { label: RETRO_TEXT.onTime, text: diffText(expected, row.actualMinutes) };
    default: return { label: "", text: row.expectedMinutes === null ? "" : `${expected}` }; // untimed: no actual minutes to compare
  }
}

// ---- the question on the first visit after a week ------------------------------------------------

export type Choice = { change: boolean; minutes: number };
export type PendingRetro = { planId: string; title: string; rows: WeekRetroRow[] };

export type RetroOverlayGroup = {
  characterId: string | null;
  characterName: string | null;
  characterColor: string | null;
  jobKey: string | null;
  rows: WeekRetroTodo[];
};
export type RetroOverlay = {
  plan: WeeklyRetro["plan"];
  decision: WeeklyRetro["decision"];
  decisionRows: WeekRetroCandidate[];
  chips: WeekRetroChips;
  previous: WeeklyRetro["previous"];
  groups: RetroOverlayGroup[];
};
export type RetroBell = LatestClosedWeekRetro;

// Only offer whole-minute changes to active registrations.
export const decisionRows = <T extends WeekRetroCandidate>(rows: readonly T[]): T[] =>
  rows.filter((r) => r.canUpdateRegistration && r.registrationDiffMinutes !== null
    && Math.abs(r.registrationDiffMinutes) >= 1 && r.actualMinutesPerUnit !== null);

export const defaultChoices = (rows: readonly WeekRetroCandidate[]): Record<string, Choice> =>
  Object.fromEntries(rows.map((r) => [r.entryId, { change: false, minutes: clampMinutes(r.actualMinutesPerUnit ?? 1) }]));

// The time chip shows the same rows as the plan chip.
export function matchesRetroDrill(row: WeekRetroTodo, drill: DrillValue): boolean {
  return drill === "all" || drill === "time" || row[drill];
}

// What `확인` sends: only the rows set to change. An empty list is a valid answer (it marks the week decided).
export const decisionChanges = (choices: Record<string, Choice>): { entryId: string; minutes: number }[] =>
  Object.entries(choices).flatMap(([entryId, c]) => (c.change ? [{ entryId, minutes: c.minutes }] : []));

export const clampMinutes = (n: number): number => Math.min(10000, Math.max(1, Math.round(n) || 1));
