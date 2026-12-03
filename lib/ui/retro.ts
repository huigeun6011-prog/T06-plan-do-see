import type { LatestClosedWeekRetro, PreviousBossResult, WeekRetroCandidate, WeekRetroChips, WeekRetroRow, WeekRetroTodo, WeeklyRetro } from "../../db/weekly-retro";
import { RETRO_OVERLAY_TEXT, RETRO_TEXT } from "./retro-text";

export const DRILL_VALUES = ["all", "done", "late", "blocked", "time"] as const;
export type DrillValue = (typeof DRILL_VALUES)[number];

// ---- the question on the first visit after a week ------------------------------------------------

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

// The time chip shows the same rows as the plan chip.
export function matchesRetroDrill(row: WeekRetroTodo, drill: DrillValue): boolean {
  return drill === "all" || drill === "time" || row[drill];
}

export const clampMinutes = (n: number): number => Math.min(10000, Math.max(1, Math.round(n) || 1));

// ---- the overlay -------------------------------------------------------------------------------------

export const signed = (n: number): string => (n === 0 ? "0" : n < 0 ? `−${-n}` : `+${n}`);

export type Tone = "late" | "fast" | "blocked" | "";
// Slower than registered is red, faster is blue, equal has no color.
export const minutesTone = (diff: number | null): Tone => (!diff ? "" : diff > 0 ? "late" : "fast");

// The time chip is a signed number of minutes; the others are counts.
export const chipText = (chips: WeekRetroChips, key: DrillValue): string => (key === "time" ? signed(chips.time) : String(chips[key]));

// This week's result of one boss row, e.g. `지연 +4분` (red), `빠름 −3분` (blue), `완료 30분`, `막힘 · 미완료`.
export function rowLine(row: Pick<WeekRetroTodo, "status" | "actualMinutes" | "diffMinutes" | "blocked">): { text: string; tone: Tone } {
  const minutes = row.actualMinutes === null ? "" : `${row.actualMinutes}${RETRO_OVERLAY_TEXT.minutes}`;
  const diff = row.diffMinutes === null ? "" : `${signed(row.diffMinutes)}${RETRO_OVERLAY_TEXT.minutes}`;
  switch (row.status) {
    case "late": return { text: `${RETRO_TEXT.late} ${diff}`.trim(), tone: "late" };
    case "early": return { text: `${RETRO_TEXT.early} ${diff}`.trim(), tone: "fast" };
    case "undone": return row.blocked ? { text: `${RETRO_OVERLAY_TEXT.blocked} · ${RETRO_TEXT.undone}`, tone: "blocked" } : { text: RETRO_TEXT.undone, tone: "" };
    default: return { text: `${RETRO_OVERLAY_TEXT.done} ${minutes}`.trim(), tone: "" };
  }
}

// The same boss a week earlier: the number the row shows (`+6분`, `31분`, `미완료`), `—` when there is none.
export function previousText(prev: PreviousBossResult | null): string {
  const label = RETRO_OVERLAY_TEXT.previous;
  if (!prev) return `${label} ${RETRO_OVERLAY_TEXT.none}`;
  const m = RETRO_OVERLAY_TEXT.minutes;
  switch (prev.status) {
    case "late": case "early": return `${label} ${prev.diffMinutes === null ? RETRO_OVERLAY_TEXT.none : `${signed(prev.diffMinutes)}${m}`}`;
    case "undone": return `${label} ${RETRO_TEXT.undone}`;
    default: return `${label} ${prev.actualMinutes === null ? RETRO_OVERLAY_TEXT.done : `${prev.actualMinutes}${m}`}`;
  }
}

// A chip hides rows and then the groups left empty.
export const filterGroups = (groups: readonly RetroOverlayGroup[], drill: DrillValue): RetroOverlayGroup[] =>
  groups.map((g) => ({ ...g, rows: g.rows.filter((r) => matchesRetroDrill(r, drill)) })).filter((g) => g.rows.length > 0);

// Rows to ask about, grouped by character (first appearance order).
export function groupCandidates(rows: readonly WeekRetroCandidate[]): { characterId: string; characterName: string | null; characterColor: string | null; rows: WeekRetroCandidate[] }[] {
  const out = new Map<string, { characterId: string; characterName: string | null; characterColor: string | null; rows: WeekRetroCandidate[] }>();
  for (const r of rows) {
    const g = out.get(r.characterId) ?? { characterId: r.characterId, characterName: r.characterName, characterColor: r.characterColor, rows: [] };
    g.rows.push(r);
    out.set(r.characterId, g);
  }
  return [...out.values()];
}

export type OverlayChoice = { on: boolean; minutes: number };
// Every row starts checked, at last week's actual minutes per unit.
export const overlayChoices = (rows: readonly WeekRetroCandidate[]): Record<string, OverlayChoice> =>
  Object.fromEntries(rows.map((r) => [r.entryId, { on: true, minutes: clampMinutes(r.actualMinutesPerUnit ?? 1) }]));
// `적용` sends the checked rows only; an empty list (nothing checked, or `넘기기`) just marks the week decided.
export const overlayChanges = (choices: Record<string, OverlayChoice>): { entryId: string; minutes: number }[] =>
  Object.entries(choices).flatMap(([entryId, c]) => (c.on ? [{ entryId, minutes: clampMinutes(c.minutes) }] : []));

export const FACE_PATH = "/maple/job-faces";
export const faceSrc = (jobKey: string | null): string | null => (jobKey ? `${FACE_PATH}/${encodeURIComponent(jobKey)}.webp` : null);
export const faceLetters = (name: string | null): string => [...(name ?? "").trim()].slice(0, 2).join("");
