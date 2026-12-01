import { existsSync, readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { expect, it, vi } from "vitest";
import { parseCatalog } from "../lib/catalog";
import { badgeFiles, recognizeScheduler, recognizeSchedulerPixels, type RGBA } from "../lib/recognition/scheduler";
import { catalogPortraitNames } from "../lib/recognition/scheduler-pixels";
import { schedulerBossOrder } from "../lib/recognition/scheduler-order";
import type { Difficulty } from "../lib/recognition/types";

const fixture = "tests/private-fixtures/maple/scheduler-fhd.png";
const portraitFolder = "public/maple/boss-icons";
const index = readFileSync(`${portraitFolder}/index.csv`, "utf8").trim().split(/\r?\n/).slice(1)
  .map((line) => line.split(","));
const portraits = new Map(index.map(([, name, file]) => [name, png(`${portraitFolder}/${file}`)]));
const badges = new Map((Object.entries(badgeFiles) as [Difficulty, string][]).map(([level, file]) =>
  [level, png(`public/maple/difficulty-badges/${file}`)],
));
const refs = { portraits, badges };

function png(path: string): RGBA {
  const { width, height, data } = PNG.sync.read(readFileSync(path));
  return { width, height, data: new Uint8ClampedArray(data) };
}

function screen(width = 1920, height = 1080): RGBA {
  return { width, height, data: new Uint8ClampedArray(width * height * 4) };
}

function rowCanvas(background: readonly [number, number, number] = [195, 200, 204]) {
  const image = screen();
  for (let y = 266; y <= 904; y++) {
    for (let x = 980; x < 1140; x++) paint(image, x, y, background);
  }
  return image;
}

function composite(image: RGBA, ref: RGBA, x: number, y: number, width: number, height: number) {
  for (let row = 0; row < height; row++) {
    for (let col = 0; col < width; col++) {
      const source = 4 * (Math.floor(row * ref.height / height) * ref.width + Math.floor(col * ref.width / width));
      const target = 4 * ((y + row) * image.width + x + col);
      const alpha = ref.data[source + 3] / 255;
      for (let channel = 0; channel < 3; channel++) {
        image.data[target + channel] = ref.data[source + channel] * alpha + image.data[target + channel] * (1 - alpha);
      }
    }
  }
}

function syntheticRow(image: RGBA, index: number, name?: string, difficulty?: Difficulty) {
  const y = Math.round(290 + index * 53.45);
  if (name) composite(image, portraits.get(name)!, 1014 - 17, y - 17, 34, 34);
  if (difficulty) composite(image, badges.get(difficulty)!, 1089 - 41, y - 11, 83, 23);
}

function translate(image: RGBA, dx: number, dy: number) {
  const shifted = screen(image.width, image.height);
  const span = (image.width - Math.abs(dx)) * 4;
  for (let y = Math.max(0, -dy); y < Math.min(image.height, image.height - dy); y++) {
    const source = 4 * (y * image.width + Math.max(0, -dx));
    const target = 4 * ((y + dy) * image.width + Math.max(0, dx));
    shifted.data.set(image.data.subarray(source, source + span), target);
  }
  return shifted;
}

const expected = [
  ["스우", "익스트림"], ["루시드", "하드"], ["더스크", "카오스"], ["진 힐라", "하드"],
  ["듄켈", "하드"], ["선택받은 세렌", "하드"], ["감시자 칼로스", "노멀"], ["최초의 대적자", "노멀"],
  ["카링", "노멀"], ["찬란한 흉성", "노멀"], ["벨로나", "이지"], ["림보", "노멀"],
] as const;

const qhdFixture = "tests/private-fixtures/maple/Maple_261201_203620.png";
const movedQhdFixture = "tests/private-fixtures/maple/Maple_261129_184059.png";

it.skipIf(!existsSync(qhdFixture))("recognizes all 12 rows of the QHD screenshot", () => {
  expectPairs(png(qhdFixture), expected);
});

it.skipIf(!existsSync(movedQhdFixture))("recognizes the scheduler at a different position in a real QHD screenshot", () => {
  expectPairs(png(movedQhdFixture), expected);
});

function framedRows(
  left: number, top: number, height: number, rows: readonly (readonly [string, Difficulty] | null)[],
) {
  const image = screen(2560, 1440);
  const scale = height / 42.4;
  const size = (pixels: number) => Math.round(pixels * scale);
  rows.forEach((pair, index) => {
    const rowTop = top + Math.round(index * 1.27 * height);
    const y = Math.round(rowTop + (height - 1) / 2);
    for (let i = rowTop; i < rowTop + height; i++) {
      for (let x = left; x < left + Math.round(11.5 * height); x++) paint(image, x, i, [209, 212, 214]);
    }
    if (!pair) return;
    const portrait = left + Math.round(height * 0.87);
    const badge = left + Math.round(height * 2.64);
    composite(image, portraits.get(pair[0])!, portrait - Math.floor(size(34) / 2), y - Math.floor(size(34) / 2),
      size(34), size(34));
    composite(image, badges.get(pair[1])!, badge - Math.floor(size(83) / 2), y - Math.floor(size(23) / 2),
      size(83), size(23));
  });
  return image;
}

it.each([[320, 590, 42], [1160, 180, 68]])("finds synthetic rows at x=%i, y=%i, fill height=%i", (left, top, height) => {
  expectPairs(framedRows(left, top, height, expected.slice(0, 3)), expected.slice(0, 3));
});

it("retains an unreadable framed row between readable rows", () => {
  const result = recognizeSchedulerPixels(framedRows(480, 300, 50, [expected[0], null, expected[2]]), refs);
  expect(result).toEqual({
    kind: "scheduler", status: "partial", coverage: "visible-only",
    bosses: [
      { row: 1, name: "스우", difficulty: "익스트림" },
      { row: 2, name: null, difficulty: null },
      { row: 3, name: "더스크", difficulty: "카오스" },
    ],
    issues: [
      { row: 2, field: "bossName", reason: "unreadable" },
      { row: 2, field: "difficulty", reason: "unreadable" },
    ],
  });
});

it("flags order contradictions in framed rows while preserving their recognized values", () => {
  const pairs = [expected[1], expected[0], expected[2]];
  expect(recognizeSchedulerPixels(framedRows(520, 410, 56, pairs), refs)).toEqual({
    kind: "scheduler", status: "partial", coverage: "visible-only",
    bosses: pairs.map(([name, difficulty], i) => ({ row: i + 1, name, difficulty })),
    issues: [
      { row: 1, field: "bossName", reason: "ambiguous" },
      { row: 2, field: "bossName", reason: "ambiguous" },
    ],
  });
});

it("keeps the browser boss order in sync with the scheduler CSV", () => {
  const csv = readFileSync("data/boss-scheduler-order.csv", "utf8").trim().split(/\r?\n/).slice(1);
  expect(csv).toEqual(schedulerBossOrder.map((name, i) => `${i + 1},${name}`));
});

function expectPairs(image: RGBA, pairs: readonly (readonly [string, Difficulty])[]) {
  expect(recognizeSchedulerPixels(image, refs)).toEqual({
    kind: "scheduler", status: "ok", coverage: "visible-only", issues: [],
    bosses: pairs.map(([name, difficulty], i) => ({ row: i + 1, name, difficulty })),
  });
}

it("rejects dimensions outside the supported range", () => {
  expect(recognizeSchedulerPixels(screen(1280, 720), refs)).toEqual({
    kind: "scheduler", status: "error", reason: "unsupported-layout",
  });
});

it("does not find a panel in an all-black or blank row-colored frame", () => {
  for (const image of [screen(), rowCanvas(), screen(2560, 1440)]) {
    expect(recognizeSchedulerPixels(image, refs)).toEqual({
      kind: "scheduler", status: "error", reason: "panel-not-found",
    });
  }
});

function pngHead(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(bytes.buffer).setUint32(16, width);
  new DataView(bytes.buffer).setUint32(20, height);
  return bytes;
}

it("returns invalid-image for a non-PNG file without decoding it", async () => {
  const decode = vi.fn();
  vi.stubGlobal("createImageBitmap", decode);
  try {
    const file = new File(["plain text"], "scheduler.png", { type: "image/png" });
    expect(await recognizeScheduler(file)).toEqual({ kind: "scheduler", status: "error", reason: "invalid-image" });
    expect(decode).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it("returns unsupported-layout for a PNG of another size without decoding it", async () => {
  const decode = vi.fn();
  vi.stubGlobal("createImageBitmap", decode);
  try {
    const file = new File([pngHead(1280, 720) as BlobPart], "scheduler.png", { type: "image/png" });
    expect(await recognizeScheduler(file)).toEqual({ kind: "scheduler", status: "error", reason: "unsupported-layout" });
    expect(decode).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});

it.each([[1920, 1080], [2560, 1440]])("decodes PNG-looking %ix%i files and handles decode failures", async (width, height) => {
  const decode = vi.fn().mockRejectedValue(new DOMException("Invalid image", "InvalidStateError"));
  vi.stubGlobal("createImageBitmap", decode);
  try {
    const file = new File([pngHead(width, height) as BlobPart], "scheduler.png", { type: "image/png" });
    expect(await recognizeScheduler(file)).toEqual({ kind: "scheduler", status: "error", reason: "invalid-image" });
    expect(decode).toHaveBeenCalledTimes(1);
    expect(decode).toHaveBeenCalledWith(file);
  } finally {
    vi.unstubAllGlobals();
  }
});

it("matches all five difficulty badges and five portraits on plain row backgrounds", () => {
  const image = rowCanvas();
  const pairs = [
    ["벨로나", "이지"], ["카링", "노멀"], ["루시드", "하드"], ["더스크", "카오스"], ["스우", "익스트림"],
  ] as const;
  pairs.forEach(([name, difficulty], i) => syntheticRow(image, i, name, difficulty));
  expectPairs(image, pairs);
});

it("keeps other fields and rows when a name is outside the catalog or detail is missing", () => {
  const image = rowCanvas();
  syntheticRow(image, 0, "혼테일", "노멀");
  syntheticRow(image, 1, undefined, "이지");
  syntheticRow(image, 2, "스우");
  syntheticRow(image, 3, "루시드", "하드");
  expect(recognizeSchedulerPixels(image, refs)).toEqual({
    kind: "scheduler", status: "partial", coverage: "visible-only",
    bosses: [
      { row: 1, name: null, difficulty: "노멀" },
      { row: 2, name: null, difficulty: "이지" },
      { row: 3, name: "스우", difficulty: null },
      { row: 4, name: "루시드", difficulty: "하드" },
    ],
    issues: [
      { row: 1, field: "bossName", reason: "ambiguous" },
      { row: 2, field: "bossName", reason: "unreadable" },
      { row: 3, field: "difficulty", reason: "unreadable" },
    ],
  });
});

it("keeps the browser catalog allowlist in sync with the index and full catalog", () => {
  const catalog = new Set(parseCatalog(readFileSync("data/boss-catalog.csv", "utf8")).map((entry) => entry.boss));
  expect(catalogPortraitNames).toEqual(new Set([...portraits.keys()].filter((name) => catalog.has(name))));
});

it.skipIf(!existsSync(fixture))("recognizes all 12 screenshot rows, including both cleared rows", () => {
  expectPairs(png(fixture), expected);
});

it.skipIf(!existsSync(fixture))("recognizes the same screenshot shifted by one and two pixels", () => {
  const image = png(fixture);
  for (const [dx, dy] of [[1, -1], [-1, 1], [2, -2], [-2, 2]]) {
    expectPairs(translate(image, dx, dy), expected);
  }
}, 15_000);

it.skipIf(!existsSync(fixture))("retains a framed row with both matching regions erased", () => {
  const image = png(fixture);
  for (let y = 270; y <= 309; y++) {
    for (let x = 993; x <= 1134; x++) image.data.set([210, 212, 214, 255], 4 * (y * image.width + x));
  }
  expect(recognizeSchedulerPixels(image, refs)).toEqual({
    kind: "scheduler", status: "partial", coverage: "visible-only",
    bosses: expected.map(([name, difficulty], i) =>
      i === 0 ? { row: 1, name: null, difficulty: null } : { row: i + 1, name, difficulty },
    ),
    issues: [
      { row: 1, field: "bossName", reason: "unreadable" },
      { row: 1, field: "difficulty", reason: "unreadable" },
    ],
  });
});

const moreCaptures = [
  ["-2", [
    ["데미안", "하드"], ["가디언 엔젤 슬라임", "카오스"], ["루시드", "하드"], ["윌", "하드"],
    ["더스크", "카오스"], ["진 힐라", "하드"], ["듄켈", "하드"], ["선택받은 세렌", "하드"],
    ["감시자 칼로스", "노멀"], ["최초의 대적자", "이지"], ["카링", "이지"], ["벨로나", "이지"],
  ]],
  ["-3", [
    ["파풀라투스", "카오스"], ["스우", "하드"], ["데미안", "하드"], ["가디언 엔젤 슬라임", "카오스"],
    ["루시드", "하드"], ["윌", "하드"], ["더스크", "카오스"], ["진 힐라", "노멀"],
    ["듄켈", "하드"], ["선택받은 세렌", "노멀"], ["감시자 칼로스", "이지"], ["최초의 대적자", "이지"],
  ]],
  ["-4", [
    ["스우", "익스트림"], ["가디언 엔젤 슬라임", "카오스"], ["루시드", "하드"], ["더스크", "카오스"],
    ["진 힐라", "하드"], ["듄켈", "하드"], ["선택받은 세렌", "하드"], ["감시자 칼로스", "노멀"],
    ["최초의 대적자", "노멀"], ["카링", "이지"], ["찬란한 흉성", "노멀"], ["벨로나", "이지"],
  ]],
] as const;

for (const [suffix, pairs] of moreCaptures) {
  const path = fixture.replace(".png", suffix + ".png");
  it.skipIf(!existsSync(path))(`recognizes all 12 rows of scheduler-fhd${suffix}.png`, () => {
    expectPairs(png(path), pairs);
  });
}

function paint(image: RGBA, x: number, y: number, color: readonly [number, number, number]) {
  image.data.set([...color, 255], 4 * (y * image.width + x));
}

function dimRowAndDrawCheck(image: RGBA, y: number) {
  const normal = [210, 212, 214];
  const cleared = [123, 129, 139];
  for (let row = y - 21; row <= y + 21; row++) {
    for (let x = 980; x < 1140; x++) {
      const pixel = 4 * (row * image.width + x);
      for (let channel = 0; channel < 3; channel++) {
        image.data[pixel + channel] = cleared[channel] + 0.5 * (image.data[pixel + channel] - normal[channel]);
      }
    }
  }
  for (let dx = -9; dx <= 10; dx++) {
    const center = dx < -3 ? 7 + dx : 1 - Math.round(dx * 0.8);
    for (let dy = -2; dy <= 2; dy++) paint(image, 1014 + dx, y + center + dy, [252, 254, 255]);
  }
}

function drawCursor(image: RGBA, x: number, y: number) {
  const pointer = [
    "#        ", "##       ", "#.#      ", "#..#     ", "#...#    ", "#....#   ", "#.....#  ",
    "#......# ", "#...#####", "#.#.#    ", "## #.#   ", "#  #.#   ", "    ##   ",
  ];
  pointer.forEach((line, dy) => [...line].forEach((pixel, dx) => {
    if (pixel === "#") paint(image, x + dx, y + dy, [20, 20, 25]);
    if (pixel === ".") paint(image, x + dx, y + dy, [250, 250, 250]);
  }));
}

it("keeps both rows when the cursor covers the left gutter of an occupied row", () => {
  const image = rowCanvas();
  syntheticRow(image, 0, "스우", "하드");
  syntheticRow(image, 1, "데미안", "하드");
  drawCursor(image, 985, 290);
  expectPairs(image, [["스우", "하드"], ["데미안", "하드"]]);
});

it("leaves unrelated portrait patterns unreadable or ambiguous", () => {
  const image = rowCanvas([210, 212, 214]);
  const palette = [[220, 210, 200], [130, 130, 130], [60, 60, 60], [20, 190, 150],
    [180, 145, 95], [50, 70, 120]] as const;
  for (let i = 0; i < 12; i++) {
    syntheticRow(image, i, undefined, "하드");
    const y = Math.round(290 + i * 53.45);
    for (let dy = -17; dy < 17; dy++) {
      for (let dx = -17; dx < 17; dx++) {
        if (i < 6) {
          const stripe = (Math.floor((dx * (i + 1) + dy * (12 - i)) / 11) & 1) === 0;
          paint(image, 1014 + dx, y + dy, stripe ? [255, 30, 220] : [20, 240, 10]);
        } else if (Math.abs(dx) + Math.abs(dy) <= 20) {
          paint(image, 1014 + dx, y + dy, palette[i - 6]);
        }
      }
    }
    if (i >= 6) dimRowAndDrawCheck(image, y);
  }
  const result = recognizeSchedulerPixels(image, refs);
  expect(result.status).toBe("partial");
  if (result.status !== "partial") return;
  expect(result.bosses).toEqual(Array.from({ length: 12 }, (_, i) => ({ row: i + 1, name: null, difficulty: "하드" })));
  expect(result.issues).toHaveLength(12);
  for (const issue of result.issues) {
    expect(issue.field).toBe("bossName");
    expect(["ambiguous", "unreadable"]).toContain(issue.reason);
  }
});

// Opt in with MAPLE_RECOGNITION_STRESS=1. This compares 1,500 rows without private fixtures.
it.skipIf(process.env.MAPLE_RECOGNITION_STRESS !== "1")("stress-tests every portrait and badge pair at every row position", () => {
  let seed = 20261201;
  const randomInt = (limit: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 2 ** 32 * limit);
  };
  let correct = 0;
  let flagged = 0;
  let cleared = 0;
  let cursors = 0;
  const wrong: string[] = [];
  for (const name of catalogPortraitNames) {
    for (const difficulty of badges.keys()) {
      const image = rowCanvas([210, 212, 214]);
      for (let i = 0; i < 12; i++) {
        syntheticRow(image, i, name, difficulty);
        const y = Math.round(290 + i * 53.45);
        if (randomInt(2) === 0) {
          dimRowAndDrawCheck(image, y);
          cleared++;
        }
        if (randomInt(3) === 0) {
          const center = randomInt(2) === 0 ? 1014 : 1089;
          drawCursor(image, center - 10 + randomInt(16), y - 10 + randomInt(11));
          cursors++;
        }
      }
      const result = recognizeSchedulerPixels(image, refs);
      expect(result.status, `${name} ${difficulty}`).not.toBe("error");
      if (result.status === "error") continue;
      expect(result.bosses, `${name} ${difficulty}`).toHaveLength(12);
      for (const boss of result.bosses) {
        if ((boss.name !== null && boss.name !== name) || (boss.difficulty !== null && boss.difficulty !== difficulty)) {
          wrong.push(`${name} ${difficulty}, row ${boss.row}: ${boss.name} ${boss.difficulty}`);
        } else if (boss.name === null || boss.difficulty === null) {
          flagged++;
        } else {
          correct++;
        }
      }
    }
  }
  console.info("Scheduler stress", { correct, flagged, wrong: wrong.length, cleared, cursors });
  expect(wrong).toEqual([]);
  expect(correct + flagged).toBe(catalogPortraitNames.size * badges.size * 12);
}, 360_000);
