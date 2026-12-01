import { readPngSize } from "./png-header";
import { recognizeSchedulerPixels, SCREEN_HEIGHT, SCREEN_WIDTH, type RGBA } from "./scheduler-pixels";
import type { Difficulty, SchedulerResult } from "./types";

export { recognizeSchedulerPixels } from "./scheduler-pixels";
export type { RGBA } from "./scheduler-pixels";

export const badgeFiles: Readonly<Record<Difficulty, string>> = {
  이지: "easy.png.PNG",
  노멀: "normal.PNG",
  하드: "hard.PNG",
  카오스: "chaos.PNG",
  익스트림: "extreme.PNG",
};

const PORTRAIT_PATH = "/maple/boss-icons";
const BADGE_PATH = "/maple/difficulty-badges";

function readPixels(bitmap: ImageBitmap): RGBA {
  const { width, height } = bitmap;
  const canvas = typeof OffscreenCanvas === "function"
    ? new OffscreenCanvas(width, height)
    : document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create a 2D canvas for recognition");
  context.drawImage(bitmap, 0, 0);
  return { width, height, data: context.getImageData(0, 0, width, height).data };
}

async function fetchAsset(url: string) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Could not load recognition asset ${url} (${response.status})`);
  return response;
}

async function loadPixels(path: string) {
  const bitmap = await createImageBitmap(await (await fetchAsset(path)).blob());
  try {
    return readPixels(bitmap);
  } finally {
    bitmap.close();
  }
}

async function loadReferences() {
  const index = await (await fetchAsset(`${PORTRAIT_PATH}/index.csv`)).text();
  const portraits = index.trim().split(/\r?\n/).slice(1).map((line) => {
    const [, name, file] = line.split(",");
    return [name, file] as const;
  });
  const [portraitEntries, badgeEntries] = await Promise.all([
    Promise.all(portraits.map(async ([name, file]) =>
      [name, await loadPixels(`${PORTRAIT_PATH}/${encodeURIComponent(file)}`)] as const,
    )),
    Promise.all((Object.entries(badgeFiles) as [Difficulty, string][]).map(async ([level, file]) =>
      [level, await loadPixels(`${BADGE_PATH}/${encodeURIComponent(file)}`)] as const,
    )),
  ]);
  return { portraits: new Map(portraitEntries), badges: new Map(badgeEntries) };
}

let references: ReturnType<typeof loadReferences> | undefined;

export async function recognizeScheduler(image: File): Promise<SchedulerResult> {
  // Look at the first bytes before decoding anything: only a 1920 x 1080 PNG goes on.
  const size = readPngSize(new Uint8Array(await image.slice(0, 24).arrayBuffer()));
  if (!size) return { kind: "scheduler", status: "error", reason: "invalid-image" };
  if (size.width !== SCREEN_WIDTH || size.height !== SCREEN_HEIGHT) return { kind: "scheduler", status: "error", reason: "unsupported-layout" };

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(image);
  } catch {
    return { kind: "scheduler", status: "error", reason: "invalid-image" };
  }

  let pixels: RGBA;
  try {
    if (bitmap.width !== SCREEN_WIDTH || bitmap.height !== SCREEN_HEIGHT) {
      return { kind: "scheduler", status: "error", reason: "unsupported-layout" };
    }
    pixels = readPixels(bitmap);
  } finally {
    bitmap.close();
  }

  references ??= loadReferences().catch((error: unknown) => {
    references = undefined;
    throw error;
  });
  return recognizeSchedulerPixels(pixels, await references);
}
