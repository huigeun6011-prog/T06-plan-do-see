// Pure helpers for the this-week screen.

export const NOTICE = "지금은 로그인이 없어 링크를 아는 사람은 누구나 볼 수 있습니다. 남이 봐도 괜찮은 내용만 넣으세요";

// 37 -> "37분", 80 -> "1시간 20분", 120 -> "2시간", 0 -> "0분".
export function formatMinutes(n: number): string {
  const m = Math.max(0, Math.round(Number.isFinite(n) ? n : 0));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r}분`;
  return r === 0 ? `${h}시간` : `${h}시간 ${r}분`;
}

type GroupLike = { bosses: unknown[]; missions: unknown[]; others: unknown[] };

export const hasAnyTodos = (periods: { groups: GroupLike[] }[]): boolean =>
  periods.some((p) => p.groups.some((g) => g.bosses.length + g.missions.length + g.others.length > 0));

// Items in the saved entry order (weekly and monthly entries mixed as the character saved them); unknown ones keep their place at the end.
export function orderBySaved<T>(items: T[], entryId: (t: T) => string | null, rank: ReadonlyMap<string, number>): T[] {
  const r = (t: T) => rank.get(entryId(t) ?? "") ?? Number.MAX_SAFE_INTEGER;
  return items.map((t, i) => [t, i] as const).sort((a, b) => r(a[0]) - r(b[0]) || a[1] - b[1]).map(([t]) => t);
}
