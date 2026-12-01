import { findCatalogRow, type CatalogRow } from "./catalog";
import { MAX_SOLD_CRYSTALS } from "./limits";
import type { WeekProgress, WeekTodoKind } from "./week-logic";

export type Period = "w" | "m";
export type Cubes = { gold: number; silver: number; bronze: number };

type PeriodTotals = {
  confirmedMeso: number;
  earnedMeso: number;
  confirmedCubes: Cubes;
  earnedCubes: Cubes;
  totalMinutes: number;
  doneMinutes: number;
  items: number;
  doneItems: number;
  progress: number; // finished items plus the finished share of unfinished counters (drives the rings)
};

export type CharacterPeriod = PeriodTotals & {
  characterId: string;
  name: string;
  kind: "char";
  color: string | null;
};

export type PeriodSummary = {
  period: Period;
  characters: CharacterPeriod[];
  totals: PeriodTotals;
  scales: { mesoOk: number; cubes: number; minutes: number };
  overLimit: boolean;
  cutEntryIds: string[];
};

export type WeekSummary = { weekly: PeriodSummary; monthly: PeriodSummary };

export type WeekSummaryItem = WeekProgress & {
  period: Period;
  characterId: string;
  characterName: string;
  characterColor: string | null;
  entry_id: string | null;
  meso: number;
  cubes: Cubes;
};

function emptyCubes(): Cubes {
  return { gold: 0, silver: 0, bronze: 0 };
}

export function bossRewards(
  catalog: CatalogRow[], kind: WeekTodoKind, title: string, partySize: number | null, registeredReward: number,
): { meso: number; cubes: Cubes } {
  if (kind !== "boss") return { meso: 0, cubes: emptyCubes() };
  const row = findCatalogRow(catalog, title.replace(/^\s*노말\s+/, "노멀 ").trim().replace(/\s+/g, " "));
  if (!row) return { meso: registeredReward, cubes: emptyCubes() };
  const { gold, silver, bronze, price } = row;
  return { meso: price / (partySize ?? 1), cubes: { gold, silver, bronze } };
}

function emptyTotals(): PeriodTotals {
  return {
    confirmedMeso: 0, earnedMeso: 0, confirmedCubes: emptyCubes(), earnedCubes: emptyCubes(),
    totalMinutes: 0, doneMinutes: 0, items: 0, doneItems: 0, progress: 0,
  };
}

function addCubes(total: Cubes, cubes: Cubes): void {
  total.gold += cubes.gold;
  total.silver += cubes.silver;
  total.bronze += cubes.bronze;
}

function addItem(total: PeriodTotals, item: WeekSummaryItem, isCut: boolean): void {
  const minutes = item.expected_minutes ?? 0;
  total.totalMinutes += minutes;
  total.doneMinutes += item.is_done
    ? minutes
    : Math.min(item.done_n, item.target_count) * (minutes / item.target_count);
  total.items++;
  if (item.is_done) total.doneItems++;
  total.progress += item.is_done ? 1 : Math.min(item.done_n, item.target_count) / item.target_count;
  if (isCut) return;
  total.confirmedMeso += item.meso;
  addCubes(total.confirmedCubes, item.cubes);
  if (item.is_done) {
    total.earnedMeso += item.meso;
    addCubes(total.earnedCubes, item.cubes);
  }
}

function scale(max: number, step: number): number {
  return Math.max(step, Math.ceil(max / step) * step);
}

export function summaryScales(characters: readonly CharacterPeriod[]): PeriodSummary["scales"] {
  let meso = 0;
  let cubes = 0;
  let minutes = 0;
  for (const row of characters) {
    const { gold, silver, bronze } = row.confirmedCubes;
    meso = Math.max(meso, row.confirmedMeso);
    cubes = Math.max(cubes, gold + silver + bronze);
    minutes = Math.max(minutes, row.totalMinutes);
  }
  return { mesoOk: scale(meso / 100_000_000, 5), cubes: scale(cubes, 50), minutes: scale(minutes, 30) };
}

// Items are supplied in card order across both periods.
export function buildWeekSummary(items: readonly WeekSummaryItem[]): WeekSummary {
  const crystals = new Map<string, number>();
  for (const item of items) {
    if (item.entry_id !== null && item.meso > 0) crystals.set(item.entry_id, item.meso);
  }
  // Equal shares keep the lexically earlier entry IDs.
  const cutEntryIds = [...crystals]
    .sort(([a, shareA], [b, shareB]) => shareB - shareA || (a < b ? -1 : 1))
    .slice(MAX_SOLD_CRYSTALS).reverse().map(([id]) => id);
  const cut = new Set(cutEntryIds);

  function summarize(period: Period): PeriodSummary {
    const totals = emptyTotals();
    const characters = new Map<string, CharacterPeriod>();
    const registered = new Set<string>();
    for (const item of items) {
      if (item.period !== period) continue;
      const isCut = item.entry_id !== null && cut.has(item.entry_id);
      addItem(totals, item, isCut);
      const { characterId, characterName, characterColor } = item;
      if (item.entry_id !== null) registered.add(characterId);
      let character = characters.get(characterId);
      if (!character) {
        character = { characterId, name: characterName, kind: "char", color: characterColor, ...emptyTotals() };
        characters.set(characterId, character);
      }
      addItem(character, item, isCut);
    }
    const rows = [...characters.values()].filter(({ characterId }) => registered.has(characterId));
    return { period, characters: rows, totals, scales: summaryScales(rows), overLimit: cut.size > 0, cutEntryIds };
  }

  return { weekly: summarize("w"), monthly: summarize("m") };
}
