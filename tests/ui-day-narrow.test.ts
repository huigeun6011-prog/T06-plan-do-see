import { describe, expect, it } from "vitest";
import { activePins, candidateCharacters, cyclePin, executionNo, narrowByCharacter, pinAria, placePins } from "../lib/ui/day-narrow";

describe("day-narrow", () => {
  it("cycles a pin off -> must -> first -> last -> off", () => {
    let p = cyclePin({}, "a");
    expect(p).toEqual({ a: "any" });
    p = cyclePin(p, "a"); expect(p).toEqual({ a: "first" });
    p = cyclePin(p, "a"); expect(p).toEqual({ a: "last" });
    expect(cyclePin(p, "a")).toEqual({});
  });
  it("keeps other pins when cycling one", () => {
    expect(cyclePin({ b: "last" }, "a")).toEqual({ b: "last", a: "any" });
  });
  it("drops pins of ids that are no longer candidates", () => {
    expect(activePins({ a: "any", x: "first" }, new Set(["a"]))).toEqual({ a: "any" });
  });
  it("narrows by character, null keeps all", () => {
    const runs = [{ characterId: "c1" }, { characterId: "c2" }, { characterId: "c1" }];
    expect(narrowByCharacter(runs, null)).toHaveLength(3);
    expect(narrowByCharacter(runs, "c1")).toHaveLength(2);
    expect(candidateCharacters(runs)).toEqual(["c1", "c2"]);
  });
  it("places first pins at the front and last pins at the back", () => {
    expect(placePins(["a", "b", "c", "d"], { c: "first", a: "last", b: "any" })).toEqual(["c", "b", "d", "a"]);
  });
  it("numbers by order and labels pins in Korean", () => {
    expect(executionNo(["a", "b"], "b")).toBe(2);
    expect(executionNo(["a"], "z")).toBeUndefined();
    expect(pinAria("스우", "first")).toBe("스우, 먼저 하기");
    expect(pinAria("스우", undefined)).toBe("스우, 고정 안 함");
  });
});
