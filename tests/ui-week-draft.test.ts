import { describe, expect, it } from "vitest";
import type { EntryFields } from "../lib/changes";
import { emptyDraft, setTodo } from "../lib/ui/draft";
import { applyDraftToWeek, baselineOf, bossLimitReached, isLockedDone, validateFields } from "../lib/ui/week-draft";
import type { WeekData } from "../db/week";
import type { RegistrationData } from "../db/register";

const z = { gold: 0, silver: 0, bronze: 0 };
const todo = (o: object) => ({ id: "t", entry_id: "e", title: "하드 스우", tags: [], party_size: 1, memo: "", actual_minutes: 0, kind: "boss", due_at: "", meso: 100_000_000, cubes: z, bossImageUrl: null,
  expected_minutes: 10, target_count: 1, done_n: 0, is_done: false, today_units: 0, today_done: false, other_days_units: 0, last_run_date: null, last_run_minutes: null, ...o });
const group = (todos: object[]) => ({ character: { id: "c1", name: "비숍", color: null }, bosses: todos, missions: [], others: [], totals: {} });
const week = { today: "2026-12-01", weekly: { plan: {}, groups: [group([todo({ id: "t1" }), todo({ id: "t2", kind: "mission", target_count: 4, other_days_units: 1, entry_id: "e2", meso: 0 })])] }, monthly: { plan: {}, groups: [] }, totals: {}, summary: {} } as unknown as WeekData;
const reg = { characters: [{ character: { id: "c1", name: "비숍", color: null }, entries: [] }] } as unknown as RegistrationData;
const base = baselineOf(week, reg);

describe("summary recompute", () => {
  it("moves with a check and a counter without a server call", () => {
    expect(applyDraftToWeek(week, emptyDraft()).summary.weekly.totals.doneItems).toBe(0);
    let d = setTodo(emptyDraft(), base, "t1", { done: true });
    const s = applyDraftToWeek(week, d).summary.weekly.totals;
    expect(s.doneItems).toBe(1);
    expect(s.earnedMeso).toBe(100_000_000);
    d = setTodo(d, base, "t2", { units: 3 });
    expect(applyDraftToWeek(week, d).summary.weekly.totals.doneItems).toBe(2);
    expect(applyDraftToWeek(week, d).weekly.groups[0].missions.length).toBe(0);
  });
  it("baseline remembers today's minutes only", () => expect(base.todos.t1.minutes).toBeNull());
});

it("an earlier-day check is locked", () => {
  expect(isLockedDone({ is_done: true, today_done: false, target_count: 1 })).toBe(true);
  expect(isLockedDone({ is_done: true, today_done: true, target_count: 1 })).toBe(false);
  expect(isLockedDone({ is_done: true, today_done: false, target_count: 3 })).toBe(false);
});

describe("rules", () => {
  const f = (o: Partial<EntryFields> = {}): EntryFields => ({ kind: "boss", title: "하드 스우", minutes: 10, partySize: 1, rewardMeso: 1, doping: "base", memo: "", targetCount: 1, cycle: "weekly", ...o });
  it("the 12 weekly bosses limit ignores monthly bosses and missions", () => {
    const eleven = Array.from({ length: 11 }, () => f());
    expect(bossLimitReached(eleven)).toBe(false);
    expect(bossLimitReached([...eleven, f()])).toBe(true);
    expect(bossLimitReached([...eleven, f({ cycle: "monthly" }), f({ kind: "mission" })])).toBe(false);
  });
  it("validation", () => {
    expect(validateFields(f(), 6)).toBeNull();
    expect(validateFields(f({ minutes: 0 }), 6)).toMatch("1분");
    expect(validateFields(f({ minutes: null }), 6)).toBeNull();
    expect(validateFields(f({ partySize: 7 }), 6)).toMatch("6");
    expect(validateFields(f({ title: " " }), null)).not.toBeNull();
  });
});

import { canPickBoss } from "../lib/ui/week-draft";
describe("canPickBoss", () => {
  it("weekly stops at 12, monthly never does", () => {
    expect(canPickBoss({ cycle: "weekly" }, 11)).toBe(true);
    expect(canPickBoss({ cycle: "weekly" }, 12)).toBe(false);
    expect(canPickBoss({ cycle: "monthly" }, 12)).toBe(true);
  });
  it("a swap from a weekly boss keeps its slot; from a monthly one does not", () => {
    expect(canPickBoss({ cycle: "weekly" }, 12, { cycle: "weekly" })).toBe(true);
    expect(canPickBoss({ cycle: "weekly" }, 12, { cycle: "monthly" })).toBe(false);
  });
});
