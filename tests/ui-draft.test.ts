import { describe, expect, it } from "vitest";
import type { EntryFields } from "../lib/changes";
import { afterApply, deleteEntry, editEntry, emptyDraft, moveInList, parseDraft, setTodo, toChanges, type Baseline } from "../lib/ui/draft";

const f = (o: Partial<EntryFields> = {}): EntryFields => ({ kind: "boss", title: "하드 스우", minutes: 10, partySize: 1, rewardMeso: 100, doping: "base", memo: "", targetCount: 1, cycle: "weekly", ...o });
const base: Baseline = {
  today: "2026-12-01",
  chars: [{ id: "c1", name: "비숍", color: null }, { id: "c2", name: "아델", color: "#b5e0c8" }],
  entries: [{ rootId: "e1", version: "v1", ownerId: "c1", fields: f() }, { rootId: "e2", version: "v2", ownerId: "c1", fields: f({ title: "미션", kind: "mission" }) }],
  todos: { t1: { is_done: false, target_count: 1, today_units: 0, minutes: null }, t2: { is_done: false, target_count: 6, today_units: 1, minutes: 20 } },
};
const ops = (d: ReturnType<typeof emptyDraft>) => toChanges(d, base).map((k) => k.change.op);

describe("toChanges", () => {
  it("is empty for an empty draft", () => expect(ops(emptyDraft())).toEqual([]));

  it("checks, counters and minutes use today's runDate; equal values cancel out", () => {
    let d = setTodo(emptyDraft(), base, "t1", { done: true });
    d = setTodo(d, base, "t2", { units: 3, minutes: 25 });
    expect(toChanges(d, base).map((k) => k.change)).toEqual([
      { op: "todo.done", todoId: "t1", done: true, runDate: "2026-12-01" },
      { op: "todo.units", todoId: "t2", units: 3, runDate: "2026-12-01" },
      { op: "todo.minutes", todoId: "t2", runDate: "2026-12-01", minutes: 25 },
    ]);
    d = setTodo(setTodo(d, base, "t1", { done: false }), base, "t2", { units: 1, minutes: 20 });
    expect(d.todos).toEqual({});
    expect(ops(d)).toEqual([]);
  });

  it("entry edit carries the version and only the differing fields", () => {
    const d = editEntry(emptyDraft(), "e1", { minutes: 12, title: "하드 스우" });
    expect(toChanges(d, base)[0].change).toEqual({ op: "entry.edit", rootId: "e1", expectedVersion: "v1", fields: { minutes: 12 } });
    expect(ops(editEntry(emptyDraft(), "e1", { minutes: 10 }))).toEqual([]);
  });

  it("delete wins over edit; a new entry that is deleted vanishes", () => {
    const d = deleteEntry(editEntry(emptyDraft(), "e1", { minutes: 12 }), "e1", true);
    expect(ops(d)).toEqual(["entry.delete"]);
    const n = { ...emptyDraft(), entries: { ...emptyDraft().entries, added: [{ tempId: "tmp1", ownerId: "c1", fields: f() }] } };
    expect(ops(n)).toEqual(["entry.add"]);
    expect(ops(deleteEntry(n, "tmp1", true))).toEqual([]);
    expect(ops(deleteEntry(deleteEntry(emptyDraft(), "e1", true), "e1", false))).toEqual([]);
  });

  it("order is sent only when it changed, one per owner, without deleted ones", () => {
    const same = { ...emptyDraft(), entries: { ...emptyDraft().entries, order: { c1: ["e1", "e2"] } } };
    expect(ops(same)).toEqual([]);
    const moved = { ...same, entries: { ...same.entries, order: { c1: ["e2", "e1"] } } };
    expect(toChanges(moved, base)[0].change).toEqual({ op: "entries.order", characterId: "c1", rootIds: ["e2", "e1"] });
    expect(ops(deleteEntry(moved, "e2", true))).toEqual(["entry.delete"]);
  });

  it("characters: add with tempId, rename, color, hide, order", () => {
    const d = { ...emptyDraft(), chars: { added: [{ tempId: "tmpC", name: "새", color: null }], rename: { c1: "비숍2", c2: "아델" }, color: { c1: "#f6bfcb" }, hidden: [], order: ["c2", "c1"] } };
    expect(ops(d)).toEqual(["character.add", "character.rename", "character.color", "characters.order"]);
    const hid = { ...d, chars: { ...d.chars, hidden: ["c1"] } };
    expect(ops(hid)).toEqual(["character.add", "character.hide"]);
  });
});

describe("afterApply", () => {
  it("drops applied parts and swaps temp ids", () => {
    const d = { ...emptyDraft(), chars: { ...emptyDraft().chars, added: [{ tempId: "tmpC", name: "새", color: null }] }, entries: { ...emptyDraft().entries, added: [{ tempId: "tmpE", ownerId: "tmpC", fields: f() }], order: { tmpC: ["tmpE"] } }, todos: { t1: { done: true } } };
    const next = afterApply(d, ["char.add:tmpC", "todo.done:t1"], { tmpC: "c9" });
    expect(next.chars.added).toEqual([]);
    expect(next.todos).toEqual({});
    expect(next.entries.added[0].ownerId).toBe("c9");
    expect(next.entries.order).toEqual({ c9: ["tmpE"] });
  });
});

it("moveInList and parseDraft", () => {
  expect(moveInList([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
  expect(moveInList([1, 2, 3], 0, 5)).toEqual([1, 2, 3]);
  expect(parseDraft("nope")).toBeNull();
  expect(parseDraft(JSON.stringify({ v: 2 }))).toBeNull();
  expect(parseDraft(JSON.stringify(emptyDraft()))).toEqual(emptyDraft());
});

import { normalizeDraft } from "../lib/ui/draft";
describe("normalizeDraft: no-ops leave no trace", () => {
  const f = { kind: "boss" as const, title: "하드 스우", minutes: 10, partySize: 1, rewardMeso: 1, doping: "base", memo: "", targetCount: 1, cycle: "weekly" as const };
  const b = {
    today: "2026-12-01", chars: [{ id: "c1", name: "A", color: "#111" }, { id: "c2", name: "B", color: null }],
    entries: [{ rootId: "e1", version: "v", ownerId: "c1", fields: f }, { rootId: "e2", version: "v", ownerId: "c1", fields: { ...f, title: "x" } }],
    todos: { t1: { is_done: false, target_count: 1, today_units: 0, minutes: null } },
  };
  const empty = emptyDraft();
  it("an edit that returns to the saved value is dropped (clock off and on)", () => {
    const d = normalizeDraft({ ...empty, entries: { ...empty.entries, edit: { e1: { minutes: 10, memo: "m" } } } }, b);
    expect(d.entries.edit).toEqual({ e1: { memo: "m" } });
    expect(normalizeDraft({ ...empty, entries: { ...empty.entries, edit: { e1: { minutes: 10 } } } }, b)).toEqual(empty);
  });
  it("rename, color, order and todo reverts", () => {
    const d = { ...empty, todos: { t1: { done: false, units: 0, minutes: null } },
      chars: { ...empty.chars, rename: { c1: "A" }, color: { c1: "#111", c2: null }, order: ["c1", "c2"] } };
    expect(normalizeDraft(d, b)).toEqual(empty);
    expect(normalizeDraft({ ...d, chars: { ...d.chars, rename: { c1: "Z" }, order: ["c2", "c1"] } }, b).chars).toMatchObject({ rename: { c1: "Z" }, order: ["c2", "c1"] });
  });
  it("entry order back to the saved one is dropped; an added then deleted entry leaves nothing", () => {
    expect(normalizeDraft({ ...empty, entries: { ...empty.entries, order: { c1: ["e1", "e2"] } } }, b)).toEqual(empty);
    const gone = { ...empty, entries: { ...empty.entries, order: { c1: ["e1", "e2", "tmp-x"] } } };
    expect(normalizeDraft(gone, b)).toEqual(empty);
    expect(normalizeDraft({ ...empty, entries: { ...empty.entries, order: { c1: ["e2", "e1"] } } }, b).entries.order).toEqual({ c1: ["e2", "e1"] });
  });
  it("an added then removed character leaves no order or entry references", () => {
    const d = { ...empty, chars: { ...empty.chars, order: ["c1", "c2", "tmp-c"] }, entries: { ...empty.entries, order: { "tmp-c": ["tmp-e"] } } };
    expect(normalizeDraft(d, b)).toEqual(empty);
  });
});
