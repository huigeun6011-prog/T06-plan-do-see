import { catalogTitle, findCatalogRow, rewardFor, type CatalogRow } from "../catalog";
import type { EntryFields } from "../changes";
import { MAX_WEEKLY_BOSSES_PER_CHARACTER } from "../limits";
import type { SchedulerResult } from "../recognition/types";

export const IMPORT_MINUTES = 20; // time of a boss created by the import (time ON)

export type ImportNotice =
  | { kind: "ok"; filled: number; skipped: number }
  | { kind: "error"; reason: "invalid-image" | "unsupported-layout" | "panel-not-found" | "not-an-image" };

// order = the final boss order: an entry id (kept) or a number (index into `add`), in the screenshot's row order.
export type ImportPlan = { keep: string[]; remove: string[]; add: EntryFields[]; order: (string | number)[]; skipped: number; notice: ImportNotice };

type OwnerEntry = { id: string; deleted: boolean; fields: EntryFields };

const nothing = (notice: ImportNotice): ImportPlan => ({ keep: [], remove: [], add: [], order: [], skipped: 0, notice });

// The recognized list becomes the character's boss list (missions are never touched). Pure: the caller applies it to the draft.
export function planSchedulerImport(result: SchedulerResult, entries: OwnerEntry[], catalog: CatalogRow[]): ImportPlan {
  if (result.status === "error") return nothing({ kind: "error", reason: result.reason });

  let skipped = 0;
  const wanted = new Map<string, CatalogRow>(); // title -> catalog row, in recognized order, each boss once
  for (const b of result.bosses) {
    const row = b.name && b.difficulty ? findCatalogRow(catalog, `${b.difficulty} ${b.name}`) : undefined;
    if (!row) skipped++;
    else wanted.set(catalogTitle(row), row);
  }
  // Nothing readable must never wipe the list.
  if (!wanted.size) return nothing({ kind: "error", reason: "panel-not-found" });

  const monthlyRecognized = [...wanted.values()].some((r) => r.cycle === "monthly");
  const live = entries.filter((e) => !e.deleted && e.fields.kind === "boss");
  const keep: string[] = [];
  const remove: string[] = [];
  const present = new Set<string>();
  const keptId = new Map<string, string>(); // title -> kept entry id
  for (const e of live) {
    const same = wanted.has(e.fields.title);
    if (same || (e.fields.cycle === "monthly" && !monthlyRecognized)) {
      keep.push(e.id);
      if (same) { present.add(e.fields.title); if (!keptId.has(e.fields.title)) keptId.set(e.fields.title, e.id); }
    } else remove.push(e.id);
  }

  let weekly = live.filter((e) => keep.includes(e.id) && e.fields.cycle === "weekly").length;
  const add: EntryFields[] = [];
  const added = new Map<string, number>(); // title -> index in add
  for (const [title, r] of wanted) {
    if (present.has(title)) continue;
    if (r.cycle === "weekly" && weekly >= MAX_WEEKLY_BOSSES_PER_CHARACTER) { skipped++; continue; } // over the limit: extra ones are skipped
    if (r.cycle === "weekly") weekly++;
    added.set(title, add.length);
    add.push({ kind: "boss", title, minutes: IMPORT_MINUTES, partySize: 1, rewardMeso: rewardFor(r.price, 1), doping: "base", memo: "", targetCount: 1, cycle: r.cycle });
  }
  // Screenshot rows first (row 1 first); kept bosses that are not in the list (the monthly one) follow in their old order.
  const order: (string | number)[] = [];
  for (const title of wanted.keys()) {
    const id = keptId.get(title);
    const idx = added.get(title);
    if (id !== undefined) order.push(id);
    else if (idx !== undefined) order.push(idx);
  }
  for (const id of keep) if (!order.includes(id)) order.push(id);
  return { keep, remove, add, order, skipped, notice: { kind: "ok", filled: present.size + add.length, skipped } };
}

export function noticeText(n: ImportNotice): string {
  if (n.kind === "ok") return `보스 ${n.filled}개를 채웠습니다${n.skipped ? `, ${n.skipped}줄은 읽지 못했습니다` : ""}`;
  return {
    "panel-not-found": "스케줄러 화면을 찾지 못했습니다",
    "unsupported-layout": "1920×1080 화면만 지원합니다",
    "invalid-image": "이미지를 읽을 수 없습니다",
    "not-an-image": "이미지 파일만 가능합니다",
  }[n.reason];
}
