"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Fragment, useEffect, useState, useTransition, type CSSProperties } from "react";
import { findCatalogRow, type CatalogRow } from "../../lib/catalog";
import { defaultCharacterColor } from "../../lib/ui/boss-cell";
import { koMessage } from "../../lib/ui/messages";
import { boxStates, formatMinutes, hasAnyTodos, nextTodayCount, parseMinutesInput } from "../../lib/ui/week-ui";
import { BossCell } from "../components/BossCell";
import { IconTile } from "../components/IconTile";
import { Section } from "../components/Shell";
import { setCountAction, setDoneAction, setMinutesAction } from "./actions";
import type { WeekData, WeekGroup, WeekPeriod, WeekTodo } from "./types";

type Report = (message: string | null) => void;

function useRefresh() {
  const router = useRouter();
  const [, start] = useTransition();
  return () => start(() => router.refresh());
}

const failText = (r: { field?: string; message: string }) => koMessage(r.field, r.message);

function MinutesChip({ todo, runDate, report }: { todo: WeekTodo; runDate: string; report: Report }) {
  const refresh = useRefresh();
  const current = todo.last_run_date === runDate ? todo.last_run_minutes : null;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save() {
    const parsed = parseMinutesInput(text);
    if (!parsed.ok) return setBad(true);
    setBusy(true);
    const r = await setMinutesAction(todo.id, runDate, parsed.value);
    setBusy(false);
    if (r.ok) {
      report(null);
      setOpen(false);
      refresh();
    } else report(failText(r));
  }

  if (!open) {
    return (
      <button type="button" className="pd-chipbtn" aria-label={`${todo.title} 걸린 시간`} onClick={() => { setText(current === null ? "" : String(current)); setBad(false); setOpen(true); }}>
        {current === null ? "분" : current}
      </button>
    );
  }
  return (
    <form className="pd-minform" onSubmit={(e) => { e.preventDefault(); save(); }}>
      <input aria-label="분" inputMode="numeric" value={text} onChange={(e) => { setText(e.target.value); setBad(false); }} aria-invalid={bad} autoFocus />
      <button type="submit" className="pd-sq" aria-label="저장" disabled={busy}>✓</button>
      <button type="button" className="pd-sq" aria-label="취소" onClick={() => setOpen(false)}>↩</button>
    </form>
  );
}

type Item = { t: WeekTodo; monthly: boolean };
type Icons = Record<string, string>;
type Ctx = { today: string; only: boolean; catalog: CatalogRow[]; icons: Icons };

function WeekTile({ todo, monthly, owner, today, open, onOpen, report, catalog, icons }: {
  todo: WeekTodo; monthly: boolean; owner: string; today: string; open: boolean; onOpen: () => void; report: Report; catalog: CatalogRow[]; icons: Icons;
}) {
  const refresh = useRefresh();
  const [optimistic, setOptimistic] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (optimistic !== null && todo.is_done === optimistic) setOptimistic(null);
  }, [todo.is_done, optimistic]);

  const cumulative = todo.target_count > 1;
  const done = cumulative ? todo.is_done : (optimistic ?? todo.is_done);
  const party = todo.party_size && todo.party_size > 1 ? todo.party_size : 0;
  const state = cumulative ? `${todo.done_n}/${todo.target_count}` : done ? "완료" : "";
  const label = [owner, todo.title, todo.expected_minutes ? `${todo.expected_minutes}분` : "", party ? `${party}인` : "", state].filter(Boolean).join(", ");
  const runDate = cumulative ? (todo.today_done ? today : null) : done && todo.last_run_date ? todo.last_run_date : null;

  async function click() {
    if (cumulative) return onOpen();
    if (busy) return;
    const next = !done;
    setOptimistic(next);
    setBusy(true);
    report(null);
    const r = await setDoneAction(todo.id, next);
    setBusy(false);
    if (r.ok) refresh();
    else {
      setOptimistic(null);
      report(failText(r));
    }
  }

  return (
    <div className="pd-wtile">
      <BossCell
        title={todo.title} label={label} kind={todo.kind === "boss" ? "boss" : todo.kind === "mission" ? "mission" : "other"} monthly={monthly}
        done={done} count={cumulative ? `${todo.done_n}/${todo.target_count}` : undefined}
        reward={todo.kind === "boss" ? findCatalogRow(catalog, todo.title) ?? null : null} party={party || 1} icons={icons}
        busy={busy} pressed={cumulative ? undefined : done} expanded={cumulative ? open : undefined} onClick={click}
      />
      {runDate && <MinutesChip todo={todo} runDate={runDate} report={report} />}
    </div>
  );
}

function BoxEditor({ todo, onClose, report }: { todo: WeekTodo; onClose: () => void; report: Report }) {
  const refresh = useRefresh();
  const [draft, setDraft] = useState(todo.today_units);
  const [busy, setBusy] = useState(false);
  const locked = todo.other_days_units;
  const boxes = boxStates(todo.target_count, locked, draft);
  const total = boxes.filter((b) => b !== "empty").length;

  async function confirm() {
    setBusy(true);
    const r = await setCountAction(todo.id, boxes.filter((b) => b === "filled").length);
    setBusy(false);
    if (r.ok) {
      report(null);
      onClose();
      refresh();
    } else report(failText(r));
  }

  return (
    <div className="pd-boxes" role="group" aria-label={`${todo.title} ${total}/${todo.target_count}`}>
      <span className="pd-boxlist">
        {boxes.map((b, i) =>
          b === "locked" ? (
            <button key={i} type="button" className="pd-box" data-state="locked" aria-disabled="true" aria-label={`${i + 1} 잠김`}>✓</button>
          ) : (
            <button key={i} type="button" className="pd-box" data-state={b} aria-pressed={b === "filled"} aria-label={`${i + 1}`} disabled={busy} onClick={() => setDraft(nextTodayCount(draft, i, locked, todo.target_count))}>
              {b === "filled" ? "✓" : null}
            </button>
          ),
        )}
      </span>
      <span className="pd-dim">{total}/{todo.target_count}</span>
      <button type="button" className="pd-pill" disabled={busy} onClick={confirm}>확정</button>
      <button type="button" className="pd-pill" disabled={busy} onClick={onClose}>취소</button>
    </div>
  );
}

// Weekly items first, then a thin divider and the monthly ones (the monthly boss is the last cell of the boss row).
function TileRow({ items, owner, ctx }: { items: Item[]; owner: string; ctx: Ctx }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const shown = ctx.only ? items.filter((i) => !i.t.is_done) : items;
  if (!shown.length) return null;
  const editor = shown.find((i) => i.t.id === editing && i.t.target_count > 1)?.t;
  return (
    <div className="pd-wrowbox">
      <div className="pd-wrow">
        {shown.map(({ t, monthly }, n) => (
          <Fragment key={t.id}>
            {monthly && n > 0 && !shown[n - 1].monthly && <span className="pd-sep" aria-hidden="true" />}
            <WeekTile todo={t} monthly={monthly} owner={owner} today={ctx.today} open={editing === t.id} onOpen={() => setEditing(editing === t.id ? null : t.id)} report={setMessage} catalog={ctx.catalog} icons={ctx.icons} />
          </Fragment>
        ))}
      </div>
      {editor && <BoxEditor key={editor.id} todo={editor} onClose={() => setEditing(null)} report={setMessage} />}
      {message && <p className="pd-err" role="status">{message}</p>}
    </div>
  );
}

// One card per character: its weekly and monthly groups together.
type Card = { key: string; name: string; weekly?: WeekGroup; monthly?: WeekGroup };

function mergeCards(data: WeekData): Card[] {
  const cards = new Map<string, Card>();
  for (const [field, period] of [["weekly", data.weekly], ["monthly", data.monthly]] as const) {
    for (const g of period.groups) {
      const key = g.character?.id ?? "account";
      const card = cards.get(key) ?? { key, name: g.character?.name ?? "계정" };
      card[field] = g;
      cards.set(key, card);
    }
  }
  return [...cards.values()];
}

const pair = (c: Card, pick: (g: WeekGroup) => WeekTodo[]): Item[] => [
  ...(c.weekly ? pick(c.weekly).map((t) => ({ t, monthly: false })) : []),
  ...(c.monthly ? pick(c.monthly).map((t) => ({ t, monthly: true })) : []),
];

// `color` is not stored yet (default by position); the picker comes with the database column.
function CharacterCardView({ card, color, ctx }: { card: Card; color?: string; ctx: Ctx }) {
  const groups = [card.weekly, card.monthly].filter((g): g is WeekGroup => !!g);
  const done = groups.reduce((n, g) => n + g.totals.done_todos, 0);
  const total = groups.reduce((n, g) => n + g.totals.total_todos, 0);
  const remaining = groups.reduce((n, g) => n + g.totals.remaining_minutes, 0);
  const rows = [pair(card, (g) => g.bosses), pair(card, (g) => g.missions), pair(card, (g) => g.others)];
  return (
    <article className="pd-char" aria-label={card.name} style={color ? ({ "--cc": color } as CSSProperties) : undefined}>
      <div className="pd-portrait">
        <IconTile label={card.name} size={72} />
        <span className="pd-job" title={card.name}>{card.name}</span>
      </div>
      <div className="pd-right">
        <p className="pd-sum">
          <span className="pd-sr">{`완료 ${done}/${total}, 남은 ${formatMinutes(remaining)}`}</span>
          <span aria-hidden="true">☑ {done}/{total}</span>
          <span aria-hidden="true">⏱ {formatMinutes(remaining)}</span>
        </p>
        {rows.map((items, i) => <TileRow key={i} items={items} owner={card.name} ctx={ctx} />)}
      </div>
    </article>
  );
}

export function WeekView({ data, catalog, icons }: { data: WeekData; catalog: CatalogRow[]; icons: Icons }) {
  const [only, setOnly] = useState(false);
  const periods = [data.weekly, data.monthly];

  if (!hasAnyTodos(periods)) {
    return (
      <Section no="01" title="주간">
        <p>
          <Link href="/register">수정</Link>
          <span className="pd-dim"> 항목이 없습니다</span>
        </p>
      </Section>
    );
  }
  const left = data.totals.remaining_todos;
  const ctx: Ctx = { today: data.today, only, catalog, icons };
  const cards = mergeCards(data).filter((c) => !only || [c.weekly, c.monthly].some((g) => g && [...g.bosses, ...g.missions, ...g.others].some((t) => !t.is_done)));
  return (
    <>
      <div className="pd-strip">
        <span>남은 {left}개 · {formatMinutes(data.totals.remaining_minutes)}</span>
        <button type="button" className="pd-pill" aria-pressed={only} onClick={() => setOnly(!only)}>남은 것만</button>
      </div>
      {only && left === 0 && <p className="pd-dim">모두 완료</p>}
      {cards.map((c, i) => <CharacterCardView key={c.key} card={c} color={defaultCharacterColor(i)} ctx={ctx} />)}
    </>
  );
}
