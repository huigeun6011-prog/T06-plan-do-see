import { describe, expect, it } from "vitest";
import type { WeekRetroRow } from "../db/weekly-retro";
import { clampMinutes, decisionChanges, decisionRows, defaultChoices, drillOf, matchesRetroDrill, retroHref, rowStatus, weekNeighbors } from "../lib/ui/retro";

const row = (o: Partial<WeekRetroRow> = {}): WeekRetroRow => ({
  todoId: "t", entryId: "e1", characterId: "c", characterName: "A", title: "하드 스우", expectedMinutes: 15, actualMinutes: 17, diffMinutes: 2, status: "late",
  characterColor: null, isBoss: true, targetCount: 1, periodKind: "weekly", unitsDone: 1, unitsTarget: 1, done: true, late: true, blocked: false,
  registeredMinutes: 15, actualMinutesPerUnit: 17, exactMs: null, registrationDiffMinutes: 2, suggestedMinutes: 17, missReason: null, runReasons: [], canUpdateRegistration: true, ...o,
});

describe("drill and links", () => {
  it("accepts only the supported count and time evidence views", () => {
    expect(drillOf("late")).toBe("late");
    expect(drillOf("all")).toBe("all");
    expect(drillOf("time")).toBe("time");
    expect(drillOf("nope")).toBeNull();
    expect(drillOf(undefined)).toBeNull();
  });
  it("links keep the week and the list", () => {
    expect(retroHref("12")).toBe("/retro?week=12");
    expect(retroHref("12", "blocked")).toBe("/retro?week=12&show=blocked");
    expect(retroHref("12", "time")).toBe("/retro?week=12&show=time");
  });
  it("week neighbours: the list is newest first", () => {
    expect(weekNeighbors(["30", "20", "10"], "20")).toEqual({ prev: "10", next: "30" });
    expect(weekNeighbors(["30", "20", "10"], "30")).toEqual({ prev: "20", next: null });
    expect(weekNeighbors(["30", "20", "10"], "10")).toEqual({ prev: null, next: "20" });
    expect(weekNeighbors(["30"], "x")).toEqual({ prev: null, next: null });
  });
});

describe("rowStatus", () => {
  it("late, early and on time show expected → actual (diff); undone shows only the word", () => {
    expect(rowStatus(row())).toEqual({ label: "지연", text: "15 → 17 (+2)" });
    expect(rowStatus(row({ status: "early", actualMinutes: 12, diffMinutes: -3 }))).toEqual({ label: "빠름", text: "15 → 12 (−3)" });
    expect(rowStatus(row({ status: "on-time", actualMinutes: 15, diffMinutes: 0 }))).toEqual({ label: "정시", text: "15 → 15 (0)" });
    expect(rowStatus(row({ status: "undone", actualMinutes: null, diffMinutes: null }))).toEqual({ label: "미완료", text: "" });
    expect(rowStatus(row({ status: "untimed", actualMinutes: null, diffMinutes: null }))).toEqual({ label: "", text: "15" });
  });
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
  it("the default is to keep everything; the stepper starts at the suggested minutes", () => {
    const choices = defaultChoices(decisionRows(rows));
    expect(choices).toEqual({ a: { change: false, minutes: 17 }, f: { change: false, minutes: 12 } });
    expect(decisionChanges(choices)).toEqual([]); // skipping sends an empty list
  });
  it("확인 sends only the rows set to change, with the edited minutes", () => {
    const choices = defaultChoices(decisionRows(rows));
    choices.f = { change: true, minutes: 11 };
    expect(decisionChanges(choices)).toEqual([{ entryId: "f", minutes: 11 }]);
  });
  it("the stepper stays between 1 and 10000", () => {
    expect([clampMinutes(0), clampMinutes(-5), clampMinutes(12.4), clampMinutes(99999), clampMinutes(NaN)]).toEqual([1, 1, 12, 10000, 1]);
  });
});

it("filters chip evidence and excludes monthly rows from the time chip", () => {
  const delayedClear = row();
  expect(matchesRetroDrill(delayedClear, "all")).toBe(true);
  expect(matchesRetroDrill(delayedClear, "time")).toBe(true);
  const monthly = row({ periodKind: "monthly", late: false });
  expect(matchesRetroDrill(monthly, "all")).toBe(true);
  expect(matchesRetroDrill(monthly, "done")).toBe(true);
  expect(matchesRetroDrill(monthly, "time")).toBe(false);
  expect(matchesRetroDrill(delayedClear, "done")).toBe(true);
  expect(matchesRetroDrill(delayedClear, "blocked")).toBe(false);
  expect(matchesRetroDrill(delayedClear, "late")).toBe(true);
  expect(matchesRetroDrill(row({ done: false, late: false, blocked: true }), "blocked")).toBe(true);
});
