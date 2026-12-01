import { describe, expect, it } from "vitest";
import { readPngSize } from "../lib/recognition/png-header";

const png = (w: number, h: number) => {
  const b = new Uint8Array(24);
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  new DataView(b.buffer).setUint32(16, w);
  new DataView(b.buffer).setUint32(20, h);
  return b;
};

describe("readPngSize", () => {
  it("reads width and height", () => {
    expect(readPngSize(png(1920, 1080))).toEqual({ width: 1920, height: 1080 });
    expect(readPngSize(png(1280, 720))).toEqual({ width: 1280, height: 720 });
  });
  it("is null for a non-PNG, a short file, or a missing IHDR", () => {
    expect(readPngSize(new Uint8Array(24))).toBeNull();
    expect(readPngSize(png(1, 1).slice(0, 10))).toBeNull();
    const bad = png(1920, 1080); bad[12] = 0x58;
    expect(readPngSize(bad)).toBeNull();
    const jpeg = new Uint8Array(24); jpeg.set([0xff, 0xd8, 0xff, 0xe0]);
    expect(readPngSize(jpeg)).toBeNull();
  });
});
