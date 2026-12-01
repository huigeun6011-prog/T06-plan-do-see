import type { Change, EntryFields } from "../changes";

// The browser-side draft: nothing is sent until `반영`. Pure helpers, no React.
export type TodoDraft = { done?: boolean; units?: number; minutes?: number | null };
export type NewChar = { tempId: string; name: string; color: string | null };
export type NewEntry = { tempId: string; ownerId: string; fields: EntryFields };

export type Draft = {
  v: 1;
  todos: Record<string, TodoDraft>;
  chars: { added: NewChar[]; rename: Record<string, string>; color: Record<string, string | null>; hidden: string[]; order: string[] | null };
  entries: { added: NewEntry[]; edit: Record<string, Partial<EntryFields>>; deleted: string[]; order: Record<string, string[]> };
};

export const DRAFT_KEY = "pd-draft-v1";
export const emptyDraft = (): Draft => ({
  v: 1, todos: {}, chars: { added: [], rename: {}, color: {}, hidden: [], order: null }, entries: { added: [], edit: {}, deleted: [], order: {} },
});

// What the server last told us; the draft is compared against it.
export type BaseTodo = { is_done: boolean; target_count: number; today_units: number; minutes: number | null };
export type BaseEntry = { rootId: string; version: string; ownerId: string; fields: EntryFields };
export type Baseline = {
  today: string;
  chars: { id: string; name: string; color: string | null }[]; // in server order
  entries: BaseEntry[]; // in server order
  todos: Record<string, BaseTodo>;
};

export type Keyed = { change: Change; key: string };

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// Draft -> Change[]. Characters first, then registrations, then checks; a change equal to the baseline produces nothing.
export function toChanges(draft: Draft, base: Baseline): Keyed[] {
  const out: Keyed[] = [];
  const push = (key: string, change: Change) => out.push({ key, change });
  const hidden = new Set(draft.chars.hidden);
  const known = new Map(base.chars.map((c) => [c.id, c]));

  for (const c of draft.chars.added) if (!hidden.has(c.tempId)) push(`char.add:${c.tempId}`, { op: "character.add", tempId: c.tempId, name: c.name, color: c.color });
  for (const [id, name] of Object.entries(draft.chars.rename)) if (known.has(id) && !hidden.has(id) && known.get(id)!.name !== name) push(`char.rename:${id}`, { op: "character.rename", characterId: id, name });
  for (const [id, color] of Object.entries(draft.chars.color)) if (known.has(id) && !hidden.has(id) && known.get(id)!.color !== color) push(`char.color:${id}`, { op: "character.color", characterId: id, color });
  for (const id of draft.chars.hidden) if (known.has(id)) push(`char.hide:${id}`, { op: "character.hide", characterId: id });
  if (draft.chars.order) {
    const ids = draft.chars.order.filter((id) => !hidden.has(id));
    const before = base.chars.map((c) => c.id).filter((id) => !hidden.has(id));
    if (!same(ids, before)) push("chars.order", { op: "characters.order", ids });
  }

  const gone = new Set(draft.entries.deleted);
  const baseEntry = new Map(base.entries.map((e) => [e.rootId, e]));
  for (const e of draft.entries.added) {
    if (hidden.has(e.ownerId)) continue;
    push(`entry.add:${e.tempId}`, { op: "entry.add", tempId: e.tempId, characterId: e.ownerId, fields: e.fields });
  }
  for (const [rootId, patch] of Object.entries(draft.entries.edit)) {
    const b = baseEntry.get(rootId);
    if (!b || gone.has(rootId)) continue;
    const diff = Object.fromEntries(Object.entries(patch).filter(([k, v]) => !same(v, b.fields[k as keyof EntryFields])));
    if (Object.keys(diff).length) push(`entry.edit:${rootId}`, { op: "entry.edit", rootId, expectedVersion: b.version, fields: diff });
  }
  for (const rootId of draft.entries.deleted) if (baseEntry.has(rootId)) push(`entry.delete:${rootId}`, { op: "entry.delete", rootId });
  for (const [owner, ids] of Object.entries(draft.entries.order)) {
    if (hidden.has(owner)) continue;
    const final = ids.filter((id) => !gone.has(id));
    const before = base.entries.filter((e) => e.ownerId === owner && !gone.has(e.rootId)).map((e) => e.rootId);
    if (!same(final, before)) push(`entries.order:${owner}`, { op: "entries.order", characterId: owner, rootIds: final });
  }

  for (const [todoId, t] of Object.entries(draft.todos)) {
    const b = base.todos[todoId];
    if (!b) continue;
    if (t.done !== undefined && t.done !== b.is_done) push(`todo.done:${todoId}`, { op: "todo.done", todoId, done: t.done, runDate: base.today });
    if (t.units !== undefined && t.units !== b.today_units) push(`todo.units:${todoId}`, { op: "todo.units", todoId, units: t.units, runDate: base.today });
    if (t.minutes !== undefined && t.minutes !== b.minutes) push(`todo.minutes:${todoId}`, { op: "todo.minutes", todoId, runDate: base.today, minutes: t.minutes });
  }
  return out;
}

export const changeCount = (draft: Draft, base: Baseline): number => toChanges(draft, base).length;

// Remove what was applied (by key) and swap temp ids for real ones everywhere in what is left.
export function afterApply(draft: Draft, okKeys: string[], ids: Record<string, string>): Draft {
  const d: Draft = JSON.parse(JSON.stringify(draft));
  const ok = new Set(okKeys);
  d.chars.added = d.chars.added.filter((c) => !ok.has(`char.add:${c.tempId}`));
  d.entries.added = d.entries.added.filter((e) => !ok.has(`entry.add:${e.tempId}`));
  for (const k of ok) {
    const i = k.indexOf(":");
    const op = i < 0 ? k : k.slice(0, i);
    const rest = i < 0 ? "" : k.slice(i + 1);
    if (op === "char.rename") delete d.chars.rename[rest];
    else if (op === "char.color") delete d.chars.color[rest];
    else if (op === "char.hide") d.chars.hidden = d.chars.hidden.filter((x) => x !== rest);
    else if (op === "chars.order") d.chars.order = null;
    else if (op === "entry.edit") delete d.entries.edit[rest];
    else if (op === "entry.delete") d.entries.deleted = d.entries.deleted.filter((x) => x !== rest);
    else if (op === "entries.order") delete d.entries.order[rest];
    else if (op.startsWith("todo.")) {
      const t = d.todos[rest];
      if (t) {
        delete t[op.slice(5) as keyof TodoDraft];
        if (!Object.keys(t).length) delete d.todos[rest];
      }
    }
  }
  let json = JSON.stringify(d);
  for (const [temp, real] of Object.entries(ids)) json = json.replaceAll(`"${temp}"`, `"${real}"`);
  return JSON.parse(json);
}

// A value equal to the baseline removes its key, so the draft stays minimal.
export function setTodo(draft: Draft, base: Baseline, todoId: string, patch: TodoDraft): Draft {
  const b = base.todos[todoId];
  const t: TodoDraft = { ...draft.todos[todoId], ...patch };
  if (b) {
    if (t.done === b.is_done) delete t.done;
    if (t.units === b.today_units) delete t.units;
    if (t.minutes === b.minutes) delete t.minutes;
  }
  const todos = { ...draft.todos };
  if (Object.keys(t).length) todos[todoId] = t;
  else delete todos[todoId];
  return { ...draft, todos };
}

// The draft without any trace of no-ops: a value equal to what is saved, an order equal to the saved order, and
// references to things that no longer exist (an added then deleted entry or character) are removed.
export function normalizeDraft(draft: Draft, base: Baseline): Draft {
  const d: Draft = JSON.parse(JSON.stringify(draft));
  const baseChar = new Map(base.chars.map((c) => [c.id, c]));
  const baseEntry = new Map(base.entries.map((e) => [e.rootId, e]));

  for (const [id, t] of Object.entries(d.todos)) {
    const b = base.todos[id];
    if (b) {
      if (t.done === b.is_done) delete t.done;
      if (t.units === b.today_units) delete t.units;
      if (t.minutes === b.minutes) delete t.minutes;
    }
    if (!Object.keys(t).length) delete d.todos[id];
  }

  for (const id of Object.keys(d.chars.rename)) if (!baseChar.has(id) || d.chars.rename[id] === baseChar.get(id)!.name) delete d.chars.rename[id];
  for (const id of Object.keys(d.chars.color)) if (!baseChar.has(id) || d.chars.color[id] === baseChar.get(id)!.color) delete d.chars.color[id];
  d.chars.hidden = d.chars.hidden.filter((id) => baseChar.has(id));
  const knownChars = new Set([...baseChar.keys(), ...d.chars.added.map((c) => c.tempId)]);
  if (d.chars.order) {
    const ids = d.chars.order.filter((id) => knownChars.has(id));
    d.chars.order = same(ids, base.chars.map((c) => c.id)) ? null : ids;
  }

  for (const [id, patch] of Object.entries(d.entries.edit)) {
    const b = baseEntry.get(id);
    if (!b) { delete d.entries.edit[id]; continue; }
    for (const k of Object.keys(patch) as (keyof EntryFields)[]) if (same(patch[k], b.fields[k])) delete patch[k];
    if (!Object.keys(patch).length) delete d.entries.edit[id];
  }
  d.entries.deleted = d.entries.deleted.filter((id) => baseEntry.has(id));
  for (const [owner, order] of Object.entries(d.entries.order)) {
    const known = new Set([...base.entries.filter((e) => e.ownerId === owner).map((e) => e.rootId), ...d.entries.added.filter((e) => e.ownerId === owner).map((e) => e.tempId)]);
    const ids = order.filter((id) => known.has(id));
    if (!knownChars.has(owner) || same(ids, base.entries.filter((e) => e.ownerId === owner).map((e) => e.rootId))) delete d.entries.order[owner];
    else d.entries.order[owner] = ids;
  }
  return d;
}

// A new entry is edited in place; a registered one through `edit`.
export function editEntry(draft: Draft, rootId: string, patch: Partial<EntryFields>): Draft {
  const added = draft.entries.added.find((e) => e.tempId === rootId);
  if (added) return { ...draft, entries: { ...draft.entries, added: draft.entries.added.map((e) => (e === added ? { ...e, fields: { ...e.fields, ...patch } } : e)) } };
  return { ...draft, entries: { ...draft.entries, edit: { ...draft.entries.edit, [rootId]: { ...draft.entries.edit[rootId], ...patch } } } };
}

// Delete: a new entry just disappears; a registered one is marked (undo = unmark).
export function deleteEntry(draft: Draft, rootId: string, on: boolean): Draft {
  if (draft.entries.added.some((e) => e.tempId === rootId)) {
    return on ? { ...draft, entries: { ...draft.entries, added: draft.entries.added.filter((e) => e.tempId !== rootId) } } : draft;
  }
  const deleted = draft.entries.deleted.filter((x) => x !== rootId);
  return { ...draft, entries: { ...draft.entries, deleted: on ? [...deleted, rootId] : deleted } };
}

export function moveInList<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return list;
  const out = [...list];
  out.splice(to, 0, out.splice(from, 1)[0]);
  return out;
}

export function parseDraft(text: string | null): Draft | null {
  if (!text) return null;
  try {
    const d = JSON.parse(text);
    return d && d.v === 1 && d.todos && d.chars && d.entries ? (d as Draft) : null;
  } catch {
    return null;
  }
}
