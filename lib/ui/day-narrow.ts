// UI-only helpers for narrowing the today-plan candidates: by character icon and by must-do pins.
// Pure and independent of the server contract; the panel feeds them ids it already has.

export type PinPlace = "any" | "first" | "last"; // any = anywhere, first/last = also pinned to an end
export type Pins = Record<string, PinPlace>; // todo id -> pin

const CYCLE: (PinPlace | null)[] = [null, "any", "first", "last"];

// One tap on the pin icon moves: off -> must -> first -> last -> off.
export function cyclePin(pins: Pins, todoId: string): Pins {
  const at = CYCLE.indexOf(pins[todoId] ?? null);
  const next = CYCLE[(at + 1) % CYCLE.length];
  const { [todoId]: _old, ...rest } = pins;
  void _old;
  return next ? { ...rest, [todoId]: next } : rest;
}

// A pin only counts while its todo is still a candidate (done or removed ones drop out).
export const activePins = (pins: Pins, candidates: ReadonlySet<string>): Pins =>
  Object.fromEntries(Object.entries(pins).filter(([id]) => candidates.has(id)));

export const mustIds = (pins: Pins): string[] => Object.keys(pins);

// Narrow incomplete candidates by character; `null` = all characters.
export const narrowByCharacter = <T extends { characterId: string }>(runs: readonly T[], characterId: string | null): T[] =>
  characterId === null ? [...runs] : runs.filter((r) => r.characterId === characterId);

// Characters that still have a candidate, in first-seen order (the icon row).
export const candidateCharacters = (runs: readonly { characterId: string }[]): string[] => [...new Set(runs.map((r) => r.characterId))];

// Move first-pinned ids to the front and last-pinned to the back; everything else keeps its order.
export function placePins(order: readonly string[], pins: Pins): string[] {
  const first = order.filter((id) => pins[id] === "first");
  const last = order.filter((id) => pins[id] === "last");
  const mid = order.filter((id) => pins[id] !== "first" && pins[id] !== "last");
  return [...first, ...mid, ...last];
}

// Execution number shown on a cell (1-based), or undefined when it is not in the order.
export const executionNo = (order: readonly string[], todoId: string): number | undefined => {
  const i = order.indexOf(todoId);
  return i < 0 ? undefined : i + 1;
};

export const PIN_LABEL: Record<PinPlace, string> = { any: "꼭 하기", first: "먼저 하기", last: "마지막에 하기" };
export const pinAria = (title: string, pin: PinPlace | undefined): string => `${title}, ${pin ? PIN_LABEL[pin] : "고정 안 함"}`;
