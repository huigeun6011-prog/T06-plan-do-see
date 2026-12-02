// UI-only helpers for narrowing today-plan candidates: by character icon and by must-do pins.
import type { MustDoPosition } from "../day-planner";

export type Pins = Record<string, MustDoPosition>; // todo id -> pin

const CYCLE: (MustDoPosition | null)[] = [null, "any", "first", "last"];

// One tap on the pin icon moves: off -> any -> first -> last -> off.
export function cyclePin(pins: Pins, todoId: string): Pins {
  const next = CYCLE[(CYCLE.indexOf(pins[todoId] ?? null) + 1) % CYCLE.length];
  const { [todoId]: _old, ...rest } = pins;
  void _old;
  return next ? { ...rest, [todoId]: next } : rest;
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

// Characters that still have a candidate, in first-seen order (the icon row).
export const candidateCharacters = (runs: readonly { characterId: string }[]): string[] => [...new Set(runs.map((r) => r.characterId))];

const PIN_LABEL: Record<MustDoPosition, string> = { any: "꼭 하기", first: "먼저 하기", last: "마지막에 하기" };
export const pinAria = (title: string, pin: MustDoPosition | undefined): string => `${title}, ${pin ? PIN_LABEL[pin] : "고정 안 함"}`;
