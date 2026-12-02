import type { WeekData, WeekTodo } from "../../db/week";
import type { ConfirmDayPlanInput, DayPlanPick, DayPlanSource } from "../../db/day-plan";
import { simulate, transitionMinutesFor, type Plan, type Run, type Segment } from "../day-planner";
import { dopingLevel } from "../doping";
import type { DopingItem } from "../doping-items";
import { DAY_PLAN } from "../limits";
import { classifyWeekTodo, remainingUnits } from "../week-logic";

// ---- the runs the planner works on ---------------------------------------------------------------

export const plannedMesoPerUnit = (todo: WeekTodo | undefined, cut: ReadonlySet<string>): number =>
  todo?.kind === "boss" && !(todo.entry_id && cut.has(todo.entry_id)) ? todo.meso / todo.target_count : 0;

// Every UNDONE boss or mission with minutes becomes a run; items without minutes (timer off) are skipped without an error.
// Bosses carry their doping level and meso (price / party; 0 when the entry is cut by the crystal limit), missions are leftover filler.
export function buildDayRuns(week: WeekData): { runs: Run[]; todos: Map<string, WeekTodo>; monthly: Set<string> } {
  const cut = new Set([...week.summary.weekly.cutEntryIds, ...week.summary.monthly.cutEntryIds]);
  const runs: Run[] = [];
  const todos = new Map<string, WeekTodo>();
  const monthly = new Set<string>(); // todo ids of the monthly plan
  for (const period of [week.weekly, week.monthly]) {
    for (const g of period.groups) {
      for (const t of [...g.bosses, ...g.missions]) {
        todos.set(t.id, t);
        if (period === week.monthly) monthly.add(t.id);
        const units = t.is_done ? 0 : remainingUnits(t);
        const unitMinutes = Math.round((t.expected_minutes ?? 0) / t.target_count);
        if (units < 1 || !(unitMinutes > 0)) continue;
        const boss = t.kind === "boss";
        runs.push({
          todoId: t.id, characterId: g.character.id, title: t.title, unitMinutes, units, kind: boss ? "boss" : "mission",
          mesoPerUnit: plannedMesoPerUnit(t, cut),
          level: boss ? dopingLevel(t.doping) : "쌀먹",
        });
      }
    }
  }
  return { runs, todos, monthly };
}

// The recommendation only plans weekly items: monthly ones (the monthly boss) are done whenever the human likes. A hand pick may still take them.
export const recommendRuns = (runs: readonly Run[], monthly: ReadonlySet<string>): Run[] => runs.filter((r) => !monthly.has(r.todoId));

// ---- pick mode ------------------------------------------------------------------------------------

export type Picks = Record<string, number>; // todo id -> planned units (>= 1)

// One tap: a boss toggles; a counter adds one planned unit and wraps back to 0 after the remaining ones.
export function cyclePick(picks: Picks, todoId: string, remaining: number): Picks {
  const now = picks[todoId] ?? 0;
  const next = now >= remaining ? 0 : now + 1;
  const { [todoId]: _old, ...rest } = picks;
  void _old;
  return next ? { ...rest, [todoId]: next } : rest;
}

export const runsFromPicks = (all: readonly Run[], picks: Picks): Run[] =>
  all.flatMap((r) => (picks[r.todoId] ? [{ ...r, units: Math.min(r.units, picks[r.todoId]) }] : []));

const unitsOf = (plan: Plan) => [...plan.segments.flatMap((s) => [...s.blocks.flatMap((b) => b.runs), ...s.freeRuns])];

export function picksFromPlan(plan: Plan): Picks {
  const out: Picks = {};
  for (const r of unitsOf(plan)) out[r.todoId] = (out[r.todoId] ?? 0) + 1;
  return out;
}

// The todos in plan order (the number badges): each segment, its blocks first, then its free runs.
export function planOrder(plan: Plan): string[] {
  return [...new Set(unitsOf(plan).map((r) => r.todoId))];
}

export const samePicks = (a: Picks, b: Picks): boolean => {
  const ka = Object.keys(a);
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

// `recommended` only while the picks are exactly what the recommendation gave.
export const pickSource = (picks: Picks, recommended: Picks | null): DayPlanSource => (recommended && samePicks(picks, recommended) ? "recommended" : "own");

// ---- confirm ---------------------------------------------------------------------------------------

// The server takes minutes, doping and title from the database: only ids, units, order and block go over.
export function confirmPayload(plan: Plan, budgetMinutes: number, source: DayPlanSource): ConfirmDayPlanInput {
  const picks: ConfirmDayPlanInput["picks"] = [];
  const seen = new Set<string>();
  const counts = picksFromPlan(plan);
  let blockNo = 0;
  for (const seg of plan.segments) {
    const place = (todoId: string, no: number | null, level: 2 | 3 | null) => {
      if (seen.has(todoId)) return;
      seen.add(todoId);
      picks.push({ todoId, position: picks.length + 1, plannedUnits: counts[todoId], blockNo: no, blockLevel: level });
    };
    for (const b of seg.blocks) { blockNo++; for (const r of b.runs) place(r.todoId, blockNo, b.level); }
    for (const r of seg.freeRuns) place(r.todoId, null, null);
  }
  return { budgetMinutes, pickSource: source, picks };
}

// Shape guard for the server action (values are validated by confirmDayPlan itself).
export function toConfirmInput(raw: unknown): ConfirmDayPlanInput {
  const o = raw as Partial<ConfirmDayPlanInput> | null;
  if (!o || typeof o !== "object" || !Array.isArray(o.picks)) throw new TypeError("bad confirm input");
  return { budgetMinutes: o.budgetMinutes as number, pickSource: o.pickSource as DayPlanSource, picks: o.picks };
}

// ---- timeline display model ------------------------------------------------------------------------

type UnitRun = Segment["freeRuns"][number];
export type RunGroup = { run: UnitRun; count: number };
// One column of the horizontal plan: a 30-minute block (with its level band) or the free runs; the drinks that fall inside it.
export type ColumnView = {
  kind: "block" | "free"; level: 2 | 3 | null; label: string | null; underfilled: boolean;
  startMinute: number; minutes: number; drinks: { minute: number; item: DopingItem }[]; runs: RunGroup[];
};
// The total shown for a sequence: its run minutes plus the transition time (when the planner provides one).
export const segmentTotal = (seg: { minutes: number; transitionMinutes?: number }): number => Math.round(seg.minutes + (seg.transitionMinutes ?? 0));

export type SegmentView = {
  cols: ColumnView[];
  characterId: string; startMinute: number; minutes: number; transitionMinutes: number; slackMinutes: number; meso: number;
  start: DopingItem[]; // drunk when the segment starts
  rail: { minute: number; pct: number; item: DopingItem }[]; // re-drinks later in the segment
  blocks: { level: 2 | 3; label: string; minutes: number; transitionMinutes: number; slackMinutes: number; underfilled: boolean; runs: RunGroup[] }[];
  free: RunGroup[];
};

// Consecutive units of one todo (a counter) show as one tile with a count.
export function groupUnits(runs: readonly UnitRun[]): RunGroup[] {
  const out: RunGroup[] = [];
  for (const run of runs) {
    const last = out[out.length - 1];
    if (last && last.run.todoId === run.todoId) last.count++;
    else out.push({ run, count: 1 });
  }
  return out;
}

export function segmentView(seg: Segment, items: readonly DopingItem[]): SegmentView {
  const steps = simulate(seg, items);
  const first = steps.filter((s) => s.minute <= seg.startMinute);
  // Columns in time order (blocks, then the free runs); every drink goes to the column whose minutes contain it.
  const spans: { kind: "block" | "free"; level: 2 | 3 | null; label: string | null; underfilled: boolean; minutes: number; runs: RunGroup[] }[] = [
    ...seg.blocks.map((b) => ({ kind: "block" as const, level: b.level as 2 | 3, label: `${Math.round(b.minutes)}/${b.capacityMinutes}`, underfilled: b.underfilled, minutes: b.minutes, runs: groupUnits(b.runs) })),
    ...(seg.freeRuns.length ? [{ kind: "free" as const, level: null, label: null, underfilled: false, minutes: seg.freeRuns.reduce((n, r) => n + r.unitMinutes, 0), runs: groupUnits(seg.freeRuns) }] : []),
  ];
  let at = seg.startMinute;
  const cols = spans.map((c, i): ColumnView => {
    const startMinute = at;
    at += c.minutes;
    const last = i === spans.length - 1;
    return { ...c, startMinute, drinks: steps.filter((st) => st.minute >= startMinute && (last || st.minute < at)).map((st) => ({ minute: st.minute, item: st.item })) };
  });
  return {
    cols,
    characterId: seg.characterId, startMinute: seg.startMinute, minutes: seg.minutes,
    transitionMinutes: seg.transitionMinutes, slackMinutes: seg.slackMinutes, meso: seg.meso,
    start: [...new Map(first.map((s) => [s.item.name, s.item])).values()],
    rail: steps.filter((s) => s.minute > seg.startMinute).map((s) => ({ minute: s.minute, pct: seg.minutes ? ((s.minute - seg.startMinute) / seg.minutes) * 100 : 0, item: s.item })),
    blocks: seg.blocks.map((b) => ({
      level: b.level, label: `${Math.round(b.minutes)}/${b.capacityMinutes}`,
      minutes: b.minutes, transitionMinutes: b.transitionMinutes, slackMinutes: b.slackMinutes,
      underfilled: b.underfilled, runs: groupUnits(b.runs),
    })),
    free: groupUnits(seg.freeRuns),
  };
}

// The stored plan back into segments (same renderer as a fresh recommendation): consecutive picks of one character make a segment.
export function segmentsFromPicks(picks: readonly DayPlanPick[], mesoOf: (todoId: string) => number): Segment[] {
  const { BLOCK_MINUTES, MIN_BLOCK_FILL, SWITCH_MINUTES } = DAY_PLAN;
  const sorted = [...picks].sort((a, b) => a.position - b.position);
  const segments: Segment[] = [];
  for (const p of sorted) {
    const character = p.character_id ?? "";
    let seg = segments[segments.length - 1];
    if (!seg || seg.characterId !== character) {
      seg = { characterId: character, startMinute: 0, minutes: 0, transitionMinutes: 0, slackMinutes: 0, meso: 0, blocks: [], freeRuns: [] };
      segments.push(seg);
    }
    const unitMinutes = p.planned_units ? p.planned_minutes / p.planned_units : 0;
    const level = p.block_level ?? 1;
    const kind = classifyWeekTodo(p) === "boss" ? "boss" : "mission";
    const units: UnitRun[] = Array.from({ length: p.planned_units }, () => ({
      todoId: p.todo_id, characterId: character, title: p.title, unitMinutes, units: 1, mesoPerUnit: mesoOf(p.todo_id), level, kind,
    }));
    seg.minutes += p.planned_minutes;
    seg.meso += units.reduce((s, u) => s + u.mesoPerUnit, 0);
    if (p.block_no === null) { seg.freeRuns.push(...units); continue; }
    const last = seg.blocks[seg.blocks.length - 1] as (Segment["blocks"][number] & { no?: number }) | undefined;
    if (last && last.no === p.block_no) { last.runs.push(...units); }
    else seg.blocks.push({ level: (p.block_level ?? 2) as 2 | 3, runs: units, minutes: 0, transitionMinutes: 0, slackMinutes: 0, capacityMinutes: BLOCK_MINUTES, blockCount: 1, fill: 0, underfilled: false, no: p.block_no } as Segment["blocks"][number]);
  }
  let startMinute = 0;
  for (const seg of segments) {
    seg.startMinute = startMinute;
    seg.transitionMinutes = transitionMinutesFor(seg.freeRuns);
    for (const b of seg.blocks) {
      b.minutes = b.runs.reduce((s, r) => s + r.unitMinutes, 0);
      const longest = Math.max(0, ...b.runs.map((r) => r.unitMinutes));
      b.capacityMinutes = Math.max(1, Math.ceil(longest / BLOCK_MINUTES)) * BLOCK_MINUTES;
      b.blockCount = b.capacityMinutes / BLOCK_MINUTES;
      b.fill = b.minutes / b.capacityMinutes;
      b.underfilled = b.fill < MIN_BLOCK_FILL;
      b.transitionMinutes = transitionMinutesFor(b.runs);
      b.slackMinutes = b.transitionMinutes;
      seg.transitionMinutes += b.transitionMinutes;
    }
    seg.slackMinutes = seg.transitionMinutes;
    startMinute += seg.minutes + seg.transitionMinutes + SWITCH_MINUTES;
  }
  return segments;
}

// ---- the panel on the home ------------------------------------------------------------------------

// A tap on a cell: picks it for the plan only while the panel is open and no plan is stored; otherwise it marks done.
export const tapMeaning = (panelOpen: boolean, hasPlan: boolean): "pick" | "done" => (panelOpen && !hasPlan ? "pick" : "done");

// Units finished today (a plain check counts as one); the draft-applied week data is the source.
export const unitsDoneToday = (t: Pick<WeekTodo, "target_count" | "today_done" | "today_units">): number =>
  t.target_count === 1 ? (t.today_done ? 1 : 0) : t.today_units;

// A pick is done when today's finished units, minus what was done before the plan, reach the planned units.
export function pickDone(p: Pick<DayPlanPick, "todo_id" | "planned_units" | "units_before" | "units_today">, todo: WeekTodo | undefined): boolean {
  const today = todo ? unitsDoneToday(todo) : p.units_today;
  return today - p.units_before >= p.planned_units;
}

export const picksDoneCount = (picks: readonly DayPlanPick[], todos: ReadonlyMap<string, WeekTodo>): number =>
  picks.filter((p) => pickDone(p, todos.get(p.todo_id))).length;

// The collapsed line of the panel: `오늘 90분 · 5/7`, empty without a plan.
export const chipText = (stored: { plan: { budget_minutes: number }; picks: readonly DayPlanPick[] } | null, todos: ReadonlyMap<string, WeekTodo>): string =>
  stored ? `오늘 ${stored.plan.budget_minutes}분 · ${picksDoneCount(stored.picks, todos)}/${stored.picks.length}` : "";

// The stored plan as pick state: planned units and the badge number (the stored position) per todo.
export function storedPickState(picks: readonly DayPlanPick[]): { picks: Picks; order: Map<string, number> } {
  return {
    picks: Object.fromEntries(picks.map((p) => [p.todo_id, p.planned_units])),
    order: new Map(picks.map((p) => [p.todo_id, p.position] as const)),
  };
}

// Only picked cells carry a number badge.
export const badgeFor = (todoId: string, state: { picks: Picks; order: ReadonlyMap<string, number> }): number | undefined =>
  state.picks[todoId] > 0 ? state.order.get(todoId) : undefined;
