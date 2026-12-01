import { describe, expect, it } from "vitest";
import type { CatalogRow } from "../lib/catalog";
import type { EntryFields } from "../lib/changes";
import { DEFAULT_BOSS_MINUTES } from "../lib/limits";
import type { Difficulty, SchedulerResult } from "../lib/recognition/types";
import { fillGroupSlots } from "../lib/ui/edit-model";
import { noticeText, planSchedulerImport } from "../lib/ui/scheduler-import";

const row = (boss: string, difficulty: string, cycle: "weekly" | "monthly" = "weekly", price = 1_000_000): CatalogRow => ({ boss, difficulty, cycle, maxParty: 6, price, bronze: 0, silver: 0, gold: 0 });
const catalog = [row("스우", "하드"), row("스우", "노멀"), row("스우", "익스트림"), row("윌", "하드"), row("검은 마법사", "하드", "monthly", 9_000_000), ...Array.from({ length: 14 }, (_, i) => row(`보스${i}`, "하드"))];
const f = (title: string, o: Partial<EntryFields> = {}): EntryFields => ({ kind: "boss", title, minutes: 7, partySize: 3, rewardMeso: 1, doping: "x", memo: "m", targetCount: 1, cycle: "weekly", ...o });
const e = (id: string, title: string, o: Partial<EntryFields> = {}, deleted = false) => ({ id, deleted, fields: f(title, o) });
const ok = (bosses: [string | null, Difficulty | null][]): SchedulerResult => ({
  kind: "scheduler", status: "ok", coverage: "visible-only", issues: [], bosses: bosses.map(([name, difficulty], i) => ({ row: i, name, difficulty })),
});

describe("planSchedulerImport", () => {
  it("(a) an equal boss is kept untouched", () => {
    const p = planSchedulerImport(ok([["스우", "하드"]]), [e("e1", "하드 스우")], catalog);
    expect(p).toMatchObject({ keep: ["e1"], remove: [], add: [], notice: { kind: "ok", filled: 1, removed: 0 } });
  });
  it("(b)+(c) others are deleted, new ones are added with the defaults; a different difficulty is a different boss", () => {
    const p = planSchedulerImport(ok([["스우", "하드"], ["윌", "하드"]]), [e("e1", "노멀 스우"), e("e2", "하드 스우")], catalog);
    expect(p.remove).toEqual(["e1"]);
    expect(p.keep).toEqual(["e2"]);
    expect(p.add).toEqual([{ kind: "boss", title: "하드 윌", minutes: DEFAULT_BOSS_MINUTES, partySize: 1, rewardMeso: 1_000_000, doping: "base", memo: "", targetCount: 1, cycle: "weekly" }]);
    expect(noticeText(p.notice)).toBe("보스 2개를 채웠습니다, 1개 삭제 표시");
  });
  it("(d) missions and already deleted entries are not touched", () => {
    const p = planSchedulerImport(ok([["윌", "하드"]]), [e("m1", "미션", { kind: "mission" }), e("d1", "하드 스우", {}, true)], catalog);
    expect(p.remove).toEqual([]);
    expect(p.keep).toEqual([]);
  });
  it("(e) the monthly boss stays unless a monthly boss is recognized", () => {
    const own = e("mb", "하드 검은 마법사", { cycle: "monthly" });
    expect(planSchedulerImport(ok([["윌", "하드"]]), [own], catalog).keep).toEqual(["mb"]);
    const other = planSchedulerImport(ok([["스우", "하드"], ["검은 마법사", "하드"]]), [e("mb", "노멀 검은 마법사", { cycle: "monthly" })], catalog);
    expect(other.remove).toEqual(["mb"]);
    expect(other.add.map((a) => a.title)).toEqual(["하드 스우", "하드 검은 마법사"]);
  });
  it("(f) ANY unreadable row refuses the whole import and changes nothing", () => {
    for (const bosses of [[["스우", "하드"], [null, "하드"]], [["스우", "하드"], ["윌", null]], [["스우", "하드"], ["없는 보스", "하드"]]] as [string | null, Difficulty | null][][]) {
      const p = planSchedulerImport(ok(bosses), [e("e1", "하드 스우")], catalog);
      expect(p).toMatchObject({ keep: [], remove: [], add: [], restore: [], order: [], notice: { kind: "error", reason: "unreadable-rows" } });
    }
    expect(noticeText({ kind: "error", reason: "unreadable-rows" })).toBe("읽지 못한 줄이 있어 가져오지 않았습니다");
  });
  it("a partial status or any issue also refuses", () => {
    const partial: SchedulerResult = { kind: "scheduler", status: "partial", coverage: "visible-only", bosses: [{ row: 0, name: "스우", difficulty: "하드" }], issues: [{ row: 1, field: "bossName", reason: "unreadable" }] };
    expect(planSchedulerImport(partial, [e("e1", "하드 윌")], catalog)).toMatchObject({ remove: [], notice: { kind: "error", reason: "unreadable-rows" } });
    const withIssue = { ...ok([["스우", "하드"]]), issues: [{ row: 1, field: "difficulty" as const, reason: "ambiguous" as const }] } as SchedulerResult;
    expect(planSchedulerImport(withIssue, [], catalog).notice).toMatchObject({ kind: "error", reason: "unreadable-rows" });
  });
  it("(g) the weekly limit: extra weekly bosses are left out and counted; deletes make room first", () => {
    const names = Array.from({ length: 14 }, (_, i) => [`보스${i}`, "하드"] as [string, Difficulty]);
    const p = planSchedulerImport(ok(names), [], catalog);
    expect(p.add).toHaveLength(12);
    expect(p.notice).toMatchObject({ kind: "ok", skipped: 2 });
    const full = Array.from({ length: 12 }, (_, i) => e(`e${i}`, `하드 보스${i}`));
    const swap = planSchedulerImport(ok([...names.slice(0, 11), ["윌", "하드"]]), full, catalog);
    expect(swap.remove).toEqual(["e11"]);
    expect(swap.add.map((a) => a.title)).toEqual(["하드 윌"]);
  });
  it("the same boss at two difficulties keeps the highest, at the first position", () => {
    const p = planSchedulerImport(ok([["스우", "노멀"], ["윌", "하드"], ["스우", "익스트림"]]), [], catalog);
    expect(p.add.map((a) => a.title)).toEqual(["익스트림 스우", "하드 윌"]);
    expect(planSchedulerImport(ok([["스우", "익스트림"], ["스우", "노멀"]]), [], catalog).add.map((a) => a.title)).toEqual(["익스트림 스우"]);
  });
  it("an error result changes nothing", () => {
    const p = planSchedulerImport({ kind: "scheduler", status: "error", reason: "unsupported-layout" }, [e("e1", "하드 스우")], catalog);
    expect(p).toMatchObject({ keep: [], remove: [], add: [], notice: { kind: "error", reason: "unsupported-layout" } });
  });
  it("an empty list never deletes everything", () => {
    expect(planSchedulerImport(ok([]), [e("e1", "하드 스우")], catalog)).toMatchObject({ remove: [], add: [], notice: { kind: "error", reason: "panel-not-found" } });
  });
});

describe("restore instead of re-adding", () => {
  it("a boss deleted in the draft comes back with its own entry (keeps memo, party, minutes)", () => {
    const p = planSchedulerImport(ok([["스우", "하드"], ["윌", "하드"]]), [e("e1", "하드 스우", {}, true), e("e2", "하드 윌")], catalog);
    expect(p.restore).toEqual(["e1"]);
    expect(p.add).toEqual([]);
    expect(p.order).toEqual(["e1", "e2"]);
    expect(p.notice).toMatchObject({ kind: "ok", filled: 2 });
  });
  it("a deleted boss that is not recognized stays deleted; restoring respects the weekly limit", () => {
    const p = planSchedulerImport(ok([["윌", "하드"]]), [e("d1", "하드 스우", {}, true)], catalog);
    expect(p.restore).toEqual([]);
    const full = Array.from({ length: 12 }, (_, i) => e(`e${i}`, `하드 보스${i}`));
    const names = full.map((_x, i) => [`보스${i}`, "하드"] as [string, Difficulty]);
    const limited = planSchedulerImport(ok([...names, ["스우", "하드"]]), [...full, e("d1", "하드 스우", {}, true)], catalog);
    expect(limited.restore).toEqual([]);
    expect(limited.notice).toMatchObject({ skipped: 1 });
  });
});

describe("final order follows the screenshot rows", () => {
  it("kept entries move to the recognized positions, new ones land at theirs", () => {
    const p = planSchedulerImport(ok([["윌", "하드"], ["스우", "하드"], ["보스0", "하드"]]), [e("a", "하드 스우"), e("b", "하드 보스0")], catalog);
    expect(p.order).toEqual([0, "a", "b"]);
    expect(p.add.map((x) => x.title)).toEqual(["하드 윌"]);
  });
  it("a kept monthly boss that is not in the list stays at the end; removed ones are not in the order", () => {
    const p = planSchedulerImport(ok([["윌", "하드"], ["스우", "하드"]]), [e("mb", "하드 검은 마법사", { cycle: "monthly" }), e("a", "하드 스우"), e("x", "하드 보스1")], catalog);
    expect(p.order).toEqual([0, "a", "mb"]);
    expect(p.remove).toEqual(["x"]);
  });
});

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
