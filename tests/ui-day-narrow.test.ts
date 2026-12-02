import { describe, expect, it } from "vitest";
import { activePins, candidateCharacters, cyclePin, narrowByCharacter, pinAria, samePins } from "../lib/ui/day-narrow";

describe("day-narrow", () => {
  it("cycles a pin off -> any -> first -> last -> off, keeping other pins", () => {
    let p = cyclePin({ b: "last" }, "a");
    expect(p).toEqual({ b: "last", a: "any" });
    p = cyclePin(p, "a"); expect(p.a).toBe("first");
    p = cyclePin(p, "a"); expect(p.a).toBe("last");
    expect(cyclePin(p, "a")).toEqual({ b: "last" });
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
