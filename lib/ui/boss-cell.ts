import { difficultyBadge, displayName } from "./difficulty";

// Pure helpers for the boss/mission cell of the week screen.

// public/maple/boss-icons/index.csv (header id,name,file; may start with a BOM) -> name -> file.
export function parseIconIndex(text: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of text.replace(/^﻿/, "").split(/\r?\n/).slice(1)) {
    const [, name, file] = line.split(",").map((x) => x.trim());
    if (name && file) out[name] = file;
  }
  return out;
}

// Image file for a title like "하드 자쿰" (difficulty word dropped); null = show the letter placeholder.
export function bossImageFile(index: Record<string, string>, title: string): string | null {
  const name = displayName(title);
  return Object.hasOwn(index, name) ? index[name] : null;
}

// "E" | "N" | "H" | "C" | "X" for the frame color, null when the title has no difficulty word.
export const difficultyKey = (title: string): string | null => difficultyBadge(title)?.letter ?? null;

// Own share of a crystal in 억 with two decimals, cut not rounded: 480000000/1 -> "4.80", 48_333_333 -> "0.48", 0 -> "0".
export function formatEok(meso: number): string {
  const cents = Math.floor(Math.max(0, meso) / 1_000_000);
  return cents ? `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}` : "0";
}

// Pastel tones for the card border; default by position until the color is stored per character.
export const CHARACTER_COLORS = ["#b5e0c8", "#f6bfcb", "#bcd6f4", "#f7df9c", "#d3c6f2", "#f8c9b0", "#b3e2e0", "#eec1e0", "#d5e6a8", "#c5cbea"];
export const defaultCharacterColor = (position: number): string => CHARACTER_COLORS[((position % 10) + 10) % 10];
