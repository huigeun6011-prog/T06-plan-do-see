import { describe, expect, it } from "vitest";
import { createCharacter, hideCharacter } from "../db/characters";
import { confirmDayPlan, getDayPlan, setPickMissReason, type DayPlanPickInput } from "../db/day-plan";
import { createEntry } from "../db/entries";
import { listPlansNeedingRetro } from "../db/improvement";
import { editPlan, ensurePeriodPlan, listPlans } from "../db/plans";
import { getRetro, listRetroHistory } from "../db/retro";
import { completeTodo } from "../db/runs";
import { createTodo, deleteTodo, listTodos } from "../db/todos";
import { useTestDatabase } from "./helpers/db";

const now = new Date("2026-12-02T19:00:00.000Z");
const day = "2026-12-03";
const tomorrow = new Date("2026-12-03T15:00:00.000Z");

const pick = (todoId: string, position = 1, plannedUnits = 1): DayPlanPickInput =>
  ({ todoId, position, plannedUnits });

describe("daily plans", () => {
  const sql = useTestDatabase();
  const confirm = (picks: DayPlanPickInput[]) =>
    confirmDayPlan(sql, { budgetMinutes: 40, pickSource: "own", picks }, now);

  async function setup() {
    const character = await createCharacter(sql, "Hero");
    const entry = await createEntry(sql, {
      character_id: character.id, period_kind: "weekly", title: "Boss",
      clear_minutes: 7, doping: "콜렉터", reward_meso: 0, party_size: 1, target_count: 3,
    });
    const weekly = await ensurePeriodPlan(sql, "weekly", now);
    const [boss] = await listTodos(sql, { planRootId: weekly.root_id }, now);
    const task = await createTodo(sql, weekly.root_id, { title: "Improvement", expected_minutes: 0 });
    return { character, entry, weekly, boss, task };
  }

  it("stores the Seoul boundaries and snapshots picks from weekly todos", async () => {
    const { character, entry, boss, task } = await setup();
    const bossPick = {
      ...pick(boss.id, 1, 2), blockNo: 1, blockLevel: 2 as const,
      plannedMinutes: 999, doping: "fake", title: "Fake",
    };
    const created = await confirm([pick(task.id, 2), bossPick]);
    expect(created).toEqual({ plan: expect.objectContaining({
      root_id: created.plan.id, title: "12/3 일간", period_kind: "daily", priority: 2,
      success_criteria: "계획한 2개 완료", expected_minutes: 14, budget_minutes: 40,
      pick_source: "own", created_at: now.toISOString(), ends_at: tomorrow.toISOString(),
      starts_at: "2026-12-02T15:00:00.000Z",
    }) });
    await expect(getDayPlan(sql, day)).resolves.toEqual({
      plan: created.plan,
      picks: [
        expect.objectContaining({
          plan_id: created.plan.id, todo_id: boss.id, title: boss.title, planned_units: 2,
          units_before: 0, planned_minutes: 14, character_id: character.id, doping: "콜렉터",
          entry_id: entry.root_id, position: 1, block_no: 1, block_level: 2, miss_reason: null,
        }),
        expect.objectContaining({
          todo_id: task.id, planned_units: 1, planned_minutes: 0, doping: "base",
          position: 2, block_no: null, block_level: null, character_id: null,
        }),
      ],
    });
    await expect(getDayPlan(sql, "2026-12-02")).resolves.toBeNull();
    await expect(getDayPlan(sql, "2026-12-04")).resolves.toBeNull();
  });

  it("accepts the payload the day screen sends: a doping boss, a monthly boss and a counter in one plan", async () => {
    const character = await createCharacter(sql, "Hero");
    const base = { character_id: character.id, reward_meso: 0, party_size: 1, target_count: 1 };
    await createEntry(sql, { ...base, period_kind: "weekly", title: "하드 스우", clear_minutes: 15, doping: "풀도핑" });
    await createEntry(sql, { ...base, period_kind: "weekly", title: "사냥", clear_minutes: 30, target_count: 6, doping: "", tags: ["mission"] });
    await createEntry(sql, { ...base, period_kind: "monthly", title: "하드 검은 마법사", clear_minutes: 10, doping: "콜렉터" });
    const weekly = await ensurePeriodPlan(sql, "weekly", now);
    const monthly = await ensurePeriodPlan(sql, "monthly", now);
    const byTitle = async (root: string) => new Map((await listTodos(sql, { planRootId: root }, now)).map((t) => [t.title, t.id]));
    const w = await byTitle(weekly.root_id);
    const m = await byTitle(monthly.root_id);
    const created = await confirm([
      { todoId: w.get("하드 스우")!, position: 1, plannedUnits: 1, blockNo: 1, blockLevel: 3 },
      { todoId: m.get("하드 검은 마법사")!, position: 2, plannedUnits: 1, blockNo: 1, blockLevel: 3 },
      { todoId: w.get("사냥")!, position: 3, plannedUnits: 2, blockNo: null, blockLevel: null },
    ]);
    expect(created.plan).toMatchObject({ expected_minutes: 15 + 10 + 60, success_criteria: "계획한 3개 완료" });
    const stored = await getDayPlan(sql, day);
    expect(stored?.picks.map((p) => [p.title, p.planned_units, p.block_level])).toEqual([["하드 스우", 1, 3], ["하드 검은 마법사", 1, 3], ["사냥", 2, null]]);
  });

  it("rejects empty picks without taking the day's plan slot", async () => {
    const { boss } = await setup();
    await expect(confirm([])).rejects.toMatchObject({
      field: "picks", message: "고른 항목이 없습니다",
    });
    await expect(sql`SELECT id FROM plan WHERE period_kind = 'daily'`).resolves.toEqual([]);
    await expect(confirm([pick(boss.id)])).resolves.toEqual({
      plan: expect.objectContaining({ title: "12/3 일간", period_kind: "daily" }),
    });
  });

  it("returns the stored result on repeat confirmation even if the original todo is done", async () => {
    const { boss, task } = await setup();
    const { plan } = await confirm([pick(boss.id)]);
    await completeTodo(sql, boss.id, now, { units: 3 });
    await expect(confirmDayPlan(sql, {
      budgetMinutes: 17, pickSource: "recommended", picks: [pick(boss.id), pick(task.id, 2)],
    }, now)).resolves.toEqual({ alreadyConfirmed: true, plan });
    await expect(getDayPlan(sql, day)).resolves.toMatchObject({ picks: [{ todo_id: boss.id }] });
    const next = await confirmDayPlan(sql, { budgetMinutes: 1, pickSource: "own", picks: [pick(task.id)] }, tomorrow);
    expect(next).toEqual({ plan: expect.objectContaining({ starts_at: tomorrow.toISOString() }) });
  });

  it("keeps exactly one plan and the winning picks for simultaneous requests", async () => {
    const { boss, task } = await setup();
    const results = await Promise.all([
      confirm([pick(boss.id, 1, 2), pick(task.id, 2)]),
      confirmDayPlan(sql, {
        budgetMinutes: 80, pickSource: "recommended",
        picks: [pick(task.id), pick(boss.id, 2, 3)],
      }, now),
    ]);
    const winner = results.findIndex((result) => !result.alreadyConfirmed);
    expect(winner).toBeGreaterThanOrEqual(0);
    const { plan } = results[winner];
    expect(results[1 - winner]).toEqual({ alreadyConfirmed: true, plan });
    await expect(listPlans(sql, { kind: "daily" })).resolves.toEqual([plan]);
    await expect(sql`SELECT count(*)::int AS count FROM plan_pick`).resolves.toEqual([{ count: 2 }]);
    await expect(getDayPlan(sql, day)).resolves.toMatchObject({
      plan, picks: winner === 0
        ? [{ todo_id: boss.id, planned_units: 2 }, { todo_id: task.id }]
        : [{ todo_id: task.id }, { todo_id: boss.id, planned_units: 3 }],
    });
  });

  it.each(["done todo", "too many units", "inactive character", "unknown todo", "deleted todo", "old week"] as const)(
    "rejects a %s without persisting any part of the request", async (reason) => {
      const { character, boss, task } = await setup();
      let rejected = pick(boss.id, 2);
      if (reason === "done todo") await completeTodo(sql, boss.id, now, { units: 3 });
      if (reason === "too many units") {
        await completeTodo(sql, boss.id, now, { units: 2 });
        rejected = pick(boss.id, 2, 2);
      }
      if (reason === "inactive character") await hideCharacter(sql, character.id);
      if (reason === "unknown todo") rejected = pick("9223372036854775807", 2);
      if (reason === "deleted todo") await deleteTodo(sql, boss.id);
      if (reason === "old week") {
        const week = await ensurePeriodPlan(sql, "weekly", new Date("2026-11-26T00:00:00Z"));
        const [old] = await listTodos(sql, { planRootId: week.root_id }, now);
        rejected = pick(old.id, 2);
      }
      await expect(confirm([pick(task.id), rejected])).rejects.toMatchObject({ field: "picks" });
      await expect(getDayPlan(sql, day)).resolves.toBeNull();
      await expect(sql`SELECT count(*)::int AS count FROM plan_pick`).resolves.toEqual([{ count: 0 }]);
    },
  );

  it("captures the units already completed today and keeps that baseline after another run", async () => {
    const { boss } = await setup();
    await completeTodo(sql, boss.id, now, { units: 1 });
    await confirm([pick(boss.id, 1, 2)]);
    await completeTodo(sql, boss.id, now, { units: 3 });
    await expect(getDayPlan(sql, day)).resolves.toMatchObject({
      picks: [{ units_before: 1, units_today: 3, done_n: 3, planned_units: 2 }],
    });
  });

  it("rejects header editing and permits updating only the pick's miss reason", async () => {
    const { boss } = await setup();
    const { plan } = await confirm([pick(boss.id)]);
    const before = await getDayPlan(sql, day);
    await expect(editPlan(sql, plan.root_id, plan.id, {
      title: "Edit", priority: 3, expected_minutes: 1, success_criteria: "Edit",
    })).rejects.toMatchObject({ field: "plan_id" });
    await expect(setPickMissReason(sql, plan.id, boss.id, "  Missed  ")).resolves.toBe(true);
    const after = await getDayPlan(sql, day);
    expect(after).toEqual({ plan, picks: [{ ...before?.picks[0], miss_reason: "Missed" }] });
    await expect(setPickMissReason(sql, plan.id, boss.id, null)).resolves.toBe(true);
    await expect(getDayPlan(sql, day)).resolves.toEqual(before);
  });

  it("keeps daily plans out of period retro detail, history and the queue", async () => {
    const { weekly, boss } = await setup();
    const afterWeek = new Date(weekly.ends_at);
    const before = await getRetro(sql, weekly.root_id, afterWeek);
    const history = await listRetroHistory(sql, {}, afterWeek);
    const queue = await listPlansNeedingRetro(sql, afterWeek);
    const { plan } = await confirm([pick(boss.id)]);
    await expect(getRetro(sql, plan.root_id, afterWeek)).resolves.toBeNull();
    await expect(getRetro(sql, weekly.root_id, afterWeek)).resolves.toEqual(before);
    await expect(listRetroHistory(sql, {}, afterWeek)).resolves.toEqual(history);
    await expect(listRetroHistory(sql, { kind: "daily" }, afterWeek)).resolves.toEqual([]);
    await expect(listPlansNeedingRetro(sql, afterWeek)).resolves.toEqual(queue);
  });
});
