"use client";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { isPlainClick } from "../../lib/ui/mode";
import { dopingTag } from "../../lib/doping";
import { badgeFor } from "../../lib/ui/day";
import { setTodo, type Baseline, type Draft } from "../../lib/ui/draft";
import { cycleCount, unitsToSend } from "../../lib/ui/pizza";
import { formatMinutes, hasAnyTodos, orderBySaved } from "../../lib/ui/week-ui";
import { isLockedDone } from "../../lib/ui/week-draft";
import { BossCell } from "../components/BossCell";
import { IconTile } from "../components/IconTile";
import { Section } from "../components/Shell";
import { SummaryPanel } from "../components/SummaryPanel";
import type { WeekData, WeekGroup, WeekTodo } from "./types";

// Day mode: a tap picks the cell for the daily plan instead of marking it done.
export type PickMode = {
  active: boolean; // true: a tap picks the cell; false: only the number badges show (taps still mark done)
  picks: Record<string, number>; // todo id -> planned units
  order: ReadonlyMap<string, number>; // todo id -> number badge (1-based, plan order)
  pickable: ReadonlySet<string>; // todos that can be picked (undone, with minutes)
  toggle: (todo: WeekTodo) => void;
};
export type Edits = { base: Baseline; setDraft: (f: (d: Draft) => Draft) => void; failed: Record<string, string> };
type Item = { t: WeekTodo; monthly: boolean };
type Ctx = Edits & { today: string; cut: Set<string>; rank: ReadonlyMap<string, number>; pick?: PickMode };

function WeekTile({ todo, monthly, owner, ctx }: { todo: WeekTodo; monthly: boolean; owner: string; ctx: Ctx }) {
  const target = todo.target_count;
  const counter = target >= 2;
  const floor = todo.other_days_units;
  const count = Math.min(target, floor + todo.today_units);
  const done = todo.is_done;
  const pk = ctx.pick;
  const picking = !!pk?.active;
  const planned = pk?.picks[todo.id] ?? 0;
  const locked = picking ? !pk!.pickable.has(todo.id) : !counter && isLockedDone(todo);
  const state = counter ? `${count}/${target}` : done ? "완료" : "";
  const unit = counter && todo.expected_minutes ? Math.round(todo.expected_minutes / target) : todo.expected_minutes; // the cell shows the time of ONE unit
  const party = todo.party_size && todo.party_size > 1 ? todo.party_size : 0;
  const label = [owner, todo.title, unit ? `${unit}분` : "", party ? `${party}인` : "", dopingTag(todo.kind === "boss" ? todo.doping : null), state, locked ? "이전 날 기록" : ""].filter(Boolean).join(", ");
  const click = picking ? () => pk!.toggle(todo) : () =>
    ctx.setDraft((d) => setTodo(d, ctx.base, todo.id, counter ? { units: unitsToSend(floor, cycleCount(floor, count, target)) } : { done: !done }));
  const err = ctx.failed[todo.id];

  return (
    <div className="pd-wtile">
      <BossCell
        title={todo.title} label={err ? `${label}. ${err}` : label} kind={todo.kind === "boss" ? "boss" : todo.kind === "mission" ? "mission" : "other"} monthly={monthly}
        minutes={unit} done={done} count={counter ? `${count}/${target}${picking && planned ? ` +${planned}` : ""}` : undefined}
        reward={todo.kind === "boss" ? { meso: todo.meso, ...todo.cubes } : null} imageUrl={todo.bossImageUrl} cut={!!todo.entry_id && ctx.cut.has(todo.entry_id)}
        pizza={counter ? { target, floor, units: todo.today_units } : undefined} memo={todo.memo} party={party} doping={todo.doping} locked={locked} earlier={counter && done && todo.today_units === 0}
        pressed={picking ? undefined : counter ? undefined : done} mark={err ? "del" : undefined} picked={picking && planned > 0} pickNo={pk ? badgeFor(todo.id, pk) : undefined} onClick={click}
      />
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
      const key = g.character.id;
      const card = cards.get(key) ?? { key, name: g.character.name };
      card[field] = g;
      cards.set(key, card);
    }
  }
  return [...cards.values()];
}

// Weekly and monthly entries in the order the character saved them (the monthly boss where it was put).
const pair = (c: Card, pick: (g: WeekGroup) => WeekTodo[], rank: ReadonlyMap<string, number>): Item[] => orderBySaved([
  ...(c.weekly ? pick(c.weekly).map((t) => ({ t, monthly: false })) : []),
  ...(c.monthly ? pick(c.monthly).map((t) => ({ t, monthly: true })) : []),
], (i) => i.t.entry_id, rank);

function CharacterCardView({ card, color, ctx }: { card: Card; color?: string; ctx: Ctx }) {
  const groups = [card.weekly, card.monthly].filter((g): g is WeekGroup => !!g);
  const done = groups.reduce((n, g) => n + g.totals.done_todos, 0);
  const total = groups.reduce((n, g) => n + g.totals.total_todos, 0);
  const remaining = groups.reduce((n, g) => n + g.totals.remaining_minutes, 0);
  const rows = [pair(card, (g) => g.bosses, ctx.rank), pair(card, (g) => g.missions, ctx.rank), pair(card, (g) => g.others, ctx.rank)];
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
export function WeekView({ data, edits, colors, rank, onEdit, pick, panel }: { data: WeekData; edits: Edits; colors: Map<string, string>; rank: ReadonlyMap<string, number>; onEdit: () => void; pick?: PickMode; panel?: ReactNode }) {
  if (!hasAnyTodos([data.weekly, data.monthly])) {
    return (
      <Section no="01" title="주간">
        <p>
          <Link href="/?edit=1" onClick={(e) => { if (isPlainClick(e)) { e.preventDefault(); onEdit(); } }}>수정</Link>
          <span className="pd-dim"> 항목이 없습니다</span>
        </p>
      </Section>
    );
  }
  const ctx: Ctx = { ...edits, rank, pick, today: data.today, cut: new Set([...data.summary.weekly.cutEntryIds, ...data.summary.monthly.cutEntryIds]) };
  return (
    <>
      <SummaryPanel summary={data.summary} colors={colors} />
      {panel}
      {mergeCards(data).map((c) => <CharacterCardView key={c.key} card={c} color={colors.get(c.key)} ctx={ctx} />)}
    </>
  );
}
