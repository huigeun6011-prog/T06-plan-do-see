import { CHARACTER_COLORS } from "../character-colors";
import { difficultyBadge } from "./difficulty";

// "E" | "N" | "H" | "C" | "X" for the frame color, null when the title has no difficulty word.
export const difficultyKey = (title: string): string | null => difficultyBadge(title)?.letter ?? null;

export function defaultCharacterColor(position: number): string {
  const count = CHARACTER_COLORS.length;
  const wrappedPosition = ((position % count) + count) % count;
  // Seven is coprime to 24, so the stride spreads hues and visits each color once.
  return CHARACTER_COLORS[(wrappedPosition * 7) % count];
}

// Letter tile text: the first two characters of the title (a one-character name shows one).
export const cellLetters = (title: string): string => [...title.trim()].slice(0, 2).join("");
