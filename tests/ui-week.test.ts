import { describe, expect, it } from "vitest";
import { formatMinutes, hasAnyTodos } from "../lib/ui/week-ui";

describe("formatMinutes", () => {
  it.each([[37, "37분"], [60, "1시간"], [80, "1시간 20분"], [120, "2시간"], [0, "0분"], [-5, "0분"], [NaN, "0분"], [59, "59분"]])("%s", (n, s) => {
    expect(formatMinutes(n)).toBe(s);
  });
});

describe("empty week", () => {
  const t = (is_done: boolean) => ({ is_done });
  it("detects an empty week", () => {
    expect(hasAnyTodos([{ groups: [] }, { groups: [{ bosses: [], missions: [], others: [] }] }])).toBe(false);
    expect(hasAnyTodos([{ groups: [{ bosses: [t(true)], missions: [], others: [] }] }])).toBe(true);
  });
});

