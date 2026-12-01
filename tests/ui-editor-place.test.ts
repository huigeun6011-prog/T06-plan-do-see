import { describe, expect, it } from "vitest";
import { EDITOR_WIDTH, placeEditor } from "../lib/ui/editor-place";

const base = { cell: { left: 300, width: 72, top: 200, bottom: 290 }, panelH: 80, vw: 1280, vh: 800 };

describe("placeEditor", () => {
  it("sits below the row, centered on the cell, tail on the cell", () => {
    const p = placeEditor(base);
    expect(p.flip).toBe(false);
    expect(p.width).toBe(EDITOR_WIDTH);
    expect(p.left).toBe(176); // centered on the cell
    expect(p.tailX).toBe(160);
  });
  it("flips above when it would run off the bottom and fits above", () => {
    expect(placeEditor({ ...base, cell: { ...base.cell, top: 600, bottom: 700 } }).flip).toBe(true);
  });
  it("stays below when it fits neither way", () => {
    expect(placeEditor({ ...base, cell: { ...base.cell, top: 50, bottom: 120 }, vh: 150 }).flip).toBe(false);
  });
  it("clamps to the right edge and to a narrow viewport", () => {
    const r = placeEditor({ ...base, cell: { ...base.cell, left: 1200 } });
    expect(r.left + r.width).toBe(1280 - 12);
    expect(r.tailX).toBe(1236 - r.left);
    expect(placeEditor({ ...base, vw: 300 }).width).toBe(276);
  });
});
