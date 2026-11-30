// Counter cell: a SQUARE cut into N wedges from 12 o'clock, clockwise.

// Point on the square border (size x size) at an angle in turns (0 = top, clockwise).
function edge(turn: number, size: number): [number, number] {
  const a = turn * 2 * Math.PI, dx = Math.sin(a), dy = -Math.cos(a), h = size / 2;
  const t = h / Math.max(Math.abs(dx), Math.abs(dy));
  return [h + dx * t, h + dy * t];
}

// Polygon points of wedge i of n; the square's corners between the two rays are included.
export function wedgePoints(i: number, n: number, size: number): string {
  const a0 = i / n, a1 = (i + 1) / n, h = size / 2;
  const pts: [number, number][] = [[h, h], edge(a0, size)];
  for (const turn of [1 / 8, 3 / 8, 5 / 8, 7 / 8]) if (turn > a0 && turn < a1) pts.push(edge(turn, size));
  pts.push(edge(a1, size));
  return pts.map(([x, y]) => `${+x.toFixed(2)},${+y.toFixed(2)}`).join(" ");
}

export type WedgeState = "locked" | "today" | "empty";

// Earlier days strong (locked), today light, the rest empty.
export const wedgeStates = (target: number, floor: number, units: number): WedgeState[] =>
  Array.from({ length: Math.max(0, target) }, (_, i) => (i < floor ? "locked" : i < floor + units ? "today" : "empty"));

// One click adds one; at the target it returns to the floor (earlier days stay).
export function cycleCount(floor: number, count: number, target: number): number {
  const f = Math.min(Math.max(0, floor), target);
  return count >= target ? f : Math.max(f, count) + 1;
}

// Units sent to the server = shown count minus the floor.
export const unitsToSend = (floor: number, count: number): number => Math.max(0, count - floor);
