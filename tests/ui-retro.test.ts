import { describe, expect, it } from "vitest";
import type { WeekRetroRow } from "../db/weekly-retro";
import { DRILL_VALUES, chipText, clampMinutes, countUnfinished, decisionRows, faceLetters, faceSrc, filterGroups, groupCandidates, matchesRetroDrill, minutesTone, overlayChanges, overlayChoices, appliedCount, canRestore, exactText, pillTone, rowLine, isFaded, timeChipDetails, weekNeighbors } from "../lib/ui/retro";
import { RETRO_OVERLAY_TEXT } from "../lib/ui/retro-text";

const row = (o: Partial<WeekRetroRow> = {}): WeekRetroRow => ({
  todoId: "t", entryId: "e1", characterId: "c", characterName: "A", title: "하드 스우", expectedMinutes: 15, actualMinutes: 17, diffMinutes: 2, status: "late",
  entryVersionId: "v1",
  characterColor: null, isBoss: true, targetCount: 1, periodKind: "weekly", unitsDone: 1, unitsTarget: 1, done: true, late: true, blocked: false,
  registeredMinutes: 15, actualMinutesPerUnit: 17, exactMs: null, registrationDiffMinutes: 2, suggestedMinutes: 17, missReason: null, runReasons: [], canUpdateRegistration: true, ...o,
});

describe("the question after a week", () => {
  const rows = [
    row({ entryId: "a" }),
    row({ entryId: "b", registrationDiffMinutes: 0, diffMinutes: 1, status: "on-time" }),
    row({ entryId: "c", canUpdateRegistration: false }),
    row({ entryId: "d", registrationDiffMinutes: null, status: "untimed" }),
    row({ entryId: "e", actualMinutesPerUnit: null }),
    row({ entryId: "f", entryVersionId: "v2", registrationDiffMinutes: -3, actualMinutesPerUnit: 12, status: "early" }),
    row({ entryId: "g", entryVersionId: null }),
  ];
  it("only bosses with a difference and an updatable registration are asked about", () => {
    expect(decisionRows(rows).map((r) => r.entryId)).toEqual(["a", "f"]);
  });
  it("every unit starts applied at the recommendation; only changed, applied units are sent", () => {
    const candidates = decisionRows(rows);
    const choices = overlayChoices(candidates);
    expect(choices).toEqual({ a: { on: true, minutes: 17, base: 15, recommended: 17 }, f: { on: true, minutes: 12, base: 15, recommended: 12 } });
    expect(overlayChanges(choices, candidates)).toEqual([{ entryId: "a", entryVersionId: "v1", minutes: 17 }, { entryId: "f", entryVersionId: "v2", minutes: 12 }]);
    expect(appliedCount(choices, ["a", "f"])).toBe(2);
    choices.a = { ...choices.a, on: false };
    choices.f = { ...choices.f, minutes: 11 };
    expect(overlayChanges(choices, candidates)).toEqual([{ entryId: "f", entryVersionId: "v2", minutes: 11 }]);
    choices.f = { ...choices.f, minutes: 15 }; // back to the registered value: unchanged, not sent
    expect(overlayChanges(choices, candidates)).toEqual([]);
    expect(appliedCount(choices, ["a", "f"])).toBe(0);
  });
  it("restoring is only offered when the value differs from the recommendation", () => {
    expect(canRestore({ on: true, minutes: 17, base: 15, recommended: 17 })).toBe(false);
    expect(canRestore({ on: true, minutes: 18, base: 15, recommended: 17 })).toBe(true);
  });
  it("exact time text and pill tone", () => {
    expect(exactText(1038700)).toBe("17:18.7");
    expect(exactText(583600)).toBe("09:43.6");
    expect(exactText(3725500)).toBe("62:05.5");
    expect(exactText(0)).toBe("00:00.0");
    expect(exactText(59960)).toBe("01:00.0"); // rounds up across the minute
    expect(pillTone(1038700, 16)).toBe("late"); // 17:18.7 > 16:00
    expect(pillTone(763700, 15)).toBe("ok");
    expect(pillTone(1000, null)).toBe("ok");
  });
  it("the stepper stays between 1 and 10000", () => {
    expect([clampMinutes(0), clampMinutes(-5), clampMinutes(12.4), clampMinutes(99999), clampMinutes(NaN)]).toEqual([1, 1, 12, 10000, 1]);
  });
});

it("keeps the other chip filters independent of timing status", () => {
  const delayedClear = row();
  expect(matchesRetroDrill(delayedClear, "all")).toBe(true);
  const monthly = row({ periodKind: "monthly", late: false });
  expect(matchesRetroDrill(monthly, "all")).toBe(true);
  expect(matchesRetroDrill(monthly, "done")).toBe(true);
  expect(matchesRetroDrill(monthly, "late")).toBe(false);
  expect(matchesRetroDrill(delayedClear, "done")).toBe(true);
  expect(matchesRetroDrill(delayedClear, "blocked")).toBe(false);
  expect(matchesRetroDrill(delayedClear, "late")).toBe(true);
  expect(matchesRetroDrill(row({ done: false, late: false, blocked: true }), "blocked")).toBe(true);
});

it.each(["weekly", "monthly"] as const)("shows %s timing differences and incomplete rows in the time drill", (periodKind) => {
  const evidence = [
    row({ todoId: "late", periodKind }),
    row({ todoId: "early", periodKind, status: "early", diffMinutes: -2, late: false }),
    row({ todoId: "on-time", periodKind, status: "on-time", diffMinutes: 0, late: false }),
    row({ todoId: "untimed", periodKind, status: "untimed", actualMinutes: null, diffMinutes: null, late: false }),
    row({ todoId: "partial", periodKind, unitsTarget: 2, status: "undone", diffMinutes: null, late: false, done: false }),
    row({ todoId: "missed", periodKind, unitsDone: 0, status: "undone", actualMinutes: null, diffMinutes: null, late: false, done: false, blocked: true }),
  ];
  const groups = [{ characterId: "c", characterName: "A", characterColor: null, jobKey: null, rows: evidence }];
  expect(filterGroups(groups, "time").flatMap((group) => group.rows.map((item) => item.todoId)))
    .toEqual(["late", "early", "partial", "missed"]);
  expect(countUnfinished(groups)).toBe(2);
});

describe("overlay text and filters", () => {
  it("tones: slower red, faster blue, equal none", () => {
    expect([minutesTone(4), minutesTone(-2), minutesTone(0), minutesTone(null)]).toEqual(["late", "fast", "", ""]);
  });
  it("row lines under a tile", () => {
    expect(rowLine(row())).toEqual({ text: "+2분", tone: "late" });
    expect(rowLine(row({ status: "early", diffMinutes: -3 }))).toEqual({ text: "−3분", tone: "fast" });
    expect(rowLine(row({ status: "on-time" }))).toEqual({ text: "완료", tone: "" });
    expect(rowLine(row({ status: "undone", blocked: false }))).toEqual({ text: "막힘", tone: "blocked" });
  });
  it("a counter shows done/target under its pie; blocked only when the row is blocked", () => {
    expect(rowLine({ ...row({ status: "undone", blocked: false }), unitsDone: 3, unitsTarget: 7 })).toEqual({ text: "3/7", tone: "" });
    expect(rowLine({ ...row({ status: "undone", blocked: true }), unitsDone: 3, unitsTarget: 7 })).toEqual({ text: "3/7", tone: "blocked" });
    expect(rowLine({ ...row({ status: "on-time" }), unitsDone: 7, unitsTarget: 7 })).toEqual({ text: "7/7", tone: "" });
  });
  it.each(["weekly", "monthly"] as const)("adds the signed difference to a completed %s counter only in the time drill", (periodKind) => {
    const late = row({ periodKind, unitsDone: 7, unitsTarget: 7 });
    const early = { ...late, status: "early" as const, diffMinutes: -3 };
    expect(rowLine(late)).toEqual({ text: "7/7", tone: "" });
    expect(rowLine(late, "time")).toEqual({ text: "7/7 +2분", tone: "late" });
    expect(rowLine(early, "time")).toEqual({ text: "7/7 −3분", tone: "fast" });
    expect(rowLine({ ...late, unitsDone: 3, diffMinutes: null, blocked: true }, "time")).toEqual({ text: "3/7", tone: "blocked" });
  });
  it("monthly rows say 막힘 only at a month-end miss", () => {
    expect(rowLine(row({ periodKind: "monthly", late: false }))).toEqual({ text: "+2분", tone: "late" });
    expect(rowLine(row({ periodKind: "monthly", status: "undone", done: false, blocked: true }))).toEqual({ text: "막힘", tone: "blocked" });
    expect(rowLine(row({ periodKind: "monthly", status: "undone", done: false, blocked: false }))).toEqual({ text: "", tone: "" });
    expect(rowLine(row({ periodKind: "monthly", status: "untimed", done: true }))).toEqual({ text: "완료", tone: "" });
  });
  it("only finished, on-plan rows fade", () => {
    expect(isFaded(row({ status: "on-time", done: true }))).toBe(true);
    expect(isFaded(row({ status: "untimed", done: true }))).toBe(true);
    expect(isFaded(row({ status: "late", done: true }))).toBe(false);
    expect(isFaded(row({ status: "early", done: true }))).toBe(false);
    expect(isFaded(row({ status: "undone", done: false }))).toBe(false);
    expect(isFaded({ ...row({ status: "undone", done: false }), unitsDone: 3, unitsTarget: 7 })).toBe(false);
    expect(isFaded({ ...row({ status: "on-time", done: true }), unitsDone: 7, unitsTarget: 7 })).toBe(true);
  });
  it("orders the chips and displays counts and the signed time difference", () => {
    const chips = { all: 9, done: 7, late: 3, blocked: 1, time: 5 };
    expect(DRILL_VALUES.map((key) => RETRO_OVERLAY_TEXT.chips[key]))
      .toEqual(["계획", "완료", "막힘", "지연", "예상→실제"]);
    expect(DRILL_VALUES.map((key) => chipText(chips, key, 2)))
      .toEqual(["9건", "7건", "1건", "3건", "+5분 / 2건"]);
    expect(chipText({ ...chips, time: 0 }, "time", 1)).toBe("0분 / 1건");
    expect(chipText({ ...chips, time: -3 }, "time", 0)).toBe("−3분 / 0건");
  });
  it("uses only comparable rows, including on-time rows, for the time chip totals", () => {
    const groups = [{ characterId: "c", characterName: "A", characterColor: null, jobKey: null, rows: [
      row(),
      row({ periodKind: "monthly", unitsDone: 2, unitsTarget: 2, expectedMinutes: 20, actualMinutes: 18, diffMinutes: -2 }),
      row({ expectedMinutes: 8, actualMinutes: 8, diffMinutes: 0 }),
      row({ status: "untimed", actualMinutes: null, diffMinutes: null }),
      row({ status: "undone", unitsDone: 1, unitsTarget: 2, expectedMinutes: 20, actualMinutes: 5, diffMinutes: null }),
      row({ status: "untimed", expectedMinutes: null, diffMinutes: null }),
    ] }];
    expect(timeChipDetails(groups)).toBe("예상 43분 → 실제 43분");
  });
  it("a chip hides rows and then empty groups", () => {
    const g = (id: string, rows: WeekRetroRow[]) => ({ characterId: id, characterName: id, characterColor: null, jobKey: null, rows });
    const groups = [g("x", [row({ todoId: "1" }), row({ todoId: "2", late: false })]), g("y", [row({ todoId: "3", late: false })])];
    expect(filterGroups(groups, "late").map((x) => [x.characterId, x.rows.map((r) => r.todoId)])).toEqual([["x", ["1"]]]);
    expect(filterGroups(groups, "all")).toHaveLength(2);
  });
  it("candidates group by character; portrait helpers", () => {
    expect(groupCandidates([row({ entryId: "1", characterId: "c1" }), row({ entryId: "2", characterId: "c2" }), row({ entryId: "3", characterId: "c1" })]).map((x) => x.rows.map((r) => r.entryId))).toEqual([["1", "3"], ["2"]]);
    expect(faceSrc("hero")).toBe("/maple/job-faces/hero.webp");
    expect(faceSrc(null)).toBeNull();
    expect(faceLetters("렌이")).toBe("렌이");
    expect(faceLetters("세렌디피티")).toBe("세렌");
    expect(faceLetters(null)).toBe("");
  });
});

it("week neighbours: the list is newest first, previous is the older week", () => {
  expect(weekNeighbors(["30", "20", "10"], "20")).toEqual({ prev: "10", next: "30" });
  expect(weekNeighbors(["30", "20", "10"], "30")).toEqual({ prev: "20", next: null });
  expect(weekNeighbors(["30", "20", "10"], "10")).toEqual({ prev: null, next: "20" });
  expect(weekNeighbors(["30"], "x")).toEqual({ prev: null, next: null });
});
