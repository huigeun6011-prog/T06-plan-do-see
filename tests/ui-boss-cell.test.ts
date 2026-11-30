import { describe, expect, it } from "vitest";
import { bossImageFile, defaultCharacterColor, difficultyKey, formatEok, parseIconIndex } from "../lib/ui/boss-cell";

const index = parseIconIndex("﻿id,name,file\r\n1,자쿰,1.png\r\n4,피에르,4.png\r\n");

describe("boss image lookup", () => {
  it("strips the BOM and the difficulty word", () => {
    expect(bossImageFile(index, "카오스 자쿰")).toBe("1.png");
    expect(bossImageFile(index, "하드 피에르")).toBe("4.png");
  });
  it("returns null without a match", () => {
    expect(bossImageFile(index, "노멀 없는보스")).toBeNull();
    expect(bossImageFile(index, "toString")).toBeNull();
  });
});

describe("difficultyKey", () => {
  it.each([["이지 자쿰", "E"], ["노멀 자쿰", "N"], ["하드 자쿰", "H"], ["카오스 자쿰", "C"], ["익스트림 자쿰", "X"], ["자쿰", null]])("%s", (t, k) => expect(difficultyKey(t)).toBe(k));
});

describe("formatEok", () => {
  it.each([[0, "0"], [999_999, "0"], [48_333_333, "0.48"], [480_000_000, "4.80"], [239_999_999, "2.39"], [10_000_000_000, "100.00"]])("%s", (n, s) => expect(formatEok(n)).toBe(s));
  it("splits a price by party before cutting", () => expect(formatEok(Math.floor(1_450_000_000 / 3))).toBe("4.83"));
});

it("default colors repeat by position", () => expect(defaultCharacterColor(10)).toBe(defaultCharacterColor(0)));
