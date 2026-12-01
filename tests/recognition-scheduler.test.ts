import { existsSync, readFileSync } from "node:fs";
import { PNG } from "pngjs";
import { expect, it, vi } from "vitest";
import { parseCatalog } from "../lib/catalog";
import { badgeFiles, recognizeScheduler, recognizeSchedulerPixels, type RGBA } from "../lib/recognition/scheduler";
import { catalogPortraitNames } from "../lib/recognition/scheduler-pixels";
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

function rowCanvas() {
  const image = screen();
  for (let y = 266; y <= 904; y++) {
    for (let x = 980; x < 1140; x++) image.data.set([195, 200, 204, 255], 4 * (y * image.width + x));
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

function expectPairs(image: RGBA, pairs: readonly (readonly [string, Difficulty])[]) {
  expect(recognizeSchedulerPixels(image, refs)).toEqual({
    kind: "scheduler", status: "ok", coverage: "visible-only", issues: [],
    bosses: pairs.map(([name, difficulty], i) => ({ row: i + 1, name, difficulty })),
  });
}

it("rejects layouts other than FHD", () => {
  expect(recognizeSchedulerPixels(screen(1280, 720), refs)).toEqual({
    kind: "scheduler", status: "error", reason: "unsupported-layout",
  });
});

it("does not find a panel in an all-black or blank row-colored frame", () => {
  for (const image of [screen(), rowCanvas()]) {
    expect(recognizeSchedulerPixels(image, refs)).toEqual({
      kind: "scheduler", status: "error", reason: "panel-not-found",
    });
  }
});

it("returns invalid-image when browser decoding rejects a non-image file", async () => {
  const decode = vi.fn().mockRejectedValue(new DOMException("Invalid image", "InvalidStateError"));
  vi.stubGlobal("createImageBitmap", decode);
  try {
    const file = new File(["plain text"], "scheduler.png", { type: "image/png" });
    expect(await recognizeScheduler(file)).toEqual({
      kind: "scheduler", status: "error", reason: "invalid-image",
    });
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
