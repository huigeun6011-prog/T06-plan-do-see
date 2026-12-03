import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

// Run by hand: node scripts/job-faces.mjs [path-to-raw-assets]
const sourceDir = process.argv[2] ?? join(homedir(), "Desktop", "T06-plan-do-see", "raw-assets");
const outputDir = fileURLToPath(new URL("../public/maple/job-faces/", import.meta.url));
const sheetPath = join(sourceDir, "contact-sheet.png");
const faceSize = 96;
const webpOptions = { quality: 80, effort: 6 };
const columns = 8;
const previewSize = 160;
const tileWidth = 200;
const tileHeight = 216;
const alphaThreshold = 32;

// Absolute offsets and square side lengths in the source PNG, keyed by job.
const cropOverrides = {
  112: { x: 357, y: -11, side: 466 },
  132: { x: 240, y: -10, side: 440 },
  222: { x: 369, y: -11, side: 481 },
  232: { x: 310, y: -9, side: 450 },
  312: { x: 395, y: -10, side: 458 },
  322: { x: 220, y: -10, side: 680 },
  332: { x: 490, y: -10, side: 480 },
  412: { x: 178, y: -10, side: 510 },
  434: { x: 210, y: 5, side: 510 },
  512: { x: 95, y: 5, side: 475 },
  522: { x: 75, y: -10, side: 730 },
  532: { x: 290, y: -10, side: 470 },
  1112: { x: 185, y: -10, side: 580 },
  1212: { x: 270, y: -9, side: 445 },
  1312: { x: 385, y: -9, side: 477 },
  1512: { x: 205, y: -8, side: 480 },
  2312: { x: 118, y: -9, side: 565 },
  2412: { x: 0, y: 6, side: 555 },
  3112: { x: 175, y: 8, side: 485 },
  3122: { x: 76, y: 22, side: 445 },
  3212: { x: 61, y: -10, side: 466 },
  3612: { x: 144, y: -10, side: 455 },
  3712: { x: 3, y: -10, side: 546 },
  5112: { x: 174, y: 29, side: 515 },
  6112: { x: 218, y: -10, side: 472 },
  6412: { x: 347, y: -10, side: 462 },
  6512: { x: 423, y: -10, side: 520 },
  // Zero's original has two characters. Frame the left portrait.
  10112: { x: 80, y: 107, side: 435 },
  15212: { x: 372, y: -10, side: 463 },
  15412: { x: 337, y: -10, side: 504 },
  16112: { x: 469, y: -10, side: 470 },
};

function readIndex(csv) {
  const [header, ...lines] = csv.replace(/^\uFEFF/, "").trimEnd().split(/\r?\n/);
  if (header !== "key,name,file,width,height,wz_path") throw new Error("Unexpected job image index header.");
  const keys = new Set();
  return lines.map((line, index) => {
    const fields = /^(\d+),(?:"([^"]+)"|([^",]+)),(\d+\.png),\d+,\d+,[^,]+$/.exec(line);
    if (!fields) throw new Error(`Invalid job image index row ${index + 2}.`);
    const [, key, quotedName, name, file] = fields;
    if (keys.has(key)) throw new Error(`Duplicate job key ${key}.`);
    keys.add(key);
    return { key, name: quotedName ?? name, file };
  });
}

async function estimateCrop(input) {
  const { data, info: { width, height } } = await sharp(input).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let top = height;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] < alphaThreshold) continue;
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (bottom < top) throw new Error(`No opaque character pixels in ${input}.`);

  const span = bottom - top + 1;
  const headEnd = top + Math.ceil(span * 0.25);
  let mass = 0;
  let weightedX = 0;
  for (let y = top; y < headEnd; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = data[(y * width + x) * 4 + 3];
      if (alpha < alphaThreshold) continue;
      mass += alpha;
      weightedX += (x + 0.5) * alpha;
    }
  }
  const side = Math.round(span * 0.55);
  return { x: Math.round(weightedX / mass - side / 2), y: top - Math.round(side * 0.025), side };
}

async function squarePixels(input, { x, y, side }) {
  const { width, height } = await sharp(input).metadata();
  const left = Math.max(0, x);
  const top = Math.max(0, y);
  const right = Math.min(width, x + side);
  const bottom = Math.min(height, y + side);
  if (right <= left || bottom <= top) throw new Error(`Crop misses the image: ${input}.`);
  const crop = sharp(input).ensureAlpha().extract({ left, top, width: right - left, height: bottom - top });
  // Pad at a canvas edge so the requested square and its framing stay intact.
  if (left !== x || top !== y || right !== x + side || bottom !== y + side) {
    crop.extend({
      left: left - x, top: top - y, right: x + side - right, bottom: y + side - bottom,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    });
  }
  return crop.png().toBuffer();
}

const xml = (text) => text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const windowsFont = join(process.env.WINDIR ?? "C:/Windows", "Fonts", "malgun.ttf");
const nameFont = existsSync(windowsFont) ? { font: "Malgun Gothic 16", fontfile: windowsFont } : { font: "sans 16" };

async function label(text, options) {
  return sharp({
    text: { text: xml(text), rgba: true, dpi: 72, ...options },
  }).png().toBuffer({ resolveWithObject: true });
}

async function writeContactSheet(faces) {
  const tiles = [];
  for (const [index, { key, name, webp }] of faces.entries()) {
    const x = (index % columns) * tileWidth;
    const y = Math.floor(index / columns) * tileHeight;
    const preview = await sharp(webp).resize(previewSize, previewSize).png().toBuffer();
    const nameLabel = await label(name, nameFont);
    const keyLabel = await label(key, { font: "sans 11" });
    tiles.push(
      { input: preview, left: x + (tileWidth - previewSize) / 2, top: y + 8 },
      { input: nameLabel.data, left: x + Math.floor((tileWidth - nameLabel.info.width) / 2), top: y + 174 },
      { input: keyLabel.data, left: x + Math.floor((tileWidth - keyLabel.info.width) / 2), top: y + 197 },
    );
  }
  await sharp({
    create: { width: columns * tileWidth, height: Math.ceil(faces.length / columns) * tileHeight, channels: 3, background: "#f2efe9" },
  }).composite(tiles).png().toFile(sheetPath);
}

const jobs = readIndex(await readFile(join(sourceDir, "index.csv"), "utf8"));
if (jobs.length !== 48) throw new Error(`Expected 48 job images, found ${jobs.length}.`);
await mkdir(outputDir, { recursive: true });

const faces = [];
let bytes = 0;
for (const job of jobs) {
  const input = join(sourceDir, job.file);
  const crop = cropOverrides[job.key] ?? await estimateCrop(input);
  const square = await squarePixels(input, crop);
  const webp = await sharp(square).resize(faceSize, faceSize).webp(webpOptions).toBuffer();
  bytes += webp.length;
  faces.push({ ...job, webp });
}
if (bytes >= 300_000) throw new Error(`Job faces must fit under 300 KB (got ${bytes} bytes).`);
for (const { key, webp } of faces) await writeFile(join(outputDir, `${key}.webp`), webp);
await writeContactSheet(faces);
console.log(`Wrote ${faces.length} faces (${bytes} bytes) and ${sheetPath}`);
