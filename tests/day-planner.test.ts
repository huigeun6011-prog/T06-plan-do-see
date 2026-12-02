import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { arrange, arrangeWithMustDos, recommend, recommendWithMustDos, segmentParts, simulate, type Plan, type Run, type Segment } from "../lib/day-planner";
import { parseDopingItems, type DopingItem } from "../lib/doping-items";
import { DAY_PLAN } from "../lib/limits";

const realItems = parseDopingItems(readFileSync(new URL("../data/doping-items.csv", import.meta.url), "utf8"));
const MESO_PER_EOK = 100_000_000;

function run(todoId: string, characterId: string, level: Run["level"], unitMinutes: number, mesoPerUnit: number, extra: Partial<Run> = {}): Run {
  return { todoId, characterId, level, unitMinutes, mesoPerUnit, units: 1, ...extra };
}

const example = [
  run("가1", "가", 3, 15, 4.9 * MESO_PER_EOK),
  run("가2", "가", 3, 10, 6.0 * MESO_PER_EOK),
  run("가3", "가", 2, 5, 1.3 * MESO_PER_EOK, { title: "Five-minute boss" }),
  run("가4", "가", 3, 20, 3.0 * MESO_PER_EOK),
  run("나1", "나", 2, 10, 2.0 * MESO_PER_EOK),
  run("나2", "나", 1, 5, 0.4 * MESO_PER_EOK),
  run("나3", "나", 2, 15, 3.2 * MESO_PER_EOK),
];

function item(name: string, level: DopingItem["level"], durationMinutes: number | null): DopingItem {
  return { name, level, durationMinutes, icon: "", note: "", row: 0 };
}

function picked(plan: Plan) {
  return plan.segments.flatMap((segment) => segmentParts(segment).flatMap((part) => part.runs.map((run) => run.todoId)));
}

it("keeps the recommendation together when a manual addition would separate its first and last pins", () => {
  const runs = [
    run("first", "a", 1, 5, 1, { kind: "boss" }),
    run("same", "a", 1, 5, 10, { kind: "boss" }),
    run("last", "a", 2, 6, 1, { kind: "boss", units: 2 }),
    run("expensive", "b", 1, 5, 1000, { kind: "boss" }),
  ];
  const mustDos = { first: "first", last: "last" } as const;
  const result = recommendWithMustDos(runs, [], 30, mustDos);
  if (!result.ok) throw new Error("Expected a recommendation");
  expect(result.plan.segments.map((segment) => segment.characterId)).toEqual(["a"]);
  expect(picked(result.plan)).toEqual(["first", "same", "last"]);
  expect(result.plan).toMatchObject({ minutes: 22, transitionMinutes: 1 });
  expect(arrangeWithMustDos(runs, runs, [], 30, mustDos)).toMatchObject({
    ok: false, pinConflict: { characterIds: ["a", "b"] },
  });
});

it.each(["first", "last"] as const)("chooses only one optional carrier for multiple %s-pinned characters", (position) => {
  const runs = [
    run("a-pin", "a", 1, 5, 1, { kind: "boss" }),
    run("b-pin", "b", 1, 5, 1, { kind: "boss" }),
    run("a-option", "a", 1, 5, 10, { kind: "boss" }),
    run("b-option", "b", 1, 5, 20, { kind: "boss" }),
  ];
  const pins = { "a-pin": position, "b-pin": position };
  const result = recommendWithMustDos(runs, [], 25, pins);
  if (!result.ok) throw new Error("Expected a recommendation");
  expect(picked(result.plan)).toEqual(position === "first"
    ? ["a-pin", "b-pin", "b-option"]
    : ["b-option", "b-pin", "a-pin"]);
  expect(arrangeWithMustDos(runs, runs, [], 25, pins)).toMatchObject({
    ok: false, pinConflict: { characterIds: ["a", "b"] },
  });
});

it("rejects two characters with both extremes, but allows first-only and last-only visits around one spanning visit", () => {
  const runs = ["a", "b"].flatMap((characterId) => ["first", "last"].map((pin) =>
    run(`${characterId}-${pin}`, characterId, 1, 5, 1, { kind: "boss" })));
  const both = { "a-first": "first", "a-last": "last", "b-first": "first", "b-last": "last" } as const;
  expect(recommendWithMustDos(runs, [], 30, both)).toMatchObject({
    ok: false, pinConflict: { characterIds: ["a", "b"] },
  });
  const result = arrangeWithMustDos(runs, [], [], 30,
    { "b-first": "first", "a-first": "first", "a-last": "last" });
  if (!result.ok) throw new Error("Expected a plan");
  expect(picked(result.plan)).toEqual(["b-first", "a-first", "a-last"]);
});

it("keeps partial no-pin recommendations for counted bosses and batches just the selected units", () => {
  const counted = run("recurring", "a", 2, 15, 10, { kind: "boss", units: 3 });
  const plan = recommend([counted], [], 30);
  expect(plan.minutes).toBe(30);
  expect(plan.segments[0].blocks[0].runs).toMatchObject([{ todoId: "recurring", batchUnits: 2, unitMinutes: 30 }]);
});

function timeline(segment: Segment, items: readonly DopingItem[]) {
  const byMinute: Record<number, string[]> = {};
  for (const step of simulate(segment, items)) (byMinute[step.minute] ??= []).push(step.item.name);
  return byMinute;
}

it("chooses both blocks for the 60-minute worked example and derives all drinks from the table", () => {
  const plan = recommend(example, realItems, 60);
  expect(plan).toMatchObject({ minutes: 60, transitionMinutes: 4 });
  expect(plan.meso).toBe(1_780_000_000);
  expect(plan.warnings).toEqual([]);
  expect(plan.segments.map((segment) => [
    segment.characterId, segment.startMinute, segment.blocks[0].level, segment.blocks[0].minutes,
  ])).toEqual([["가", 0, 3, 30], ["나", 32, 2, 30]]);
  expect(picked(plan)).toEqual(["가1", "가2", "가3", "나1", "나2", "나3"]);
  const initialCollector = [
    "챔피언의 가호", "콜렉터의 영약", "영웅의 메아리", "명예의 영약", "전설의 영웅 비약", "세이람의 영약",
    "반짝이는 빨간 별", "유니온의 힘", "VIP 버프 능력치",
  ];
  expect(timeline(plan.segments[0], realItems)).toEqual({
    0: [
      "달콤한 붕어빵 뿌리기", "챔피언의 가호", "콜렉터의 영약", "향상된 10단계 물약", "고급 무기 제련",
      "익스트림 레드", "영웅의 메아리", "명예의 영약", "전설의 영웅 비약", "마슈르의 선물 기상효과",
      "MVP 슈퍼파워", "세이람의 영약", "반짝이는 빨간 별", "유니온의 힘", "VIP 버프 능력치",
    ],
    8: ["콜렉터의 영약"],
    15: ["세이람의 영약"],
    16: ["콜렉터의 영약"],
    24: ["콜렉터의 영약"],
  });
  expect(timeline(plan.segments[1], realItems)).toEqual({
    32: initialCollector,
    40: ["콜렉터의 영약"],
    47: ["세이람의 영약"],
    48: ["콜렉터의 영약"],
    56: ["콜렉터의 영약"],
  });
  expect(recommend(example, realItems, 60)).toEqual(plan);
});

it("selects the 25-minute block, then only a low boss and hunting at 20, then names the shortest boss at 3", () => {
  const hunting = run("hunt", "나", "base", 5, 0, { units: 4, kind: "mission" });
  const at25 = recommend(example, realItems, 25);
  expect(picked(at25)).toEqual(["가1", "가2"]);
  expect(at25).toMatchObject({ minutes: 25, meso: 1_090_000_000, warnings: [] });
  expect(at25.segments[0].blocks[0].fill).toBe(25 / 30);

  const at20 = recommend([...example, hunting], realItems, 20);
  expect(picked(at20)).toEqual(["hunt", "hunt", "hunt", "나2"]);
  expect(at20).toMatchObject({ minutes: 20, meso: 40_000_000, warnings: [] });
  expect(at20.segments[0].blocks).toEqual([]);
  expect(recommend(example, realItems, 3)).toEqual({
    minutes: 0, transitionMinutes: 0, meso: 0, segments: [],
    warnings: [{ kind: "shortest-run", title: "Five-minute boss", minutes: 5 }],
  });
});

it.each([[10, 20], [13, 17]])("fits %i + %i registered minutes in one block and displays 31", (first, second) => {
  const runs = [run("a", "hero", 2, first, 1), run("b", "hero", 2, second, 1)];
  for (const plan of [arrange(runs, []), recommend(runs, [], 30)]) {
    expect(plan.minutes + plan.transitionMinutes).toBe(31);
    expect(plan.segments[0]).toMatchObject({ minutes: 30, transitionMinutes: 1, slackMinutes: 1 });
    expect(plan.segments[0].blocks).toEqual([
      expect.objectContaining({ minutes: 30, transitionMinutes: 1, slackMinutes: 1, capacityMinutes: 30, fill: 1 }),
    ]);
  }
});

it("adds zero after a lone boss and three gaps within a four-boss block", () => {
  const runs = [
    run("solo", "hero", 3, 30, 1),
    ...Array.from({ length: 4 }, (_, index) => run(`group-${index}`, "hero", 2, 7, 1)),
  ];
  const plan = arrange(runs, []);
  const [solo, group] = plan.segments[0].blocks;
  expect(solo.minutes + solo.transitionMinutes).toBe(30);
  expect(solo.slackMinutes).toBe(0);
  expect(group).toMatchObject({ minutes: 28, transitionMinutes: 3, slackMinutes: 3 });
  expect(plan).toMatchObject({ minutes: 58, transitionMinutes: 3 });
});

it("counts consecutive free bosses and resets at a mission or character switch", () => {
  const plan = arrange([
    run("a", "hero", 1, 5, 1), run("b", "hero", 1, 5, 1),
    run("c", "hero", 1, 5, 0, { kind: "mission", units: 2 }),
    run("d", "hero", 1, 5, 1), run("a", "other", 1, 5, 1),
  ], []);
  expect(plan.segments).toMatchObject([
    { startMinute: 0, minutes: 25, transitionMinutes: 1, slackMinutes: 1 },
    { startMinute: 26 + DAY_PLAN.SWITCH_MINUTES, minutes: 5, transitionMinutes: 0, slackMinutes: 0 },
  ]);
});

it("uses grouped knapsack when everything is free of doping and excludes completed units", () => {
  const runs = [
    run("expensive", "a", "base", 10, 50),
    run("value-a", "a", "쌀먹", 5, 30),
    run("value-b", "b", 1, 5, 30),
    run("completed", "b", 1, 1, 100, { units: 0 }),
  ];
  const plan = recommend(runs, realItems, 10);
  expect(picked(plan)).toEqual(["value-a", "value-b"]);
  expect(plan).toMatchObject({ minutes: 10, meso: 60 });
  for (const segment of plan.segments) {
    expect(segment.blocks).toEqual([]);
    expect(simulate(segment, realItems)).toEqual([]);
  }
});

it("uses the 80% threshold and an indivisible series of blocks for a long boss", () => {
  const runs = [run("long", "a", 3, 48, 100), run("too-short-for-chain", "b", 2, 31, 125)];
  const plan = recommend(runs, realItems, 60);
  expect(picked(plan)).toEqual(["long"]);
  expect(plan).toMatchObject({ minutes: 48, meso: 100, warnings: [] });
  expect(plan.segments[0].blocks[0]).toMatchObject({ capacityMinutes: 60, blockCount: 2, fill: 0.8, underfilled: false });
  const drinks = simulate(plan.segments[0], realItems);
  const moments = (name: string) => drinks.filter((drink) => drink.item.name === name).map((drink) => drink.minute);
  expect(moments("고급 무기 제련")).toEqual([0, 30]);
  expect(moments("전설의 영웅 비약")).toEqual([0]);
  expect(moments("영웅의 메아리")).toEqual([0]);
  expect(drinks.some((drink) => drink.item.level === "안함")).toBe(false);
});

it("lets a paid low boss fill a block but keeps counter units out of it and assigns the smallest remaining counter first", () => {
  const runs = [
    run("high", "a", 2, 20, 100),
    run("low", "a", 1, 4, 1),
    run("large", "a", 1, 4, 0, { units: 5, kind: "mission" }),
    run("small", "a", 1, 4, 0, { units: 1, kind: "mission" }),
    run("zero-boss", "a", 1, 2, 0),
  ];
  const plan = recommend(runs, [], 30);
  expect(plan.segments[0].blocks[0].runs.map((entry) => entry.todoId)).toEqual(["high", "low", "zero-boss"]);
  expect(plan.segments[0].freeRuns.map((entry) => entry.todoId)).toEqual(["small"]);
  expect(plan).toMatchObject({ minutes: 30, meso: 101 });
  expect(recommend(runs.filter((entry) => entry.todoId !== "low"), [], 24).meso).toBe(0);
});

it("keeps own picks in first-fit blocks and warns when a block is underfilled", () => {
  const plan = arrange([
    run("high", "a", 3, 12, 5), run("low", "a", 1, 4, 0), run("mid", "a", 2, 4, 10),
    run("hunt", "a", 1, 3, 0, { kind: "mission", units: 2 }),
  ], []);
  expect(picked(plan)).toEqual(["high", "low", "mid", "hunt", "hunt"]);
  expect(plan.segments[0].blocks[0]).toMatchObject({ minutes: 20, capacityMinutes: 30, underfilled: true });
  expect(plan.warnings).toEqual([{ kind: "underfilled-block", characterId: "a", fill: 20 / 30 }]);
});

it("uses blank duration as 30 minutes, skips unusable rows and resets buffs at a character switch", () => {
  const items = [item("unknown", "콜렉터", null), item("disabled", "안함", null), item("missing", null, 30)];
  const plan = arrange([run("first-id", "a", 2, 60, 1), run("second-id", "b", 2, 24, 1)], items);
  expect(plan.segments.map((segment) => segment.startMinute)).toEqual([0, 60 + DAY_PLAN.SWITCH_MINUTES]);
  expect(timeline(plan.segments[0], items)).toEqual({ 0: ["unknown"], 30: ["unknown"] });
  expect(timeline(plan.segments[1], items)).toEqual({ [60 + DAY_PLAN.SWITCH_MINUTES]: ["unknown"] });
});

it("keeps active items between blocks of the same character and orders the short buff around the gap", () => {
  const items = [item("short", "콜렉터", 8), item("long", "쌀먹", 1440), item("full", "풀도핑", 30)];
  const plan = arrange([
    run("first", "a", 3, 10, 10), run("second", "a", 3, 12, 10), run("low", "a", 1, 8, 0),
    run("collector", "a", 2, 25, 10),
  ], items);
  expect(picked(plan)).toEqual(["first", "second", "low", "collector"]);
  expect(timeline(plan.segments[0], items)).toEqual({
    0: ["short", "long", "full"], 8: ["short"], 16: ["short"], 30: ["short"], 38: ["short"], 46: ["short"], 54: ["short"],
  });
});

it("breaks recommendation ties by minutes, full blocks, all blocks, character order and then todo id", () => {
  const runs = [
    run("b", "a", 2, 24, 100), run("a", "a", 2, 24, 100),
    run("full", "z", 3, 24, 100), run("collector", "z", 2, 24, 100),
  ];
  expect(picked(recommend(runs, [], 24))).toEqual(["a"]);
  expect(picked(recommend([...runs, run("plain", "z", 1, 24, 100)], [], 24))).toEqual(["plain"]);
  expect(picked(recommend([...runs, run("fast-full", "z", 3, 25, 110), run("slow-plain", "a", 1, 26, 110)], [], 26))).toEqual(["fast-full"]);
  const partition = recommend([
    run("full-1", "a", 3, 12, 10), run("full-2", "a", 3, 12, 10),
    run("mid-1", "a", 2, 12, 10), run("mid-2", "a", 2, 12, 10),
  ], [], 48);
  expect(partition.segments[0].blocks.map((block) => block.level)).toEqual([3, 2]);
});

it("finishes an exact 13-run character well under one second", () => {
  const runs = Array.from({ length: DAY_PLAN.MAX_RECOMMEND_RUNS }, (_, index) =>
    run(String(index).padStart(2, "0"), "a", index % 2 ? 3 : 2, 4, index + 1),
  );
  const start = performance.now();
  const plan = recommend(runs, realItems, 52);
  const elapsed = performance.now() - start;
  console.info("13-run exact recommendation and block ordering: " + elapsed.toFixed(1) + " ms");
  expect(elapsed).toBeLessThan(500);
  expect(plan).toMatchObject({ minutes: 52, meso: 91, warnings: [] });
  expect(picked(plan)).toHaveLength(13);
});

it("uses a deterministic greedy fallback beyond the exact-search cap", () => {
  const runs = Array.from({ length: DAY_PLAN.MAX_RECOMMEND_RUNS + 1 }, (_, index) =>
    run(String(index).padStart(2, "0"), "a", 1, 5, index + 1),
  );
  const plan = recommend(runs, realItems, 10);
  expect(plan).toMatchObject({ minutes: 10, meso: 27 });
  expect(picked(plan)).toEqual(["12", "13"]);
  expect(recommend(runs, realItems, 10)).toEqual(plan);
});

it("orders blocks above the permutation cap by descending level", () => {
  const runs = Array.from({ length: DAY_PLAN.MAX_BLOCK_PERMUTATION_RUNS + 1 }, (_, index) =>
    run(String(index), "a", index < 3 ? 1 : index < 6 ? 2 : 3, 3, 1),
  );
  const plan = recommend(runs, realItems, 24);
  expect(plan.segments[0].blocks[0].runs.map((entry) => entry.level)).toEqual([3, 3, 2, 2, 2, 1, 1, 1]);
});
