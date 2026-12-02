import { DOPING_LEVELS, type DopingLevel } from "./doping";
import type { DopingItem } from "./doping-items";
import { DAY_PLAN } from "./limits";

type Level = 1 | 2 | 3;
type BlockLevel = Exclude<Level, 1>;

export type Run = {
  todoId: string;
  characterId: string;
  title?: string;
  unitMinutes: number;
  units: number; // Remaining units only. Pass zero for an already completed todo.
  mesoPerUnit: number;
  level: Level | DopingLevel | "base";
  kind?: "boss" | "mission"; // Counters must be marked as missions to stay out of blocks.
  batchUnits?: number; // A saved todo has one position and block, so counted bosses share one stretch.
};

type UnitRun = Omit<Run, "level" | "units"> & { level: Level; units: 1 };

type Block = {
  level: BlockLevel;
  runs: UnitRun[];
  minutes: number;
  transitionMinutes: number;
  slackMinutes: number;
  capacityMinutes: number;
  blockCount: number;
  fill: number;
  underfilled: boolean;
};

export type Segment = {
  characterId: string;
  startMinute: number;
  minutes: number;
  transitionMinutes: number;
  slackMinutes: number;
  meso: number;
  blocks: Block[];
  freeRuns: UnitRun[];
  parts?: SegmentPart[];
};

export type SegmentPart = { runs: UnitRun[]; block?: Block };

export function segmentParts(segment: Segment): SegmentPart[] {
  return segment.parts ?? [
    ...segment.blocks.map((block) => ({ runs: block.runs, block })),
    ...(segment.freeRuns.length ? [{ runs: segment.freeRuns }] : []),
  ];
}

export type Plan = {
  minutes: number;
  transitionMinutes: number;
  meso: number;
  segments: Segment[];
  mustDos?: MustDos;
  warnings: (
    | { kind: "shortest-run"; title: string; minutes: number }
    | { kind: "underfilled-block"; characterId: string; fill: number }
  )[];
};

export type MustDoPosition = "first" | "any" | "last";
export type MustDos = Readonly<Record<string, MustDoPosition>>;
export type MustDoPlanResult =
  | { ok: true; plan: Plan }
  | { ok: false; requiredMinutes: number }
  | { ok: false; unavailableTodoIds: string[] }
  | { ok: false; pinConflict: { characterIds: string[] }; unavailableTodoIds: string[] };

export type DrinkStep = { minute: number; item: DopingItem };

type CharacterRuns = { characterId: string; runs: UnitRun[] };
type Packing = { blocks: UnitRun[][]; freeRuns: UnitRun[] };
type Choice = Packing & { minutes: number; meso: number; blockScore: number; indices: number[] };
type Selection = { minutes: number; meso: number; blockScore: number; choices: Choice[] };

const {
  BLOCK_MINUTES, MIN_BLOCK_FILL, UNKNOWN_ITEM_MINUTES, SWITCH_MINUTES,
  MAX_RECOMMEND_RUNS, MAX_BUDGET_MINUTES, MAX_BLOCK_PERMUTATION_RUNS,
} = DAY_PLAN;
const FULL_BLOCK_WEIGHT = MAX_BUDGET_MINUTES + 1;

const byTodo = (a: Run, b: Run) => a.todoId < b.todoId ? -1 : a.todoId > b.todoId ? 1 : 0;
const sumMinutes = (runs: readonly UnitRun[]) => runs.reduce((sum, run) => sum + run.unitMinutes, 0);
const sumMeso = (runs: readonly UnitRun[]) => runs.reduce((sum, run) => sum + run.mesoPerUnit, 0);
const isHigh = (run: UnitRun) => run.level > 1;
const topLevel = (runs: readonly UnitRun[]) => runs.reduce<Level>((top, run) => run.level > top ? run.level : top, 1);
const blockCapacity = (longest: number) => Math.max(1, Math.ceil(longest / BLOCK_MINUTES)) * BLOCK_MINUTES;
const largestHigh = (runs: readonly UnitRun[]) => runs.reduce((longest, run) => isHigh(run) ? Math.max(longest, run.unitMinutes) : longest, 0);
const density = (meso: number, minutes: number) => minutes ? meso / minutes : Infinity;
const byDensity = (a: UnitRun, b: UnitRun) =>
  density(b.mesoPerUnit, b.unitMinutes) - density(a.mesoPerUnit, a.unitMinutes) || byTodo(a, b);

// Each block and the free-run list are separate sequences. Missions interrupt a boss sequence.
export function transitionMinutesFor(runs: readonly Pick<Run, "kind">[]): number {
  let gaps = 0;
  for (let i = 1; i < runs.length; i++) {
    if (runs[i - 1].kind !== "mission" && runs[i].kind !== "mission") gaps++;
  }
  return gaps * DAY_PLAN.TRANSITION_MINUTES;
}

// Saved legacy segments may have a separate doping sequence for the same character.
export function sequencePlan(segments: Segment[]): { minutes: number; transitionMinutes: number } {
  let minutes = 0;
  let transitionMinutes = 0;
  for (const [i, segment] of segments.entries()) {
    if (i && segments[i - 1].characterId !== segment.characterId) minutes += SWITCH_MINUTES;
    segment.startMinute = minutes + transitionMinutes;
    minutes += segment.minutes;
    transitionMinutes += segment.transitionMinutes;
  }
  return { minutes, transitionMinutes };
}

function groupRuns(runs: readonly Run[]): CharacterRuns[] {
  const byCharacter = new Map<string, UnitRun[]>();
  for (const run of runs) {
    if (run.units <= 0) continue;
    const level = run.kind === "mission" || run.level === "base"
      ? 1
      : typeof run.level === "number" ? run.level : DOPING_LEVELS.indexOf(run.level) + 1 as Level;
    const units = byCharacter.get(run.characterId) ?? [];
    for (let unit = 0; unit < run.units; unit++) units.push({ ...run, level, units: 1 });
    byCharacter.set(run.characterId, units);
  }
  return Array.from(byCharacter, ([characterId, units]) => ({ characterId, runs: units.sort(byTodo) }));
}

function selectedIndices(mask: number): number[] {
  const indices: number[] = [];
  while (mask) {
    const bit = mask & -mask;
    indices.push(31 - Math.clz32(bit));
    mask ^= bit;
  }
  return indices;
}

// For a stable tie, prefer the plan containing the first run on which the two picks differ.
function earlierMask(mask: number, other: number): boolean {
  const different = mask ^ other;
  return (mask & (different & -different)) !== 0;
}

function exactChoices(runs: readonly UnitRun[], budget: number): Choice[] {
  const size = 1 << runs.length;
  const minutes = new Float64Array(size);
  const meso = new Float64Array(size);
  const level = new Uint8Array(size);
  const longest = new Float64Array(size);
  const longCount = new Uint8Array(size);
  const highCount = new Uint8Array(size);
  const blockScores = new Int32Array(size);
  const partitionScores = new Float64Array(size).fill(Infinity);
  const firstBlock = new Int32Array(size);
  const bestMaskAt = new Int32Array(budget + 1).fill(-1);
  partitionScores[0] = 0;
  bestMaskAt[0] = 0;

  for (let mask = 1; mask < size; mask++) {
    const firstBit = mask & -mask;
    const rest = mask ^ firstBit;
    const run = runs[31 - Math.clz32(firstBit)];
    minutes[mask] = minutes[rest] + run.unitMinutes;
    if (minutes[mask] > budget) continue;
    meso[mask] = meso[rest] + run.mesoPerUnit;
    level[mask] = Math.max(level[rest], run.level);
    longest[mask] = isHigh(run) ? Math.max(longest[rest], run.unitMinutes) : longest[rest];
    longCount[mask] = longCount[rest] + Number(isHigh(run) && run.unitMinutes > BLOCK_MINUTES);
    highCount[mask] = highCount[rest] + Number(isHigh(run));
    const capacity = blockCapacity(longest[mask]);
    if (
      level[mask] > 1 && (longCount[mask] === 0 || highCount[mask] === 1)
      && minutes[mask] >= capacity * MIN_BLOCK_FILL && minutes[mask] <= capacity
    ) {
      const blocks = capacity / BLOCK_MINUTES;
      blockScores[mask] = blocks * (level[mask] === 3 ? FULL_BLOCK_WEIGHT + 1 : 1);
    }

    if (level[mask] === 1) {
      partitionScores[mask] = 0;
    } else if (blockScores[mask]) {
      // One block (or one indivisible long-run chain) already achieves the minimum score.
      partitionScores[mask] = blockScores[mask];
      firstBlock[mask] = mask;
    } else {
      if (!isHigh(run)) partitionScores[mask] = partitionScores[rest];
      for (let restInBlock = rest; ; restInBlock = (restInBlock - 1) & rest) {
        const block = restInBlock | firstBit;
        if (blockScores[block]) {
          const score = blockScores[block] + partitionScores[mask ^ block];
          if (score < partitionScores[mask] ||
              (score === partitionScores[mask] && Number.isFinite(score) && earlierMask(block, firstBlock[mask]))) {
            partitionScores[mask] = score;
            firstBlock[mask] = block;
          }
        }
        if (restInBlock === 0) break;
      }
    }

    if (!Number.isFinite(partitionScores[mask])) continue;
    const other = bestMaskAt[minutes[mask]];
    if (other < 0 || meso[mask] > meso[other] ||
        (meso[mask] === meso[other] && (partitionScores[mask] < partitionScores[other] ||
          (partitionScores[mask] === partitionScores[other] && earlierMask(mask, other))))) {
      bestMaskAt[minutes[mask]] = mask;
    }
  }

  const choices: Choice[] = [];
  for (const mask of bestMaskAt) {
    if (mask <= 0) continue;
    const blocks: UnitRun[][] = [];
    const freeRuns: UnitRun[] = [];
    for (let remaining = mask; remaining;) {
      const block = firstBlock[remaining];
      if (block) {
        blocks.push(selectedIndices(block).map((index) => runs[index]));
        remaining ^= block;
      } else {
        const bit = remaining & -remaining;
        freeRuns.push(runs[31 - Math.clz32(bit)]);
        remaining ^= bit;
      }
    }
    choices.push({ blocks, freeRuns, minutes: minutes[mask], meso: meso[mask], blockScore: partitionScores[mask], indices: selectedIndices(mask) });
  }
  return choices;
}

function canJoin(block: readonly UnitRun[], run: UnitRun): boolean {
  const longest = largestHigh(block);
  if (isHigh(run) && (longest > BLOCK_MINUTES || run.unitMinutes > BLOCK_MINUTES)) return false;
  return sumMinutes(block) + run.unitMinutes <= blockCapacity(longest);
}

function greedyChoices(runs: readonly UnitRun[], budget: number): Choice[] {
  const remaining = new Set(runs.slice().sort(byDensity));
  const groups: UnitRun[][] = [];
  for (const run of remaining) {
    if (!isHigh(run)) continue;
    const block = [run];
    const minimum = blockCapacity(run.unitMinutes) * MIN_BLOCK_FILL;
    for (const candidate of remaining) {
      if (sumMinutes(block) >= minimum) break;
      if (candidate !== run && canJoin(block, candidate) && sumMinutes(block) + candidate.unitMinutes <= budget) {
        block.push(candidate);
      }
    }
    if (sumMinutes(block) < minimum || sumMinutes(block) > budget) continue;
    groups.push(block);
    for (const picked of block) remaining.delete(picked);
  }
  for (const run of remaining) if (!isHigh(run)) groups.push([run]);
  const byRun = new Map(runs.map((run, index) => [run, index]));
  const options = groups.map((group) => {
    const level = topLevel(group);
    const minutes = sumMinutes(group);
    const meso = sumMeso(group);
    const count = level === 1 ? 0 : blockCapacity(largestHigh(group)) / BLOCK_MINUTES;
    return { group, level, minutes, meso, blockScore: count * (level === 3 ? FULL_BLOCK_WEIGHT + 1 : 1) };
  }).sort((a, b) => density(b.meso, b.minutes) - density(a.meso, a.minutes) ||
    a.minutes - b.minutes || a.blockScore - b.blockScore);

  const choices = new Map<number, Choice>();
  for (let limit = 0; limit <= budget; limit++) {
    const choice: Choice = { minutes: 0, meso: 0, blockScore: 0, blocks: [], freeRuns: [], indices: [] };
    for (const option of options) {
      if (choice.minutes + option.minutes > limit) continue;
      choice.minutes += option.minutes;
      choice.meso += option.meso;
      choice.blockScore += option.blockScore;
      if (option.level === 1) choice.freeRuns.push(...option.group);
      else choice.blocks.push(option.group);
      choice.indices.push(...option.group.map((run) => byRun.get(run)!));
    }
    if (!choice.indices.length) continue;
    choice.indices.sort((a, b) => a - b);
    const other = choices.get(choice.minutes);
    if (!other || choice.meso > other.meso ||
        (choice.meso === other.meso && (choice.blockScore < other.blockScore ||
          (choice.blockScore === other.blockScore && earlierChoice(choice, other))))) {
      choices.set(choice.minutes, choice);
    }
  }
  return [...choices.values()];
}

const EMPTY_CHOICE: Choice = { minutes: 0, meso: 0, blockScore: 0, blocks: [], freeRuns: [], indices: [] };
const EMPTY_SELECTION: Selection = { minutes: 0, meso: 0, blockScore: 0, choices: [] };

function earlierChoice(a: Choice, b: Choice): boolean | undefined {
  for (let i = 0; i < Math.max(a.indices.length, b.indices.length); i++) {
    const left = a.indices[i] ?? Infinity;
    const right = b.indices[i] ?? Infinity;
    if (left !== right) return left < right;
  }
}

function select(characters: CharacterRuns[], budget: number, entered: ReadonlySet<string>): Choice[] {
  let byMinute: (Selection | undefined)[] = new Array(budget + 1);
  for (const [index, { characterId, runs }] of characters.entries()) {
    const choices = [
      EMPTY_CHOICE,
      ...(runs.length <= MAX_RECOMMEND_RUNS ? exactChoices(runs, budget) : greedyChoices(runs, budget)),
    ];
    const next: (Selection | undefined)[] = new Array(budget + 1);
    // Keep the empty plan outside the frontier so a zero-minute pick still incurs a later switch.
    for (const previous of [EMPTY_SELECTION, ...byMinute]) {
      if (!previous) continue;
      for (const choice of choices) {
        if (previous === EMPTY_SELECTION && choice === EMPTY_CHOICE) continue;
        const switchNeeded = choice !== EMPTY_CHOICE && !entered.has(characterId) &&
          (entered.size > 0 || previous !== EMPTY_SELECTION);
        const minutes = previous.minutes + choice.minutes + (switchNeeded ? SWITCH_MINUTES : 0);
        if (minutes > budget) continue;
        const meso = previous.meso + choice.meso;
        const blockScore = previous.blockScore + choice.blockScore;
        const other = next[minutes];
        if (other && meso < other.meso) continue;
        if (other && meso === other.meso) {
          if (blockScore > other.blockScore) continue;
          if (blockScore === other.blockScore) {
            let earlier: boolean | undefined;
            for (let i = 0; i <= index && earlier === undefined; i++) {
              const pick = i === index ? choice : previous.choices[i] ?? EMPTY_CHOICE;
              earlier = earlierChoice(pick, other.choices[i]);
            }
            if (!earlier) continue;
          }
        }
        const prefix = previous === EMPTY_SELECTION ? new Array<Choice>(index).fill(EMPTY_CHOICE) : previous.choices;
        next[minutes] = { minutes, meso, blockScore, choices: [...prefix, choice] };
      }
    }
    byMinute = next;
  }
  let best = EMPTY_SELECTION;
  for (const option of byMinute) if (option && option.meso > best.meso) best = option;
  return best.choices;
}

function packOwn(runs: readonly UnitRun[]): Packing {
  const blocks: UnitRun[][] = [];
  const freeRuns: UnitRun[] = [];
  const highs = runs.filter(isHigh).sort((a, b) => b.level - a.level || b.unitMinutes - a.unitMinutes);
  for (const run of highs) {
    const block = blocks.find((candidate) => canJoin(candidate, run));
    if (block) block.push(run);
    else blocks.push([run]);
  }
  for (const run of runs) {
    if (isHigh(run)) continue;
    const block = run.kind === "mission" ? undefined : blocks.find((candidate) => canJoin(candidate, run));
    if (block) block.push(run);
    else freeRuns.push(run);
  }
  return { blocks, freeRuns };
}

type ActiveItem = { item: DopingItem; level: Level; duration: number };

function activeItems(items: readonly DopingItem[]): ActiveItem[] {
  return items.flatMap((item) => {
    if (item.level === null || item.level === "안함") return [];
    const level = (DOPING_LEVELS.indexOf(item.level) + 1) as Level;
    const minutes = item.durationMinutes ?? UNKNOWN_ITEM_MINUTES;
    if (!Number.isFinite(minutes) || minutes <= 0) return [];
    return [{ item, level, duration: level === 1 ? minutes : Math.min(minutes, BLOCK_MINUTES) }];
  });
}

function walkRuns(
  runs: readonly UnitRun[], items: readonly ActiveItem[], expires: number[], start: number,
  record?: (minute: number, item: DopingItem) => void,
): number {
  let count = 0;
  for (const run of runs) {
    const end = start + run.unitMinutes;
    if (isHigh(run)) {
      for (const [index, { item, level, duration }] of items.entries()) {
        if (level > run.level) continue;
        let coverage = Math.max(start, expires[index]);
        while (coverage < end) {
          record?.(coverage, item);
          coverage += duration;
          count++;
        }
        expires[index] = coverage;
      }
    }
    start = end;
  }
  return count;
}

export function simulate(segment: Segment, items: readonly DopingItem[]): DrinkStep[] {
  const required = activeItems(items);
  const steps: DrinkStep[] = [];
  const runs = segmentParts(segment).flatMap((part) => part.runs);
  walkRuns(runs, required, required.map(() => -Infinity), segment.startMinute, (minute, item) => steps.push({ minute, item }));
  return steps.sort((a, b) => a.minute - b.minute);
}

function orderBlock(runs: readonly UnitRun[], items: ActiveItem[], expires: number[], start: number): UnitRun[] {
  const sorted = runs.slice().sort((a, b) => b.level - a.level || byTodo(a, b));
  if (sorted.length > MAX_BLOCK_PERMUTATION_RUNS) return sorted;
  // A long boss owns its chain. Any low runs in its last block follow it.
  const long = sorted.find((run) => isHigh(run) && run.unitMinutes > BLOCK_MINUTES);
  const firstRuns = long ? [long] : sorted;
  const tieRank = (run: UnitRun) => run.level === 1 ? 0 : 4 - run.level;
  const preferred = sorted.slice().sort((a, b) => tieRank(a) - tieRank(b));
  if (!items.length) return [firstRuns[0], ...preferred.filter((run) => run !== firstRuns[0])];
  const order: UnitRun[] = [];
  const used = new Set<UnitRun>();
  const scratch = expires.slice();
  let best = sorted;
  let fewest = Infinity;

  function breaksTie(): boolean {
    const startsAtTop = (run: UnitRun) => run.level === sorted[0].level;
    if (startsAtTop(order[0]) !== startsAtTop(best[0])) return startsAtTop(order[0]);
    for (let i = 1; i < order.length; i++) {
      if (order[i].level !== best[i].level) return tieRank(order[i]) < tieRank(best[i]);
    }
    for (let i = 0; i < order.length; i++) {
      const byId = byTodo(order[i], best[i]);
      if (byId) return byId < 0;
    }
    return false;
  }

  function visit() {
    if (order.length === sorted.length) {
      for (let i = 0; i < expires.length; i++) scratch[i] = expires[i];
      const count = walkRuns(order, items, scratch, start);
      if (count < fewest || (count === fewest && breaksTie())) {
        fewest = count;
        best = order.slice();
      }
      return;
    }
    for (const run of order.length === 0 ? firstRuns : preferred) {
      if (used.has(run)) continue;
      // Try all first runs, with the top level first for a tie.
      used.add(run);
      order.push(run);
      visit();
      order.pop();
      used.delete(run);
    }
  }

  // Equal drink counts prefer a top-level first run, then low runs, then descending level.
  // Within each preference, the stable todo order is already reflected in the candidates.
  visit();
  return best;
}

function packingParts({ blocks, freeRuns }: Packing): UnitRun[][] {
  return [
    ...blocks.slice().sort((a, b) => topLevel(b) - topLevel(a)),
    ...(freeRuns.length ? [freeRuns.slice().sort(byTodo)] : []),
  ];
}

function finish(
  characters: CharacterRuns[], packings: Packing[][], items: readonly DopingItem[],
  ranges?: ReadonlyMap<string, PinRange>,
): Plan {
  const required = activeItems(items);
  const ordered = characters.flatMap(({ characterId }, index) => {
    const parts = packings[index].flatMap(packingParts);
    const runs = parts.flat();
    if (!runs.length) return [];
    return [{
      characterId, parts, minutes: sumMinutes(runs), meso: sumMeso(runs), level: topLevel(runs),
    }];
  }).sort((a, b) => comparePinRanges(ranges?.get(a.characterId), ranges?.get(b.characterId)) ||
    b.level - a.level || b.meso - a.meso);

  let minutes = 0;
  let transitionMinutes = 0;
  const warnings: Plan["warnings"] = [];
  const segments = ordered.map(({ characterId, parts, minutes: runMinutes, meso }, index): Segment => {
    if (index) minutes += SWITCH_MINUTES;
    const startMinute = minutes + transitionMinutes;
    minutes += runMinutes;
    let start = startMinute;
    const expires = required.map(() => -Infinity);
    const orderedParts: SegmentPart[] = [];
    const blocks: Block[] = [];
    const freeRuns: UnitRun[] = [];
    for (const part of parts) {
      if (!part.some(isHigh)) {
        const previous = orderedParts.at(-1);
        if (previous && !previous.block) previous.runs.push(...part);
        else orderedParts.push({ runs: [...part] });
        freeRuns.push(...part);
        start += sumMinutes(part);
        continue;
      }
      const runs = orderBlock(part, required, expires, start);
      const duration = sumMinutes(runs);
      const capacityMinutes = blockCapacity(largestHigh(runs));
      const fill = duration / capacityMinutes;
      const underfilled = fill < MIN_BLOCK_FILL;
      if (underfilled) warnings.push({ kind: "underfilled-block", characterId, fill });
      walkRuns(runs, required, expires, start);
      start += duration;
      const blockTransitions = transitionMinutesFor(runs);
      const block: Block = {
        runs, level: topLevel(runs) as BlockLevel, minutes: duration,
        transitionMinutes: blockTransitions, slackMinutes: blockTransitions,
        capacityMinutes, blockCount: capacityMinutes / BLOCK_MINUTES, fill, underfilled,
      };
      blocks.push(block);
      orderedParts.push({ runs, block });
    }
    const segmentTransitions = orderedParts.reduce((sum, part) =>
      sum + (part.block?.transitionMinutes ?? transitionMinutesFor(part.runs)), 0);
    transitionMinutes += segmentTransitions;
    return {
      characterId, startMinute, minutes: runMinutes, transitionMinutes: segmentTransitions, slackMinutes: segmentTransitions,
      meso, blocks, freeRuns, ...(ranges && { parts: orderedParts }),
    };
  });

  if (!segments.length) {
    const shortest = characters.flatMap(({ runs }) => runs).reduce<UnitRun | undefined>(
      (best, run) => !best || run.unitMinutes < best.unitMinutes ? run : best, undefined,
    );
    if (shortest) warnings.push({ kind: "shortest-run", title: shortest.title ?? shortest.todoId, minutes: shortest.unitMinutes });
  }
  return { segments, minutes, transitionMinutes, meso: segments.reduce((sum, segment) => sum + segment.meso, 0), warnings };
}

export function arrange(runs: readonly Run[], items: readonly DopingItem[]): Plan {
  const characters = groupRuns(runs.map(batchBoss));
  return finish(characters, characters.map(({ runs }) => [packOwn(runs)]), items);
}

function addFillers(characters: CharacterRuns[], packings: Packing[], budget: number, entered: ReadonlySet<string>) {
  let used = 0;
  const started = new Set(entered);
  for (const [index, { blocks, freeRuns }] of packings.entries()) {
    if (!blocks.length && !freeRuns.length) continue;
    const { characterId } = characters[index];
    used += sumMinutes(blocks.flat()) + sumMinutes(freeRuns) +
      (started.size && !started.has(characterId) ? SWITCH_MINUTES : 0);
    started.add(characterId);
  }

  function spend(characterId: string, minutes: number): boolean {
    const cost = minutes + (started.size && !started.has(characterId) ? SWITCH_MINUTES : 0);
    if (cost > budget - used) return false;
    used += cost;
    started.add(characterId);
    return true;
  }

  const missions: { run: UnitRun; characterId: string; packing: Packing; remaining: number }[] = [];
  for (const [index, { characterId, runs }] of characters.entries()) {
    const packing = packings[index];
    const remaining = new Map<string, number>();
    for (const run of runs) if (run.kind === "mission") remaining.set(run.todoId, (remaining.get(run.todoId) ?? 0) + 1);
    const unpacked: UnitRun[] = [];
    for (const run of runs) {
      if (run.kind === "mission") {
        missions.push({ run, characterId, packing, remaining: remaining.get(run.todoId)! });
      } else if (run.mesoPerUnit === 0) {
        const block = packing.blocks.find((block) => run.level <= topLevel(block) && canJoin(block, run));
        if (!block) unpacked.push(run);
        else if (spend(characterId, run.unitMinutes)) block.push(run);
      }
    }
    const filler = packOwn(unpacked);
    for (const block of filler.blocks) {
      const minutes = sumMinutes(block);
      if (minutes >= blockCapacity(largestHigh(block)) * MIN_BLOCK_FILL && spend(characterId, minutes)) {
        packing.blocks.push(block);
      } else {
        filler.freeRuns.push(...block.filter((run) => !isHigh(run)));
      }
    }
    for (const run of filler.freeRuns.sort(byTodo)) if (spend(characterId, run.unitMinutes)) packing.freeRuns.push(run);
  }
  missions.sort((a, b) => a.remaining - b.remaining);
  for (const { run, characterId, packing } of missions) if (spend(characterId, run.unitMinutes)) packing.freeRuns.push(run);
}

const fitBudget = (minutes: number) => Math.min(MAX_BUDGET_MINUTES, Math.max(0, Math.floor(minutes)));

function recommendPackings(characters: CharacterRuns[], budget: number, entered: ReadonlySet<string>): Packing[] {
  const paid = characters.map(({ characterId, runs }) => ({
    characterId, runs: runs.filter((run) => run.kind !== "mission" && run.mesoPerUnit > 0 && run.unitMinutes <= budget),
  }));
  const choices = select(paid, budget, entered);
  // Copy the containers before assigning leftover runs. Individual units are immutable.
  const packings = characters.map((_, index): Packing => ({
    blocks: choices[index]?.blocks.map((block) => [...block]) ?? [],
    freeRuns: [...(choices[index]?.freeRuns ?? [])],
  }));
  addFillers(characters, packings, budget, entered);
  return packings.map((packing) => {
    const selected = [...packing.blocks.flat(), ...packing.freeRuns];
    const bosses = new Map<string, UnitRun>();
    const unique = selected.filter((run) => {
      if (run.kind !== "boss") return true;
      const first = bosses.get(run.todoId);
      if (first) {
        first.batchUnits = (first.batchUnits ?? 1) + 1;
        first.unitMinutes += run.unitMinutes;
        first.mesoPerUnit += run.mesoPerUnit;
        return false;
      }
      bosses.set(run.todoId, { ...run });
      return true;
    });
    if (unique.length === selected.length) return packing;
    return packOwn(unique.map((run) => bosses.get(run.todoId) ?? run).sort(byTodo));
  });
}

export function recommend(runs: readonly Run[], items: readonly DopingItem[], minutes: number): Plan {
  const characters = groupRuns(runs);
  return finish(characters, recommendPackings(characters, fitBudget(minutes), new Set()).map((packing) => [packing]), items);
}

export const mustDoCandidates = (runs: readonly Run[], characterId: string): Run[] =>
  runs.filter((run) => run.characterId === characterId && run.kind === "boss" && run.units > 0 && run.unitMinutes > 0);

function batchBoss(run: Run): Run {
  if (run.kind !== "boss" || run.units <= 1) return run;
  return { ...run, units: 1, batchUnits: run.units, unitMinutes: run.unitMinutes * run.units, mesoPerUnit: run.mesoPerUnit * run.units };
}

const FIRST = 0;
const MIDDLE = 1;
const LAST = 2;
export const mustDoRank = (position: MustDoPosition | null | undefined): number =>
  position === "first" ? FIRST : position === "last" ? LAST : MIDDLE;

type PinRange = { first: number; last: number };
const MIDDLE_RANGE = { first: MIDDLE, last: MIDDLE };

function comparePinRanges(a = MIDDLE_RANGE, b = MIDDLE_RANGE): number {
  return a.first - b.first || a.last - b.last;
}

function rangesFor(runs: readonly Run[], mustDos: MustDos): Map<string, PinRange> {
  const ranges = new Map<string, PinRange>();
  for (const run of runs) {
    const rank = mustDoRank(mustDos[run.todoId]);
    const range = ranges.get(run.characterId);
    if (range) {
      range.first = Math.min(range.first, rank);
      range.last = Math.max(range.last, rank);
    } else ranges.set(run.characterId, { first: rank, last: rank });
  }
  return ranges;
}

function pinRangesConflict(a: PinRange, b: PinRange): boolean {
  return a.first < b.last && b.first < a.last;
}

function conflictingCharacters(ranges: ReadonlyMap<string, PinRange>): string[] {
  return [...ranges].filter(([id, range]) =>
    [...ranges].some(([otherId, other]) => id !== otherId && pinRangesConflict(range, other))).map(([id]) => id);
}

function packingRuns(packing: Packing): UnitRun[] {
  return [...packing.blocks.flat(), ...packing.freeRuns];
}

function recommendOptional(
  runs: readonly Run[], ranges: ReadonlyMap<string, PinRange>, budget: number,
): Map<string, Packing> {
  // From each end, at most one character can carry both end-pinned and middle runs.
  const first: string[] = [];
  const last: string[] = [];
  const characters = groupRuns(runs).filter(({ characterId }) => {
    const range = ranges.get(characterId) ?? MIDDLE_RANGE;
    const extended = { first: Math.min(range.first, MIDDLE), last: Math.max(range.last, MIDDLE) };
    if ([...ranges].some(([id, other]) => id !== characterId && pinRangesConflict(extended, other))) return false;
    if (range.last === FIRST) first.push(characterId);
    if (range.first === LAST) last.push(characterId);
    return true;
  });
  const entered = new Set(ranges.keys());
  let best = new Map<string, Packing>();
  let bestMeso = -Infinity;
  let bestUnits = -1;
  for (const firstId of first.length ? first : [undefined]) {
    for (const lastId of last.length ? last : [undefined]) {
      const candidates = characters.filter(({ characterId }) =>
        (ranges.get(characterId)?.last !== FIRST || characterId === firstId) &&
        (ranges.get(characterId)?.first !== LAST || characterId === lastId));
      const packings = recommendPackings(candidates, budget, entered);
      const picked = packings.flatMap(packingRuns);
      const meso = sumMeso(picked);
      const units = picked.reduce((sum, run) => sum + (run.batchUnits ?? 1), 0);
      if (meso > bestMeso || (meso === bestMeso && units > bestUnits)) {
        best = new Map(candidates.map(({ characterId }, i) => [characterId, packings[i]]));
        bestMeso = meso;
        bestUnits = units;
      }
    }
  }
  return best;
}

export function recommendWithMustDos(
  runs: readonly Run[], items: readonly DopingItem[], minutes: number, mustDos: MustDos,
  monthly: ReadonlySet<string> = new Set(),
): MustDoPlanResult {
  const optional = runs.filter((run) => !Object.hasOwn(mustDos, run.todoId) && !monthly.has(run.todoId));
  return planWithMustDos(runs, optional, items, minutes, mustDos, "recommended");
}

export function arrangeWithMustDos(
  runs: readonly Run[], selected: readonly Run[], items: readonly DopingItem[], minutes: number, mustDos: MustDos,
): MustDoPlanResult {
  const optional = selected.filter((run) => !Object.hasOwn(mustDos, run.todoId));
  return planWithMustDos(runs, optional, items, minutes, mustDos, "own");
}

function planWithMustDos(
  runs: readonly Run[], optional: readonly Run[], items: readonly DopingItem[],
  minutes: number, mustDos: MustDos, source: "recommended" | "own",
): MustDoPlanResult {
  const ids = Object.keys(mustDos);
  if (!ids.length) return { ok: true, plan: source === "recommended" ? recommend(optional, items, minutes) : arrange(optional, items) };
  const byId = new Map(runs.filter((run) => run.kind === "boss" && run.units > 0 && run.unitMinutes > 0).map((run) => [run.todoId, run]));
  const unavailableTodoIds = ids.filter((id) => !byId.has(id));
  if (unavailableTodoIds.length) return { ok: false, unavailableTodoIds };

  const required = ids.map((id) => batchBoss(byId.get(id)!));
  const eligibleOptional = optional.filter((run) => run.units > 0 && run.unitMinutes > 0).map(batchBoss);
  const manual = source === "own";
  const fixed = manual ? [...required, ...eligibleOptional] : required;
  const ranges = rangesFor(fixed, mustDos);
  const characterIds = conflictingCharacters(ranges);
  if (characterIds.length) return { ok: false, pinConflict: { characterIds }, unavailableTodoIds: [] };
  const requiredMinutes = fixed.reduce((sum, run) => sum + run.units * run.unitMinutes, 0) + (ranges.size - 1) * SWITCH_MINUTES;
  const budget = fitBudget(minutes);
  if (requiredMinutes > budget) return { ok: false, requiredMinutes };

  const extra = manual ? new Map<string, Packing>() : recommendOptional(eligibleOptional, ranges, budget - requiredMinutes);
  const selected = [...extra.values()].flatMap(packingRuns);
  const characters = groupRuns(fixed);
  for (const [characterId, packing] of extra) {
    if (!ranges.has(characterId) && packingRuns(packing).length) characters.push({ characterId, runs: [] });
  }
  const packings = characters.map(({ characterId, runs }) => {
    const [first, middle, last] = [FIRST, MIDDLE, LAST].map((rank) =>
      packOwn(runs.filter((run) => mustDoRank(mustDos[run.todoId]) === rank)));
    const optional = extra.get(characterId);
    return optional ? [first, middle, optional, last] : [first, middle, last];
  });
  const plan = finish(characters, packings, items, rangesFor([...fixed, ...selected], mustDos));
  return { ok: true, plan: { ...plan, mustDos: { ...mustDos } } };
}
