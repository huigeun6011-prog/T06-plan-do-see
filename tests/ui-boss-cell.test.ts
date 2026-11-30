import { describe, expect, it } from "vitest";
import { defaultCharacterColor, difficultyKey } from "../lib/ui/boss-cell";

describe("difficultyKey", () => {
  it.each([["이지 자쿰", "E"], ["노멀 자쿰", "N"], ["하드 자쿰", "H"], ["카오스 자쿰", "C"], ["익스트림 자쿰", "X"], ["자쿰", null]])("%s", (t, k) => expect(difficultyKey(t)).toBe(k));
});

it("default colors repeat by position", () => expect(defaultCharacterColor(10)).toBe(defaultCharacterColor(0)));
