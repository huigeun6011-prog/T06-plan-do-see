import type { Difficulty, RecognitionIssue, RecognizedBoss, SchedulerResult } from "./types";
import { locateSchedulerRows, supportsSchedulerSize } from "./scheduler-layout";
import { bossOrderIssues } from "./scheduler-order";

export type RGBA = { width: number; height: number; data: Uint8ClampedArray };

type References = {
  portraits: ReadonlyMap<string, RGBA>;
  badges: ReadonlyMap<Difficulty, RGBA>;
};

type RGB = readonly [number, number, number];
type Template<T> = { value: T; rgb: Uint8ClampedArray; weights?: Float32Array; weight: number };
type Match<T> = { value: T; distance: number; margin: number };

const OFFSETS = [0, -1, 1, -2, 2];
// Crop dimensions as multiples of the measured height of the flat row fill.
const PORTRAIT_RATIOS = [0.85, 0.802, 0.896, 0.755];
const BADGE_WIDTH_RATIOS = [1.958, 2.005, 1.91];
const BADGE_HEIGHT_RATIOS = [0.542, 0.59, 0.495];
const PORTRAIT_SIZE = 18;
const BADGE_WIDTH = 60;
const BADGE_HEIGHT = 18;
const REFERENCE_BACKGROUND: RGB = [195, 200, 204];
const ROW_BACKGROUND: RGB = [209, 212, 214];
const CLEARED_BACKGROUND: RGB = [122, 129, 138];
const CLEARED_CONTRAST = 0.5;
// Cleared pixels are restored to the regular color scale before applying this limit.
const MAX_DISTANCE = 34;
const MIN_MARGIN = 7;

// Catalog names that have portraits. The fixture-free catalog test checks this list against both CSV sources.
export const catalogPortraitNames: ReadonlySet<string> = new Set([
  "자쿰", "피에르", "반반", "블러디퀸", "벨룸", "매그너스", "스우", "데미안", "루시드",
  "파풀라투스", "윌", "진 힐라", "검은 마법사", "더스크", "듄켈", "선택받은 세렌",
  "가디언 엔젤 슬라임", "감시자 칼로스", "카링", "림보", "발드릭스", "최초의 대적자",
  "찬란한 흉성", "유피테르", "벨로나",
]);

// Pillow BILINEAR uses a triangle filter widened by the reduction factor when shrinking.
function filter(source: number, target: number) {
  const scale = source / target;
  const support = Math.max(1, scale);
  return Array.from({ length: target }, (_, i) => {
    const center = (i + 0.5) * scale - 0.5;
    const start = Math.max(0, Math.ceil(center - support));
    const end = Math.min(source, Math.floor(center + support) + 1);
    const weights = Array.from({ length: end - start }, (_, j) =>
      Math.max(0, 1 - Math.abs(start + j - center) / support),
    );
    const sum = weights.reduce((total, weight) => total + weight, 0);
    return { start, weights: weights.map((weight) => weight / sum) };
  });
}

const filters = new Map<string, ReturnType<typeof filter>>();
function resizeFilter(source: number, target: number) {
  const key = `${source}:${target}`;
  let coefficients = filters.get(key);
  if (!coefficients) {
    coefficients = filter(source, target);
    filters.set(key, coefficients);
  }
  return coefficients;
}

// Separable bilinear resize with byte rounding between passes, as in the prototype.
function signature(
  image: RGBA, x: number, y: number, width: number, height: number,
  targetWidth: number, targetHeight: number, composite = false, checkCeiling?: RGB,
) {
  const xs = resizeFilter(width, targetWidth);
  const ys = resizeFilter(height, targetHeight);
  const channels = checkCeiling ? 4 : 3;
  const horizontal = new Uint8ClampedArray(targetWidth * height * channels);
  const result = new Uint8ClampedArray(targetWidth * targetHeight * channels);

  for (let row = 0; row < height; row++) {
    for (let col = 0; col < targetWidth; col++) {
      const { start, weights } = xs[col];
      let r = 0;
      let g = 0;
      let b = 0;
      let checked = false;
      let source = 4 * ((y + row) * image.width + x + start);
      for (const weight of weights) {
        const red = image.data[source];
        const green = image.data[source + 1];
        const blue = image.data[source + 2];
        if (composite) {
          const alpha = image.data[source + 3] / 255;
          r += weight * Math.round(red * alpha + REFERENCE_BACKGROUND[0] * (1 - alpha));
          g += weight * Math.round(green * alpha + REFERENCE_BACKGROUND[1] * (1 - alpha));
          b += weight * Math.round(blue * alpha + REFERENCE_BACKGROUND[2] * (1 - alpha));
        } else {
          r += weight * red;
          g += weight * green;
          b += weight * blue;
        }
        if (checkCeiling && weight > 0 &&
            (red > checkCeiling[0] || green > checkCeiling[1] || blue > checkCeiling[2])) {
          checked = true;
        }
        source += 4;
      }
      const offset = (row * targetWidth + col) * channels;
      horizontal[offset] = Math.round(r);
      horizontal[offset + 1] = Math.round(g);
      horizontal[offset + 2] = Math.round(b);
      if (checked) horizontal[offset + 3] = 255;
    }
  }
  for (let row = 0; row < targetHeight; row++) {
    const { start, weights } = ys[row];
    for (let col = 0; col < targetWidth * channels; col++) {
      let sum = 0;
      let source = start * targetWidth * channels + col;
      for (const weight of weights) {
        sum += horizontal[source] * weight;
        source += targetWidth * channels;
      }
      result[row * targetWidth * channels + col] = Math.round(sum);
    }
  }
  return result;
}

function portraitTemplates(portraits: References["portraits"]): Template<string>[] {
  const templates: Template<string>[] = [];
  for (const [value, image] of portraits) {
    for (let border = 0; border <= 4 && border * 2 < Math.min(image.width, image.height); border++) {
      const rgb = signature(image, border, border, image.width - 2 * border, image.height - 2 * border,
        PORTRAIT_SIZE, PORTRAIT_SIZE, true);
      templates.push({ value, rgb, weight: rgb.length });
    }
  }
  return templates;
}

function badgeTemplates(badges: References["badges"]): Template<Difficulty>[] {
  const templates: Template<Difficulty>[] = [];
  for (const [value, image] of badges) {
    if (image.width !== BADGE_WIDTH || image.height !== BADGE_HEIGHT) continue;
    const rgb = new Uint8ClampedArray(BADGE_WIDTH * BADGE_HEIGHT * 3);
    const weights = new Float32Array(BADGE_WIDTH * BADGE_HEIGHT);
    let weight = 0;
    for (let i = 0; i < weights.length; i++) {
      rgb.set(image.data.subarray(i * 4, i * 4 + 3), i * 3);
      weights[i] = (image.data[i * 4 + 3] / 255) ** 2;
      weight += 3 * weights[i];
    }
    if (weight > 0) templates.push({ value, rgb, weights, weight });
  }
  return templates;
}

function rank<T>(
  screen: RGBA, centerX: number, centerY: number, widths: readonly number[], heights: readonly number[],
  targetWidth: number, targetHeight: number, templates: Template<T>[],
  clearedBackground: RGB | undefined,
): Match<T> | undefined {
  const distances = new Map<T, number>();
  const portrait = targetWidth === PORTRAIT_SIZE;
  const contrast = clearedBackground ? CLEARED_CONTRAST : 1;
  const offset = clearedBackground?.map((value, channel) => value - contrast * ROW_BACKGROUND[channel]);
  // The white check is drawn over the dimmed portrait. Even the brightest dimmed portrait
  // pixels are darker than the check. Exclude samples whose filter touched those pixels.
  const ceiling: RGB | undefined = offset && portrait
    ? [offset[0] + 255 * contrast + 7, offset[1] + 255 * contrast + 7, offset[2] + 255 * contrast + 7]
    : undefined;
  const stride = ceiling ? 4 : 3;

  for (const width of widths) {
    for (const height of heights) {
      if (portrait && width !== height) continue;
      for (const dx of OFFSETS) {
        for (const dy of OFFSETS) {
          const x = centerX + dx - Math.floor(width / 2);
          const y = centerY + dy - Math.floor(height / 2);
          if (x < 0 || y < 0 || x + width > screen.width || y + height > screen.height) continue;
          const pixels = signature(screen, x, y, width, height, targetWidth, targetHeight, false, ceiling);
          const rgb = new Float32Array(targetWidth * targetHeight * 3);
          const visible: number[] = [];
          for (let i = 0; i < rgb.length; i += 3) {
            const source = (i / 3) * stride;
            if (ceiling && pixels[source + 3] > 0) continue;
            if (ceiling) visible.push(i);
            for (let channel = 0; channel < 3; channel++) {
              rgb[i + channel] = (pixels[source + channel] - (offset?.[channel] ?? 0)) / contrast;
            }
          }
          if (ceiling && visible.length < targetWidth * targetHeight / 2) continue;
          // Once two names have a score, a crop needs to beat the second best to affect the result.
          // Squared errors only increase, so a comparison can stop as soon as it cannot place.
          let best = Infinity;
          let runnerUp = Infinity;
          for (const score of distances.values()) {
            if (score < best) {
              runnerUp = best;
              best = score;
            } else if (score < runnerUp) {
              runnerUp = score;
            }
          }
          for (const template of templates) {
            const weight = ceiling ? visible.length * 3 : template.weight;
            const cutoff = Math.min(runnerUp, distances.get(template.value) ?? Infinity) * weight;
            let squared = 0;
            if (template.weights) {
              for (let i = 0; i < rgb.length; i += 3) {
                const r = rgb[i] - template.rgb[i];
                const g = rgb[i + 1] - template.rgb[i + 1];
                const b = rgb[i + 2] - template.rgb[i + 2];
                squared += (r * r + g * g + b * b) * template.weights[i / 3];
                if ((i & 63) === 0 && squared > cutoff) break;
              }
            } else if (ceiling) {
              for (let p = 0; p < visible.length; p++) {
                const i = visible[p];
                const r = rgb[i] - template.rgb[i];
                const g = rgb[i + 1] - template.rgb[i + 1];
                const b = rgb[i + 2] - template.rgb[i + 2];
                squared += r * r + g * g + b * b;
                if ((p & 31) === 0 && squared > cutoff) break;
              }
            } else {
              for (let i = 0; i < rgb.length; i++) {
                const delta = rgb[i] - template.rgb[i];
                squared += delta * delta;
                if ((i & 63) === 0 && squared > cutoff) break;
              }
            }
            if (squared > cutoff) continue;
            const mean = squared / weight;
            if (mean < (distances.get(template.value) ?? Infinity)) distances.set(template.value, mean);
          }
        }
      }
    }
  }
  const [best, next] = [...distances].sort((a, b) => a[1] - b[1]);
  if (!best) return undefined;
  const distance = Math.sqrt(best[1]);
  return { value: best[0], distance, margin: Math.sqrt(next?.[1] ?? Infinity) - distance };
}

function readRGB(screen: RGBA, x: number, y: number): RGB {
  const i = (y * screen.width + x) * 4;
  return [screen.data[i], screen.data[i + 1], screen.data[i + 2]];
}

function colorDifference(a: RGB, b: RGB) {
  return Math.max(...a.map((channel, i) => Math.abs(channel - b[i])));
}

function hasDetail(screen: RGBA, x: number, y: number, halfWidth: number, halfHeight: number, background: RGB) {
  let contrastingPixels = 0;
  for (let row = y - halfHeight; row <= y + halfHeight; row++) {
    for (let col = x - halfWidth; col <= x + halfWidth; col++) {
      if (colorDifference(readRGB(screen, col, row), background) >= 25 && ++contrastingPixels >= 12) return true;
    }
  }
  return false;
}

export function recognizeSchedulerPixels(screen: RGBA, refs: References): SchedulerResult {
  if (!supportsSchedulerSize(screen)) {
    return { kind: "scheduler", status: "error", reason: "unsupported-layout" };
  }
  const rows = locateSchedulerRows(screen);
  if (rows.length === 0) return { kind: "scheduler", status: "error", reason: "panel-not-found" };
  const portraits = portraitTemplates(refs.portraits);
  const badges = badgeTemplates(refs.badges);
  const bosses: RecognizedBoss[] = [];
  const issues: RecognitionIssue[] = [];
  let foundMatch = false;
  for (const { left, y, height, cleared } of rows) {
    const scaled = (ratio: number) => Math.round(ratio * height);
    const portraitX = left + scaled(0.87);
    const badgeX = left + scaled(2.64);
    const background = cleared ? CLEARED_BACKGROUND : ROW_BACKGROUND;
    const portraitSizes = PORTRAIT_RATIOS.map(scaled);
    const portraitRadius = scaled(0.4);
    const portraitPresent = hasDetail(screen, portraitX, y, portraitRadius, portraitRadius, background);
    const badgePresent = hasDetail(screen, badgeX, y, scaled(0.943), scaled(0.236), background);

    const dimmed = cleared ? background : undefined;
    const name = portraitPresent ? rank(screen, portraitX, y, portraitSizes, portraitSizes,
      PORTRAIT_SIZE, PORTRAIT_SIZE, portraits, dimmed) : undefined;
    const difficulty = badgePresent ? rank(screen, badgeX, y, BADGE_WIDTH_RATIOS.map(scaled), BADGE_HEIGHT_RATIOS.map(scaled),
      BADGE_WIDTH, BADGE_HEIGHT, badges, dimmed) : undefined;
    const row = bosses.length + 1;
    bosses.push({
      row,
      name: resolve(name, "bossName"),
      difficulty: resolve(difficulty, "difficulty"),
    });

    function resolve<T extends string>(match: Match<T> | undefined, field: RecognitionIssue["field"]): T | null {
      if (!match || match.distance > MAX_DISTANCE) {
        issues.push({ row, field, reason: "unreadable" });
        return null;
      }
      if (match.margin >= MIN_MARGIN) foundMatch = true;
      if (match.margin < MIN_MARGIN || (field === "bossName" && !catalogPortraitNames.has(match.value))) {
        issues.push({ row, field, reason: "ambiguous" });
        return null;
      }
      return match.value;
    }
  }
  if (!foundMatch) return { kind: "scheduler", status: "error", reason: "panel-not-found" };
  issues.push(...bossOrderIssues(bosses));
  return { kind: "scheduler", status: issues.length ? "partial" : "ok", coverage: "visible-only", bosses, issues };
}
