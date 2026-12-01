import type { RGBA } from "./scheduler-pixels";

export const SCREEN_WIDTH = 1920;
export const SCREEN_HEIGHT = 1080;

export function supportsSchedulerSize({ width, height }: { width: number; height: number }) {
  // Cap the decoded bitmap. The detector itself does not depend on the screen aspect ratio.
  return width >= 1600 && height >= 900 && width <= 3840 && height <= 2160;
}

type Row = { left: number; y: number; height: number; cleared: boolean; hasPortraitGutter: boolean };

// Flat interior colors of the scheduler row, excluding the beveled edges.
const NORMAL_FILL = 0xd1d4d6;
const CLEARED_FILL = 0x7a818a;
const MIN_FILL_HEIGHT = 28;
const MAX_FILL_HEIGHT = 102;
const WIDTH_PER_FILL_HEIGHT = 11.45;
const PITCH_PER_FILL_HEIGHT = 1.27;

export function locateSchedulerRows({ width, height, data }: RGBA): Row[] {
  const candidates = new Map<number, Row>();
  const stride = 4 * width;
  const color = (i: number) => (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];

  // Sample columns to find uninterrupted row fill in the narrow gutter left of the portrait.
  // Measure each row independently so fractional UI scales do not accumulate rounding errors.
  for (let x = 4; x < width; x += 4) {
    for (let top = 0; top < height;) {
      const start = top;
      const fill = color(top * stride + x * 4);
      top++;
      if (fill !== NORMAL_FILL && fill !== CLEARED_FILL) continue;
      while (top < height && color(top * stride + x * 4) === fill) top++;
      const heightOfFill = top - start;
      if (heightOfFill < MIN_FILL_HEIGHT || heightOfFill > MAX_FILL_HEIGHT) continue;
      const y = Math.round((start + top - 1) / 2);
      const center = y * stride;
      let left = x;
      let right = x;
      while (left > 0 && x - left <= heightOfFill * 0.52 && color(center + (left - 1) * 4) === fill) left--;
      if (left === 0 || x - left > heightOfFill * 0.52) continue;
      while (right + 1 < width && right - left <= heightOfFill * 0.52 && color(center + (right + 1) * 4) === fill) right++;
      const hasPortraitGutter = right - left >= heightOfFill * 0.22 && right - left <= heightOfFill * 0.52;

      // Check the portrait-to-pill gutter and the long blank stretch before the arrow button.
      const sameFill = (offset: number) => {
        const col = left + Math.round(offset * heightOfFill);
        return col < width && color(center + col * 4) === fill;
      };
      if (![1.45, 1.52, 7, 8, 8.7].every(sameFill)) continue;

      // The row has a narrow band of almost full-width fill above or below its portrait.
      // Verify its ends as well as its middle so flat areas in the game scene do not qualify.
      const expectedRight = left + Math.round(WIDTH_PER_FILL_HEIGHT * heightOfFill);
      if (expectedRight >= width) continue;
      const wideBand = [-0.48, -0.46, 0.46, 0.48].some((offset) => {
        const scan = (y + Math.round(offset * heightOfFill)) * stride;
        return [0.25, 2.15, 4, 6, 8, 10, 11.15].every((point) =>
          color(scan + (left + Math.round(point * heightOfFill)) * 4) === fill,
        );
      });
      if (!wideBand) continue;
      candidates.set(y * width + left, { left, y, height: heightOfFill, cleared: fill === CLEARED_FILL, hasPortraitGutter });
    }
  }

  const groups: Row[][] = [];
  for (const row of [...candidates.values()].sort((a, b) => a.y - b.y)) {
    const group = groups.find(([first]) =>
      Math.abs(first.left - row.left) <= 2 && Math.abs(first.height - row.height) <= 2,
    );
    if (!group) groups.push([row]);
    else if (row.y - group[group.length - 1].y > row.height / 2) group.push(row);
  }
  const panels = groups.filter((rows) => rows.filter((row) => row.hasPortraitGutter).length >= 2 && rows.every((row, i) =>
    i === 0 || Math.abs(row.y - rows[i - 1].y - PITCH_PER_FILL_HEIGHT * row.height) <= row.height * 0.12,
  ));
  return panels.length === 1 ? panels[0] : [];
}
