import { catalogTitle, findCatalogRow, rewardFor, type CatalogRow } from "../catalog";
import type { EntryFields } from "../changes";
import { DEFAULT_BOSS_MINUTES, MAX_WEEKLY_BOSSES_PER_CHARACTER } from "../limits";
import type { SchedulerResult } from "../recognition/types";

export type ImportNotice =
  | { kind: "ok"; filled: number; removed: number; skipped: number }
  | { kind: "error"; reason: "invalid-image" | "unsupported-layout" | "panel-not-found" | "not-an-image" | "unreadable-rows" };

// order = the final boss order, in the screenshot's row order: an entry id (kept or restored) or a number (index into `add`).
export type ImportPlan = { keep: string[]; restore: string[]; remove: string[]; add: EntryFields[]; order: (string | number)[]; notice: ImportNotice };

type OwnerEntry = { id: string; deleted: boolean; fields: EntryFields };

const nothing = (notice: ImportNotice): ImportPlan => ({ keep: [], restore: [], remove: [], add: [], order: [], notice });
const DIFFICULTY_RANK = ["이지", "노멀", "하드", "카오스", "익스트림"];
const rank = (r: CatalogRow) => DIFFICULTY_RANK.indexOf(r.difficulty);

// The recognized list becomes the character's boss list (missions are never touched). Pure: the caller applies it to the draft.
// Anything unreadable in the result refuses the whole import: a partial list must not delete the rest.
export function planSchedulerImport(result: SchedulerResult, entries: OwnerEntry[], catalog: CatalogRow[]): ImportPlan {
  if (result.status === "error") return nothing({ kind: "error", reason: result.reason });
  if (result.status !== "ok" || result.issues.length) return nothing({ kind: "error", reason: "unreadable-rows" });

  // One boss once: the same boss at two difficulties keeps the highest (first position of the boss is kept).
  const byBoss = new Map<string, CatalogRow>();
  for (const b of result.bosses) {
    const row = b.name && b.difficulty ? findCatalogRow(catalog, `${b.difficulty} ${b.name}`) : undefined;
    if (!row) return nothing({ kind: "error", reason: "unreadable-rows" });
    const have = byBoss.get(row.boss);
    if (!have || rank(row) > rank(have)) byBoss.set(row.boss, row);
  }
  if (!byBoss.size) return nothing({ kind: "error", reason: "panel-not-found" }); // nothing recognized never wipes the list
  const wanted = new Map([...byBoss.values()].map((r) => [catalogTitle(r), r] as const)); // title -> row, in row order

  const monthlyRecognized = [...wanted.values()].some((r) => r.cycle === "monthly");
  const bosses = entries.filter((e) => e.fields.kind === "boss");
  const live = bosses.filter((e) => !e.deleted);
  const keep: string[] = [];
  const remove: string[] = [];
  const keptId = new Map<string, string>(); // title -> kept entry id
  for (const e of live) {
    const same = wanted.has(e.fields.title);
    if (same || (e.fields.cycle === "monthly" && !monthlyRecognized)) {
      keep.push(e.id);
      if (same && !keptId.has(e.fields.title)) keptId.set(e.fields.title, e.id);
    } else remove.push(e.id);
  }
  const deletedId = new Map<string, string>(); // title -> a boss deleted in the draft: restored instead of added again
  for (const e of bosses) if (e.deleted && !deletedId.has(e.fields.title)) deletedId.set(e.fields.title, e.id);

  let weekly = live.filter((e) => keep.includes(e.id) && e.fields.cycle === "weekly").length;
  const add: EntryFields[] = [];
  const restore: string[] = [];
  const placed = new Map<string, string | number>(); // title -> kept/restored id or index in add
  let skipped = 0;
  for (const [title, r] of wanted) {
    const id = keptId.get(title);
    if (id !== undefined) { placed.set(title, id); continue; }
    if (r.cycle === "weekly" && weekly >= MAX_WEEKLY_BOSSES_PER_CHARACTER) { skipped++; continue; } // over the limit
    if (r.cycle === "weekly") weekly++;
    const back = deletedId.get(title);
    if (back !== undefined) { restore.push(back); placed.set(title, back); continue; }
    placed.set(title, add.length);
    add.push({ kind: "boss", title, minutes: DEFAULT_BOSS_MINUTES, partySize: 1, rewardMeso: rewardFor(r.price, 1), doping: "base", memo: "", targetCount: 1, cycle: r.cycle });
  }
  // Screenshot rows first (row 1 first); kept bosses that are not in the list (the monthly one) follow in their old order.
  const order: (string | number)[] = [...placed.values()];
  for (const id of keep) if (!order.includes(id)) order.push(id);
  return { keep, restore, remove, add, order, notice: { kind: "ok", filled: placed.size, removed: remove.length, skipped } };
}

export function noticeText(n: ImportNotice): string {
  if (n.kind === "ok") return `보스 ${n.filled}개를 채웠습니다${n.removed ? `, ${n.removed}개 삭제 표시` : ""}${n.skipped ? `, ${n.skipped}개 제외` : ""}`;
  return {
    "panel-not-found": "스케줄러 화면을 찾지 못했습니다",
    "unsupported-layout": "2560×1440 스크린샷만 지원합니다",
    "invalid-image": "이미지를 읽을 수 없습니다",
    "not-an-image": "이미지 파일만 가능합니다",
    "unreadable-rows": "읽지 못한 줄이 있어 가져오지 않았습니다",
  }[n.reason];
}
