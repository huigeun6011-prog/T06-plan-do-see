import { describe, expect, it } from "vitest";
import type { CatalogRow } from "../lib/catalog";
import type { EntryFields } from "../lib/changes";
import type { Difficulty, SchedulerResult } from "../lib/recognition/types";
import { DEFAULT_BOSS_MINUTES } from "../lib/limits";
import { noticeText, planSchedulerImport } from "../lib/ui/scheduler-import";

const row = (boss: string, difficulty: string, cycle: "weekly" | "monthly" = "weekly", price = 1_000_000): CatalogRow => ({ boss, difficulty, cycle, maxParty: 6, price, bronze: 0, silver: 0, gold: 0 });
const catalog = [row("스우", "하드"), row("스우", "노멀"), row("윌", "하드"), row("검은 마법사", "하드", "monthly", 9_000_000), ...Array.from({ length: 14 }, (_, i) => row(`보스${i}`, "하드"))];
const f = (title: string, o: Partial<EntryFields> = {}): EntryFields => ({ kind: "boss", title, minutes: 7, partySize: 3, rewardMeso: 1, doping: "x", memo: "m", targetCount: 1, cycle: "weekly", ...o });
const e = (id: string, title: string, o: Partial<EntryFields> = {}, deleted = false) => ({ id, deleted, fields: f(title, o) });
const ok = (bosses: [string | null, Difficulty | null][], status: "ok" | "partial" = "ok"): SchedulerResult => ({
  kind: "scheduler", status, coverage: "visible-only", issues: [], bosses: bosses.map(([name, difficulty], i) => ({ row: i, name, difficulty })),
});

describe("planSchedulerImport", () => {
  it("(a) an equal boss is kept untouched", () => {
    const p = planSchedulerImport(ok([["스우", "하드"]]), [e("e1", "하드 스우")], catalog);
    expect(p).toMatchObject({ keep: ["e1"], remove: [], add: [], skipped: 0, notice: { kind: "ok", filled: 1, skipped: 0 } });
  });
  it("(b)+(c) others are deleted, new ones are added with the import defaults; a different difficulty is a different boss", () => {
    const p = planSchedulerImport(ok([["스우", "하드"], ["윌", "하드"]]), [e("e1", "노멀 스우"), e("e2", "하드 스우")], catalog);
    expect(p.remove).toEqual(["e1"]);
    expect(p.keep).toEqual(["e2"]);
    expect(p.add).toEqual([{ kind: "boss", title: "하드 윌", minutes: DEFAULT_BOSS_MINUTES, partySize: 1, rewardMeso: 1_000_000, doping: "base", memo: "", targetCount: 1, cycle: "weekly" }]);
  });
  it("(d) missions and already deleted entries are not touched", () => {
    const p = planSchedulerImport(ok([["윌", "하드"]]), [e("m1", "미션", { kind: "mission" }), e("d1", "하드 스우", {}, true)], catalog);
    expect(p.remove).toEqual([]);
    expect(p.keep).toEqual([]);
  });
  it("(e) the monthly boss stays unless a monthly boss is recognized", () => {
    const own = e("mb", "하드 검은 마법사", { cycle: "monthly" });
    expect(planSchedulerImport(ok([["윌", "하드"]]), [own], catalog).keep).toEqual(["mb"]);
    const withMonthly = planSchedulerImport(ok([["검은 마법사", "하드"]]), [own], catalog);
    expect(withMonthly.keep).toEqual(["mb"]);
    expect(withMonthly.add).toEqual([]);
    const other = planSchedulerImport(ok([["스우", "하드"], ["검은 마법사", "하드"]]), [e("mb", "노멀 검은 마법사", { cycle: "monthly" })], catalog);
    expect(other.remove).toEqual(["mb"]);
    expect(other.add.map((a) => a.title)).toEqual(["하드 스우", "하드 검은 마법사"]);
  });
  it("(f) unreadable and unknown rows are skipped and counted, existing bosses are not deleted for them", () => {
    const p = planSchedulerImport(ok([["스우", "하드"], [null, "하드"], ["윌", null], ["없는 보스", "하드"]], "partial"), [e("e1", "하드 스우")], catalog);
    expect(p).toMatchObject({ keep: ["e1"], remove: [], skipped: 3, notice: { kind: "ok", filled: 1, skipped: 3 } });
    expect(noticeText(p.notice)).toBe("보스 1개를 채웠습니다, 3줄은 읽지 못했습니다");
  });
  it("(g) the weekly limit: extra weekly bosses are skipped and counted; deletes make room first", () => {
    const names = Array.from({ length: 14 }, (_, i) => [`보스${i}`, "하드"] as [string, Difficulty]);
    const p = planSchedulerImport(ok(names), [], catalog);
    expect(p.add).toHaveLength(12);
    expect(p.skipped).toBe(2);
    const full = Array.from({ length: 12 }, (_, i) => e(`e${i}`, `하드 보스${i}`));
    const swap = planSchedulerImport(ok([...names.slice(0, 11), ["윌", "하드"]]), full, catalog);
    expect(swap.remove).toEqual(["e11"]);
    expect(swap.add.map((a) => a.title)).toEqual(["하드 윌"]);
    expect(swap.skipped).toBe(0);
  });
  it("the same boss twice counts once", () => {
    expect(planSchedulerImport(ok([["스우", "하드"], ["스우", "하드"]]), [], catalog).add).toHaveLength(1);
  });
  it("an error result changes nothing", () => {
    const p = planSchedulerImport({ kind: "scheduler", status: "error", reason: "unsupported-layout" }, [e("e1", "하드 스우")], catalog);
    expect(p).toMatchObject({ keep: [], remove: [], add: [], notice: { kind: "error", reason: "unsupported-layout" } });
    expect(noticeText(p.notice)).toBe("1920×1080 화면만 지원합니다");
  });
  it("an empty list (or only unreadable rows) never deletes everything", () => {
    for (const r of [ok([]), ok([[null, null]], "partial"), ok([["없는 보스", "하드"]])]) {
      const p = planSchedulerImport(r, [e("e1", "하드 스우")], catalog);
      expect(p).toMatchObject({ remove: [], add: [], notice: { kind: "error", reason: "panel-not-found" } });
    }
  });
});

describe("final order follows the screenshot rows", () => {
  it("kept entries move to the recognized positions, new ones land at theirs", () => {
    const p = planSchedulerImport(ok([["윌", "하드"], ["스우", "하드"], ["보스0", "하드"]]), [e("a", "하드 스우"), e("b", "하드 보스0")], catalog);
    expect(p.order).toEqual([0, "a", "b"]); // 윌 is new (add[0]), then the kept 스우 and 보스0
    expect(p.add.map((x) => x.title)).toEqual(["하드 윌"]);
  });
  it("a kept monthly boss that is not in the list stays at the end; removed ones are not in the order", () => {
    const p = planSchedulerImport(ok([["윌", "하드"], ["스우", "하드"]]), [e("mb", "하드 검은 마법사", { cycle: "monthly" }), e("a", "하드 스우"), e("x", "하드 보스1")], catalog);
    expect(p.order).toEqual([0, "a", "mb"]);
    expect(p.remove).toEqual(["x"]);
  });
  it("skipped rows leave no hole", () => {
    expect(planSchedulerImport(ok([[null, null], ["스우", "하드"]]), [], catalog).order).toEqual([0]);
  });
});

import { fillGroupSlots } from "../lib/ui/edit-model";
describe("fillGroupSlots", () => {
  const all = ["b1", "m1", "b2", "m2", "b3"];
  it("bosses take the new order inside their slots, missions stay", () => {
    expect(fillGroupSlots(all, ["b1", "b2", "b3"], ["b3", "b1", "b2"])).toEqual(["b3", "m1", "b1", "m2", "b2"]);
  });
  it("the same order gives the same array; a non-permutation changes nothing", () => {
    expect(fillGroupSlots(all, ["b1", "b2", "b3"], ["b1", "b2", "b3"])).toEqual(all);
    expect(fillGroupSlots(all, ["b1", "b2"], ["b1", "zz"])).toBe(all);
  });
});
