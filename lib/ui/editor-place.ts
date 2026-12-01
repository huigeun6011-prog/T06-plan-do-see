// Floating editor panel: width in ONE place (tune here), and where it goes relative to the selected cell's row.
export const EDITOR_WIDTH = 320;
export const EDITOR_MARGIN = 12; // keep this far from the viewport edges
export const EDITOR_GAP = 10; // distance between the row and the panel (room for the tail)
export const TAIL_INSET = 18; // the tail stays this far from the panel's corners

export type Place = { width: number; left: number; flip: boolean; tailX: number };

// All numbers are viewport coordinates. cell = the selected cell's whole slot (image + text under it); panelH = measured panel height.
export function placeEditor(a: {
  cell: { left: number; width: number; top: number; bottom: number };
  panelH: number; vw: number; vh: number;
}): Place {
  const width = Math.min(EDITOR_WIDTH, a.vw - 2 * EDITOR_MARGIN);
  const cx = a.cell.left + a.cell.width / 2;
  const left = Math.max(EDITOR_MARGIN, Math.min(cx - width / 2, a.vw - EDITOR_MARGIN - width));
  const fitsBelow = a.cell.bottom + EDITOR_GAP + a.panelH <= a.vh - EDITOR_MARGIN;
  const fitsAbove = a.cell.top - EDITOR_GAP - a.panelH >= EDITOR_MARGIN;
  const flip = !fitsBelow && fitsAbove; // flip only when it helps; otherwise stay below and let the page scroll
  const tailX = Math.max(TAIL_INSET, Math.min(cx - left, width - TAIL_INSET));
  return { width, left, flip, tailX };
}
