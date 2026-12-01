const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

// Width and height from the first 24 bytes of a PNG (signature + IHDR), or null when it is not a PNG.
export function readPngSize(head: Uint8Array): { width: number; height: number } | null {
  if (head.length < 24 || SIGNATURE.some((b, i) => head[i] !== b)) return null;
  if (String.fromCharCode(head[12], head[13], head[14], head[15]) !== "IHDR") return null;
  const be = (at: number) => ((head[at] << 24) | (head[at + 1] << 16) | (head[at + 2] << 8) | head[at + 3]) >>> 0;
  return { width: be(16), height: be(20) };
}
