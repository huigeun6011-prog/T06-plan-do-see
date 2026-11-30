import { describe, expect, it } from "vitest";
import { formatMinutes, hasAnyTodos, parseMinutesInput } from "../lib/ui/week-ui";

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

describe("parseMinutesInput", () => {
  it("accepts digits, empty means null", () => {
    expect(parseMinutesInput("12")).toEqual({ ok: true, value: 12 });
    expect(parseMinutesInput(" 0 ")).toEqual({ ok: true, value: 0 });
    expect(parseMinutesInput("")).toEqual({ ok: true, value: null });
    expect(parseMinutesInput("10000")).toEqual({ ok: true, value: 10000 });
  });
  it.each(["10001", "-1", "1.5", "abc", "1e3", "999999", "1 2"])("rejects %j", (t) => {
    expect(parseMinutesInput(t)).toEqual({ ok: false });
  });
});
