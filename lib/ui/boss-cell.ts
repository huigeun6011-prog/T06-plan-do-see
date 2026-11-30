import { difficultyBadge } from "./difficulty";

// "E" | "N" | "H" | "C" | "X" for the frame color, null when the title has no difficulty word.
export const difficultyKey = (title: string): string | null => difficultyBadge(title)?.letter ?? null;

// Pastel tones for the card border; default by position until the color is stored per character.
export const CHARACTER_COLORS = ["#b5e0c8", "#f6bfcb", "#bcd6f4", "#f7df9c", "#d3c6f2", "#f8c9b0", "#b3e2e0", "#eec1e0", "#d5e6a8", "#c5cbea"];
export const defaultCharacterColor = (position: number): string => CHARACTER_COLORS[((position % 10) + 10) % 10];
