import { expect, it } from "vitest";
import { CHARACTER_COLORS } from "../lib/character-colors";
import { CHARACTER_COLOR_NAMES } from "../lib/ui/character-color-names";

it("has one unique name per tone", () => {
  expect(CHARACTER_COLOR_NAMES).toHaveLength(10);
  expect(CHARACTER_COLOR_NAMES).toHaveLength(CHARACTER_COLORS.length);
  expect(new Set(CHARACTER_COLOR_NAMES).size).toBe(10);
});
