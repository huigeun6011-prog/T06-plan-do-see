import { describe, expect, it } from "vitest";
import type { WeekRetroRow } from "../db/weekly-retro";
import { chipText, clampMinutes, decisionRows, faceLetters, faceSrc, filterGroups, groupCandidates, matchesRetroDrill, minutesTone, overlayChanges, overlayChoices, previousText, rowLine } from "../lib/ui/retro";

const row = (o: Partial<WeekRetroRow> = {}): WeekRetroRow => ({
  todoId: "t", entryId: "e1", characterId: "c", characterName: "A", title: "하드 스우", expectedMinutes: 15, actualMinutes: 17, diffMinutes: 2, status: "late",
  characterColor: null, isBoss: true, targetCount: 1, previous: null, done: true, late: true, blocked: false,
  registeredMinutes: 15, actualMinutesPerUnit: 17, registrationDiffMinutes: 2, suggestedMinutes: 17, missReason: null, runReasons: [], canUpdateRegistration: true, ...o,
});

describe("the question after a week", () => {
  const rows = [
    row({ entryId: "a" }),
    row({ entryId: "b", registrationDiffMinutes: 0, diffMinutes: 1, status: "on-time" }),
    row({ entryId: "c", canUpdateRegistration: false }),
    row({ entryId: "d", registrationDiffMinutes: null, status: "untimed" }),
    row({ entryId: "e", actualMinutesPerUnit: null }),
    row({ entryId: "f", registrationDiffMinutes: -3, actualMinutesPerUnit: 12, status: "early" }),
  ];
  it("only bosses with a difference and an updatable registration are asked about", () => {
    expect(decisionRows(rows).map((r) => r.entryId)).toEqual(["a", "f"]);
  });
  it("every row starts checked at last week's actual minutes; only checked rows are sent", () => {
    const choices = overlayChoices(decisionRows(rows));
    expect(choices).toEqual({ a: { on: true, minutes: 17 }, f: { on: true, minutes: 12 } });
    expect(overlayChanges(choices)).toEqual([{ entryId: "a", minutes: 17 }, { entryId: "f", minutes: 12 }]);
    choices.a = { on: false, minutes: 17 };
    choices.f = { on: true, minutes: 11 };
    expect(overlayChanges(choices)).toEqual([{ entryId: "f", minutes: 11 }]);
    expect(overlayChanges({ a: { on: false, minutes: 3 } })).toEqual([]); // nothing checked = same as skipping
  });
  it("the stepper stays between 1 and 10000", () => {
    expect([clampMinutes(0), clampMinutes(-5), clampMinutes(12.4), clampMinutes(99999), clampMinutes(NaN)]).toEqual([1, 1, 12, 10000, 1]);
  });
});

it("filters chip evidence from the same rows, with time using the entire list", () => {
  const delayedClear = row();
  expect(matchesRetroDrill(delayedClear, "all")).toBe(true);
  expect(matchesRetroDrill(delayedClear, "time")).toBe(true);
  expect(matchesRetroDrill(delayedClear, "done")).toBe(true);
  expect(matchesRetroDrill(delayedClear, "blocked")).toBe(false);
  expect(matchesRetroDrill(delayedClear, "late")).toBe(true);
  expect(matchesRetroDrill(row({ done: false, late: false, blocked: true }), "blocked")).toBe(true);
});

describe("overlay text and filters", () => {
  it("tones: slower red, faster blue, equal none", () => {
    expect([minutesTone(4), minutesTone(-2), minutesTone(0), minutesTone(null)]).toEqual(["late", "fast", "", ""]);
  });
  it("row lines are short because tiles have no names", () => {
    expect(rowLine(row())).toEqual({ text: "+2분", tone: "late" });
    expect(rowLine(row({ status: "early", diffMinutes: -3 }))).toEqual({ text: "−3분", tone: "fast" });
    expect(rowLine(row({ status: "on-time", actualMinutes: 30 }))).toEqual({ text: "30분", tone: "" });
    expect(rowLine(row({ status: "untimed", actualMinutes: null }))).toEqual({ text: "완료", tone: "" });
    expect(rowLine(row({ status: "undone", blocked: true, actualMinutes: null }))).toEqual({ text: "막힘", tone: "blocked" });
    expect(rowLine(row({ status: "undone", blocked: false }))).toEqual({ text: "미완료", tone: "" });
  });
  it("previous week text", () => {
    expect(previousText(null)).toBe("전주 —");
    expect(previousText({ status: "late", actualMinutes: 20, diffMinutes: 6 })).toBe("전주 +6분");
    expect(previousText({ status: "on-time", actualMinutes: 31, diffMinutes: 0 })).toBe("전주 31분");
    expect(previousText({ status: "undone", actualMinutes: null, diffMinutes: null })).toBe("전주 미완료");
  });
  it("chips: the time chip is signed", () => {
    const chips = { all: 9, done: 6, late: 2, blocked: 1, time: 12 };
    expect([chipText(chips, "all"), chipText(chips, "time"), chipText({ ...chips, time: -3 }, "time")]).toEqual(["9", "+12", "−3"]);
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
