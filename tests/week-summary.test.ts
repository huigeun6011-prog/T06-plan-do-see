import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bossImageUrl, parseBossIconIndex } from "../lib/boss-icons";
import { parseCatalog } from "../lib/catalog";
import { MAX_SOLD_CRYSTALS } from "../lib/limits";
import { formatMesoOk } from "../lib/ui/meso";
import { bossRewards, buildWeekSummary, type WeekSummaryItem } from "../lib/week-summary";

const noCubes = { gold: 0, silver: 0, bronze: 0 };
const catalog = parseCatalog(
  "boss_name,difficulty,cycle,max_party,crystal_price,bronze,silver,gold\n" +
  "Boss,노멀,weekly,6,299999999,2,0,1\n" +
  "검은 마법사,하드,monthly,6,465000000,24,8,0",
);

function item(fields: Partial<WeekSummaryItem> = {}): WeekSummaryItem {
  return {
    period: "w", characterId: "1", characterName: "A", characterColor: null, entry_id: "1", meso: 0, cubes: noCubes,
    expected_minutes: 10, target_count: 1, done_n: 0, is_done: false, ...fields,
  };
}

describe("week summary", () => {
  it("counts untimed entries and completion without adding minutes", () => {
    const { weekly } = buildWeekSummary([
      item({ expected_minutes: null, target_count: 6, done_n: 2 }),
      item({ entry_id: "2", expected_minutes: null, done_n: 1, is_done: true }),
    ]);
    expect(weekly.totals).toMatchObject({ items: 2, doneItems: 1, totalMinutes: 0, doneMinutes: 0 });
  });

  it("counts earned and confirmed rewards, hunting units, and monthly missions separately", () => {
    const boss = bossRewards(catalog, "boss", "노말 Boss", 3, 0);
    expect(boss).toEqual({ meso: 299999999 / 3, cubes: { gold: 1, silver: 0, bronze: 2 } });
    const monthlyBoss = bossRewards(catalog, "boss", "하드 검은 마법사", 6, 0);
    const mission = bossRewards(catalog, "mission", "드래곤 아일랜드", 1, 1000);
    expect(mission).toEqual({ meso: 0, cubes: noCubes });

    const { weekly, monthly } = buildWeekSummary([
      item({ ...boss, done_n: 1, is_done: true }),
      item({ entry_id: "2", expected_minutes: 180, target_count: 6, done_n: 2 }),
      item({ ...monthlyBoss, entry_id: "3", period: "m" }),
      item({ ...mission, entry_id: "4", characterId: "2", characterName: "계정", period: "m", done_n: 1, is_done: true }),
    ]);
    expect(weekly.characters).toEqual([
      { characterId: "1", name: "A", kind: "char", color: null, ...weekly.totals },
    ]);
    expect(weekly.totals).toEqual({
      confirmedMeso: boss.meso, earnedMeso: boss.meso, confirmedCubes: boss.cubes, earnedCubes: boss.cubes,
      totalMinutes: 190, doneMinutes: 70, items: 2, doneItems: 1, progress: expect.any(Number),
    });
    expect(monthly.characters.map(({ name }) => name)).toEqual(["A", "계정"]);
    expect(monthly.characters[1]).toMatchObject({ kind: "char", color: null, characterId: "2", items: 1, doneMinutes: 10 });
    expect(monthly.totals).toEqual({
      confirmedMeso: 77_500_000, earnedMeso: 0, confirmedCubes: monthlyBoss.cubes, earnedCubes: noCubes,
      totalMinutes: 20, doneMinutes: 10, items: 2, doneItems: 1, progress: expect.any(Number),
    });
  });

  it("includes only characters with registrations in that period, regardless of name", () => {
    const { weekly, monthly } = buildWeekSummary([
      item({ period: "m", characterId: "2", characterName: "B" }),
      item(),
      item({ characterId: "3", characterName: "계정", entry_id: "3" }),
      item({ characterId: "4", characterName: "Manual only", entry_id: null }),
    ]);
    expect(weekly.characters.map(({ name, items }) => [name, items])).toEqual([["A", 1], ["계정", 1]]);
    expect(monthly.characters.map(({ name, items }) => [name, items])).toEqual([["B", 1]]);
    expect(weekly.totals.items).toBe(3);
  });

  it("includes the monthly crystal at 90 and cuts the cheapest share at 91", () => {
    const weeklyBosses = Array.from({ length: MAX_SOLD_CRYSTALS - 1 }, (_, i) =>
      item({ entry_id: String(100 + i), meso: 400_000_000 }));
    const monthlyBoss = item({
      period: "m", entry_id: "200", ...bossRewards(catalog, "boss", "하드 검은 마법사", 6, 0),
      expected_minutes: 25, done_n: 1, is_done: true,
    });
    const exactly90 = buildWeekSummary([...weeklyBosses, monthlyBoss]);
    expect(exactly90.weekly).toMatchObject({ overLimit: false, cutEntryIds: [] });
    expect(exactly90.monthly.totals.earnedMeso).toBe(monthlyBoss.meso);

    const at91 = buildWeekSummary([...weeklyBosses, monthlyBoss, item({ entry_id: "201", meso: 80_000_000 })]);
    for (const period of [at91.weekly, at91.monthly]) {
      expect(period).toMatchObject({ overLimit: true, cutEntryIds: ["200"] });
    }
    expect(at91.monthly.totals).toEqual({
      confirmedMeso: 0, earnedMeso: 0, confirmedCubes: noCubes, earnedCubes: noCubes,
      totalMinutes: 25, doneMinutes: 25, items: 1, doneItems: 1, progress: 1,
    });
  });

  it("breaks equal shares by entry ID independently of card order or completion", () => {
    const items = Array.from({ length: MAX_SOLD_CRYSTALS + 1 }, (_, i) =>
      item({ entry_id: String(100 + i), meso: 10, done_n: 1, is_done: true }));
    expect(buildWeekSummary(items).weekly.cutEntryIds).toEqual(["190"]);
    expect(buildWeekSummary(items.reverse()).weekly.cutEntryIds).toEqual(["190"]);
  });

  it.each([
    [500_000_000, 30, 50, { mesoOk: 5, minutes: 30, cubes: 50 }],
    [501_000_000, 31, 51, { mesoOk: 10, minutes: 60, cubes: 100 }],
  ])("scales confirmed meso %d and total minutes %d, even when cleared", (meso, minutes, cubes, scales) => {
    const boss = item({ meso, expected_minutes: minutes, cubes: { gold: 1, silver: 2, bronze: cubes - 3 } });
    expect(buildWeekSummary([boss]).weekly.scales).toEqual(scales);
    expect(buildWeekSummary([{ ...boss, done_n: 1, is_done: true }]).weekly.scales).toEqual(scales);
    expect(buildWeekSummary([]).weekly.scales).toEqual({ mesoOk: 5, minutes: 30, cubes: 50 });
  });
});

it("formats 억 with two decimals by cutting extra digits", () => {
  expect(formatMesoOk(0)).toBe("0");
  expect(formatMesoOk(240_000_000)).toBe("2.40억");
  expect(formatMesoOk(48_999_999)).toBe("0.48억");
  expect(formatMesoOk(299_999_999 / 3)).toBe("0.99억");
});

it("reads a BOM-prefixed icon index and looks up the name without difficulty", () => {
  const csv = readFileSync("public/maple/boss-icons/index.csv", "utf8");
  expect(csv.startsWith("\uFEFF")).toBe(true);
  const icons = parseBossIconIndex(csv);
  expect(bossImageUrl(icons, "발록")).toBe("/maple/boss-icons/0.png");
  expect(bossImageUrl(icons, "  하드  검은 마법사  ")).toBe("/maple/boss-icons/25.png");
  expect(bossImageUrl(icons, "익스트림 림보")).toBe("/maple/boss-icons/33.png");
  expect(bossImageUrl(icons, "드래곤 아일랜드")).toBeNull();
});
