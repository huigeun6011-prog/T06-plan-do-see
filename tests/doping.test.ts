import { expect, it } from "vitest";
import { DOPING_LEVELS, dopingLevel, dopingTag, dopingStored, usesChampionCoin } from "../lib/doping";

it("the two higher names are exact; base, empty, null and legacy text all read as 쌀먹", () => {
  expect(dopingLevel("콜렉터")).toBe("콜렉터");
  expect(dopingLevel("풀도핑")).toBe("풀도핑");
  for (const t of ["base", "", null, undefined, "콜렉터 ", "full", "아무 글자"]) expect(dopingLevel(t)).toBe("쌀먹");
});

it("storing 쌀먹 writes the old default so no row needs a migration", () => {
  expect(dopingStored("쌀먹")).toBe("base");
  expect(dopingStored("콜렉터")).toBe("콜렉터");
  expect(dopingStored("풀도핑")).toBe("풀도핑");
  for (const l of DOPING_LEVELS) expect(dopingLevel(dopingStored(l))).toBe(l);
});

it("only 콜렉터 and 풀도핑 use the champion coin", () => {
  expect(DOPING_LEVELS.map(usesChampionCoin)).toEqual([false, true, true]);
});

it("the cell label mentions only 콜렉터 and 풀도핑", () => {
  expect(dopingTag("base")).toBe("");
  expect(dopingTag(null)).toBe("");
  expect(dopingTag("콜렉터")).toBe("콜렉터");
  expect(dopingTag("풀도핑")).toBe("풀도핑");
});
