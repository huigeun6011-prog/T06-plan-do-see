import { displayName } from "./ui/difficulty";

export function parseBossIconIndex(text: string): Map<string, string> {
  const [header, ...lines] = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  if (header.trim() !== "id,name,file") throw new Error("boss icons: unexpected header");
  const files = new Map<string, string>();
  for (const line of lines) {
    if (!line.trim()) continue;
    const [, name, file] = line.split(",").map((field) => field.trim());
    if (!name || !file) throw new Error("boss icons: invalid row");
    files.set(name, file);
  }
  return files;
}

export function bossImageUrl(files: ReadonlyMap<string, string>, title: string): string | null {
  const file = files.get(displayName(title));
  return file ? `/maple/boss-icons/${file}` : null;
}
