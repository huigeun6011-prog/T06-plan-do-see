import { describe, expect, it } from "vitest";
import { cycleCount, unitsToSend, wedgePoints, wedgeStates } from "../lib/ui/pizza";

describe("pizza", () => {
  it("states: earlier days strong, today light, rest empty", () => expect(wedgeStates(5, 2, 1)).toEqual(["locked", "locked", "today", "empty", "empty"]));
  it("click cycle returns to the floor", () => {
    expect(cycleCount(0, 0, 3)).toBe(1);
    expect(cycleCount(0, 3, 3)).toBe(0);
    expect(cycleCount(2, 2, 6)).toBe(3);
    expect(cycleCount(2, 6, 6)).toBe(2);
  });
  it("units sent = count minus floor", () => {
    expect(unitsToSend(2, 5)).toBe(3);
    expect(unitsToSend(2, 2)).toBe(0);
  });
  it("wedges start at 12 o'clock and follow the square", () => {
    expect(wedgePoints(0, 4, 50)).toBe("25,25 25,0 50,0 50,25".replace("25,0 50,0 50,25", "25,0 50,0 50,25"));
    expect(wedgePoints(3, 4, 50).split(" ")[1]).toBe("0,25");
    expect(wedgePoints(0, 2, 50).split(" ").length).toBeGreaterThan(4);
  });
});
