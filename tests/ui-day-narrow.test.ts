import { describe, expect, it } from "vitest";
import { activePins, candidateCharacters, narrowByCharacter, runsForRecommendation, pinAria, samePins, setPin, tapListPin } from "../lib/ui/day-narrow";

describe("day-narrow", () => {
  it("a list tap pins a boss and picks it; a second tap removes both", () => {
    const on = tapListPin({ b: "last" }, {}, "a", 2);
    expect(on).toEqual({ pins: { b: "last", a: "any" }, picks: { a: 2 } });
    expect(tapListPin(on.pins, on.picks, "a", 2)).toEqual({ pins: { b: "last" }, picks: {} });
  });
  it("a recommended partial pick becomes required with all remaining units", () => {
    expect(tapListPin({}, { a: 1 }, "a", 3)).toEqual({ pins: { a: "any" }, picks: { a: 3 } });
  });
  it("setPin moves a pin to first or last", () => {
    expect(setPin({ a: "any" }, { a: 1 }, "a", "first", 1)).toEqual({ pins: { a: "first" }, picks: { a: 1 } });
  });
  it("drops pins that are not pinnable and compares pins", () => {
    expect(activePins({ a: "any", x: "first" }, new Set(["a"]))).toEqual({ a: "any" });
    expect(samePins({ a: "any" }, { a: "any" })).toBe(true);
    expect(samePins({ a: "any" }, { a: "first" })).toBe(false);
  });
  it("narrows by character, null keeps all", () => {
    const runs = [{ characterId: "c1" }, { characterId: "c2" }, { characterId: "c1" }];
    expect(narrowByCharacter(runs, null)).toHaveLength(3);
    expect(narrowByCharacter(runs, "c1")).toHaveLength(2);
    expect(candidateCharacters(runs)).toEqual(["c1", "c2"]);
  });
  it("labels pins in Korean", () => {
    expect(pinAria("스우", "first")).toBe("스우, 먼저 하기");
    expect(pinAria("스우", undefined)).toBe("스우, 고정 안 함");
  });
});

describe("runsForRecommendation", () => {
  const rs = [{ characterId: "c1", todoId: "a" }, { characterId: "c1", todoId: "b" }, { characterId: "c2", todoId: "x" }, { characterId: "c2", todoId: "y" }];
  it("keeps everything without a selected character", () => {
    expect(runsForRecommendation(rs, null, { x: "any" })).toHaveLength(4);
  });
  it("plans only the selected character, plus pins of other characters", () => {
    expect(runsForRecommendation(rs, "c1", {}).map((r) => r.todoId)).toEqual(["a", "b"]);
    expect(runsForRecommendation(rs, "c1", { y: "last" }).map((r) => r.todoId)).toEqual(["a", "b", "y"]);
  });
});
