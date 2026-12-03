// UI-only helpers for narrowing today-plan candidates: by character icon and by must-do pins.
import type { MustDoPosition } from "../day-planner";

export type Pins = Record<string, MustDoPosition>; // todo id -> pin

type Picked = Record<string, number>;

// Pin to a place (any/first/last); a pinned todo is always picked with ALL its remaining units (the planner includes them all).
export function setPin(pins: Pins, picks: Picked, todoId: string, place: MustDoPosition, units: number): { pins: Pins; picks: Picked } {
  return { pins: { ...pins, [todoId]: place }, picks: { ...picks, [todoId]: units } };
}

// A tap on a boss in the home list: pinned -> off (pin and pick removed); otherwise (unpicked or only recommended) -> required.
export function tapListPin(pins: Pins, picks: Picked, todoId: string, units: number): { pins: Pins; picks: Picked } {
  if (pins[todoId]) {
    const { [todoId]: _p, ...restPins } = pins;
    const { [todoId]: _k, ...restPicks } = picks;
    void _p; void _k;
    return { pins: restPins, picks: restPicks };
  }
  return setPin(pins, picks, todoId, "any", units);
}

// A pin only counts while its todo is still a pinnable candidate.
export const activePins = (pins: Pins, pinnable: ReadonlySet<string>): Pins =>
  Object.fromEntries(Object.entries(pins).filter(([id]) => pinnable.has(id)));

export const samePins = (a: Pins, b: Pins): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

// Narrow candidates by character; `null` keeps all.
export const narrowByCharacter = <T extends { characterId: string }>(runs: readonly T[], characterId: string | null): T[] =>
  characterId === null ? [...runs] : runs.filter((r) => r.characterId === characterId);

// Candidates the recommendation may plan: only the selected character's, plus pinned todos of any character; `null` keeps all.
export const runsForRecommendation = <T extends { characterId: string; todoId: string }>(runs: readonly T[], characterId: string | null, pins: Pins): T[] =>
  characterId === null ? [...runs] : runs.filter((r) => r.characterId === characterId || r.todoId in pins);

// Characters that still have a candidate, in first-seen order (the icon row).
export const candidateCharacters = (runs: readonly { characterId: string }[]): string[] => [...new Set(runs.map((r) => r.characterId))];

export const PIN_LABEL: Record<MustDoPosition, string> = { any: "꼭 하기", first: "먼저 하기", last: "마지막에 하기" };
export const pinAria = (title: string, pin: MustDoPosition | undefined): string => `${title}, ${pin ? PIN_LABEL[pin] : "고정 안 함"}`;
