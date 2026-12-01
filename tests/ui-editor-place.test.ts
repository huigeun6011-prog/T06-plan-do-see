import { describe, expect, it } from "vitest";
import { EDITOR_WIDTH, placeEditor } from "../lib/ui/editor-place";

const base = { cell: { left: 300, width: 72 }, row: { top: 200, bottom: 290 }, panelH: 80, vw: 1280, vh: 800 };

describe("placeEditor", () => {
  it("sits below the row, centered on the cell, tail on the cell", () => {
    const p = placeEditor(base);
    expect(p.flip).toBe(false);
    expect(p.width).toBe(EDITOR_WIDTH);
    expect(p.left).toBe(12); // centered would be negative: clamped to the margin
    expect(p.tailX).toBe(336 - 12);
  });
  it("flips above when it would run off the bottom and fits above", () => {
    expect(placeEditor({ ...base, row: { top: 600, bottom: 700 } }).flip).toBe(true);
  });
  it("stays below when it fits neither way", () => {
    expect(placeEditor({ ...base, row: { top: 50, bottom: 120 }, vh: 150 }).flip).toBe(false);
  });
  it("clamps to the right edge and to a narrow viewport", () => {
    const r = placeEditor({ ...base, cell: { left: 1200, width: 72 } });
    expect(r.left + r.width).toBe(1280 - 12);
    expect(r.tailX).toBe(1236 - r.left);
    expect(placeEditor({ ...base, vw: 500 }).width).toBe(476);
  });
});
