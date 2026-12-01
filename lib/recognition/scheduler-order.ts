import type { RecognitionIssue, RecognizedBoss } from "./types";

// The browser core can check order without another request. A test compares this to the CSV.
export const schedulerBossOrder = [
  "자쿰", "매그너스", "파풀라투스", "피에르", "반반", "블러디퀸", "벨룸", "스우", "데미안",
  "가디언 엔젤 슬라임", "루시드", "윌", "더스크", "진 힐라", "듄켈", "선택받은 세렌",
  "감시자 칼로스", "최초의 대적자", "카링", "찬란한 흉성", "벨로나", "림보", "발드릭스", "유피테르",
] as const;

const order = new Map<string, number>(schedulerBossOrder.map((name, i) => [name, i]));

export function bossOrderIssues(bosses: readonly RecognizedBoss[]): RecognitionIssue[] {
  const positions = bosses.map(({ name }) => name === null ? undefined : order.get(name));
  const contradicting = new Set<number>();
  positions.forEach((position, i) => {
    if (position === undefined) return;
    for (let j = 0; j < i; j++) {
      const earlier = positions[j];
      if (earlier !== undefined && earlier > position) {
        contradicting.add(bosses[j].row);
        contradicting.add(bosses[i].row);
      }
    }
  });
  return bosses.filter(({ row }) => contradicting.has(row)).map(({ row }) =>
    ({ row, field: "bossName", reason: "ambiguous" }),
  );
}
