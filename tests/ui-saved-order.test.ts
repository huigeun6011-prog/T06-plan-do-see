import { describe, expect, it } from "vitest";
import { createRequestTokens } from "../lib/ui/request-token";
import { orderBySaved } from "../lib/ui/week-ui";

describe("orderBySaved", () => {
  const rank = new Map([["m", 0], ["a", 1], ["b", 2]]);
  const id = (t: { id: string | null }) => t.id;
  it("a monthly boss sits where it was saved, not after the weekly ones", () => {
    expect(orderBySaved([{ id: "a" }, { id: "b" }, { id: "m" }], id, rank).map(id)).toEqual(["m", "a", "b"]);
  });
  it("unknown entries keep their relative order at the end", () => {
    expect(orderBySaved([{ id: "x" }, { id: "b" }, { id: null }, { id: "a" }], id, rank).map(id)).toEqual(["a", "b", "x", null]);
  });
});

describe("request tokens", () => {
  it("only the latest request is current; a cancel discards the pending one", () => {
    const t = createRequestTokens();
    const first = t.begin();
    expect(t.isCurrent(first)).toBe(true);
    const second = t.begin();
    expect(t.isCurrent(first)).toBe(false);
    expect(t.isCurrent(second)).toBe(true);
    t.cancel();
    expect(t.isCurrent(second)).toBe(false);
  });
});
