import { expect, it } from "vitest";
import { CHARACTER_COLORS } from "../lib/character-colors";
import { CHARACTER_COLOR_NAMES } from "../lib/ui/character-color-names";

it("has 24 unique lowercase hex colors and one unique name per tone", () => {
  expect(CHARACTER_COLORS).toHaveLength(24);
  expect(CHARACTER_COLOR_NAMES).toHaveLength(CHARACTER_COLORS.length);
  expect(new Set(CHARACTER_COLORS).size).toBe(24);
  expect(new Set(CHARACTER_COLOR_NAMES).size).toBe(24);
  for (const color of CHARACTER_COLORS) {
    expect(color).toMatch(/^#[0-9a-f]{6}$/);
  }
});

it("still accepts all ten original character colors", () => {
  expect(CHARACTER_COLORS).toEqual(expect.arrayContaining([
    "#b5e0c8", "#f6bfcb", "#bcd6f4", "#f7df9c", "#d3c6f2",
    "#f8c9b0", "#b3e2e0", "#eec1e0", "#d5e6a8", "#c5cbea",
  ]));
});
