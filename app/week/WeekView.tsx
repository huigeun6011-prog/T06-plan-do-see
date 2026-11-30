"use client";
import Link from "next/link";
import { useState, type CSSProperties } from "react";
import { setTodo, type Baseline, type Draft } from "../../lib/ui/draft";
import { cycleCount, unitsToSend } from "../../lib/ui/pizza";
import { characterColors } from "../../lib/ui/summary-chart";
import { formatMinutes, hasAnyTodos, parseMinutesInput } from "../../lib/ui/week-ui";
import { isLockedDone } from "../../lib/ui/week-draft";
import { BossCell } from "../components/BossCell";
import { IconTile } from "../components/IconTile";
import { Section } from "../components/Shell";
import { SummaryPanel } from "../components/SummaryPanel";
import type { WeekData, WeekGroup, WeekTodo } from "./types";

export type Edits = { base: Baseline; setDraft: (f: (d: Draft) => Draft) => void; failed: Record<string, string> };
type Item = { t: WeekTodo; monthly: boolean };
type Ctx = Edits & { today: string; cut: Set<string> };

// The `분` chip: the minutes it took today; a change waits in the draft.
function MinutesChip({ todo, ctx }: { todo: WeekTodo; ctx: Ctx }) {
  const current = todo.last_run_date === ctx.today ? todo.last_run_minutes : null;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [bad, setBad] = useState(false);

  function save() {
    const parsed = parseMinutesInput(text);
    if (!parsed.ok) return setBad(true);
    ctx.setDraft((d) => setTodo(d, ctx.base, todo.id, { minutes: parsed.value }));
    setOpen(false);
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
      <button type="submit" className="pd-sq" aria-label="저장">✓</button>
      <button type="button" className="pd-sq" aria-label="취소" onClick={() => setOpen(false)}>↩</button>
    </form>
  );
}

function WeekTile({ todo, monthly, owner, ctx }: { todo: WeekTodo; monthly: boolean; owner: string; ctx: Ctx }) {
  const target = todo.target_count;
  const counter = target >= 2;
  const floor = todo.other_days_units;
  const count = Math.min(target, floor + todo.today_units);
  const done = todo.is_done;
  const locked = !counter && isLockedDone(todo);
  const state = counter ? `${count}/${target}` : done ? "완료" : "";
  const party = todo.party_size && todo.party_size > 1 ? todo.party_size : 0;
  const label = [owner, todo.title, todo.expected_minutes ? `${todo.expected_minutes}분` : "", party ? `${party}인` : "", state, locked ? "이전 날 기록" : ""].filter(Boolean).join(", ");
  const hasRun = counter ? todo.today_units > 0 : done && todo.last_run_date === ctx.today;
  const click = () =>
    ctx.setDraft((d) => setTodo(d, ctx.base, todo.id, counter ? { units: unitsToSend(floor, cycleCount(floor, count, target)) } : { done: !done }));
  const err = ctx.failed[todo.id];

  return (
    <div className="pd-wtile">
      <BossCell
        title={todo.title} label={err ? `${label}. ${err}` : label} kind={todo.kind === "boss" ? "boss" : todo.kind === "mission" ? "mission" : "other"} monthly={monthly}
        minutes={todo.expected_minutes} done={done} count={counter ? `${count}/${target}` : undefined}
        reward={todo.kind === "boss" ? { meso: todo.meso, ...todo.cubes } : null} imageUrl={todo.bossImageUrl} cut={!!todo.entry_id && ctx.cut.has(todo.entry_id)}
        pizza={counter ? { target, floor, units: todo.today_units } : undefined} locked={locked}
        pressed={counter ? undefined : done} mark={err ? "del" : undefined} onClick={click}
      />
      {hasRun && <MinutesChip todo={todo} ctx={ctx} />}
    </div>
  );
}

function TileRow({ items, owner, ctx }: { items: Item[]; owner: string; ctx: Ctx }) {
  if (!items.length) return null;
  return (
    <div className="pd-wrowbox">
      <div className="pd-wrow">
        {items.map(({ t, monthly }) => <WeekTile key={t.id} todo={t} monthly={monthly} owner={owner} ctx={ctx} />)}
      </div>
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
        <p className="pd-sr">{`완료 ${done}/${total}, 남은 ${formatMinutes(remaining)}`}</p>
        {rows.map((items, i) => <TileRow key={i} items={items} owner={card.name} ctx={ctx} />)}
      </div>
    </article>
  );
}

// `data` already has the draft applied (checks, counters, minutes, recomputed summary).
export function WeekView({ data, edits }: { data: WeekData; edits: Edits }) {
  if (!hasAnyTodos([data.weekly, data.monthly])) {
    return (
      <Section no="01" title="주간">
        <p>
          <Link href="/?edit=1">수정</Link>
          <span className="pd-dim"> 항목이 없습니다</span>
        </p>
      </Section>
    );
  }
  const colors = characterColors(data.summary);
  const ctx: Ctx = { ...edits, today: data.today, cut: new Set([...data.summary.weekly.cutEntryIds, ...data.summary.monthly.cutEntryIds]) };
  return (
    <>
      <SummaryPanel summary={data.summary} colors={colors} />
      {mergeCards(data).map((c) => <CharacterCardView key={c.key} card={c} color={colors.get(c.key)} ctx={ctx} />)}
    </>
  );
}
