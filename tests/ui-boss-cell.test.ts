import { describe, expect, it } from "vitest";
import { cellLetters, defaultCharacterColor, difficultyKey } from "../lib/ui/boss-cell";

describe("difficultyKey", () => {
  it.each([["이지 자쿰", "E"], ["노멀 자쿰", "N"], ["하드 자쿰", "H"], ["카오스 자쿰", "C"], ["익스트림 자쿰", "X"], ["자쿰", null]])("%s", (t, k) => expect(difficultyKey(t)).toBe(k));
});

it("default colors step through the palette and repeat after 24 positions", () => {
  const colors = Array.from({ length: 24 }, (_, position) => defaultCharacterColor(position));
  expect(colors.slice(0, 4)).toEqual(["#f0c0bc", "#b6eeb4", "#c5cbea", "#f0bcd4"]);
  expect(new Set(colors).size).toBe(24);
  expect(defaultCharacterColor(24)).toBe(colors[0]);
  expect(defaultCharacterColor(-1)).toBe(colors[23]);
});

it("cellLetters: two characters, one for a one-character name, trims", () => {
  expect(cellLetters("미션 1")).toBe("미션");
  expect(cellLetters("  a")).toBe("a");
  expect(cellLetters("")).toBe("");
});
