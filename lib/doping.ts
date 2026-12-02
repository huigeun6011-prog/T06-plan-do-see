// Doping level of a boss: nested (콜렉터 includes 쌀먹's, 풀도핑 includes 콜렉터's). Stored in entry.doping as text;
// the old default `base` and any legacy free text read as 쌀먹, so existing rows need no migration.
export const DOPING_LEVELS = ["쌀먹", "콜렉터", "풀도핑"] as const;
export type DopingLevel = (typeof DOPING_LEVELS)[number];

export function dopingLevel(text: string | null | undefined): DopingLevel {
  return text === "콜렉터" || text === "풀도핑" ? text : "쌀먹";
}

export const dopingStored = (level: DopingLevel): string => (level === "쌀먹" ? "base" : level);

// 챔피언의 가호 (monthly 유챔 budget) is used by 콜렉터 and 풀도핑.
export const usesChampionCoin = (level: DopingLevel): boolean => level !== "쌀먹";

// Text for a cell's label/title: the level for the two higher ones, nothing for 쌀먹.
export const dopingTag = (text: string | null | undefined): string => (dopingLevel(text) === "쌀먹" ? "" : dopingLevel(text));
