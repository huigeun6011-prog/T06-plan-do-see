"use client";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { pinAria } from "../../lib/ui/day-narrow";
import { isPlainClick } from "../../lib/ui/mode";
import { dopingTag } from "../../lib/doping";
import { badgeFor } from "../../lib/ui/day";
import { setTodoProgress, type Baseline, type Draft, type TodoDraft } from "../../lib/ui/draft";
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
  completed?: ReadonlySet<string>;
  pins?: Record<string, "first" | "any" | "last">; // must-do pins; the pin button shows on pinnable cells while picking
  pinnable?: ReadonlySet<string>;
  cyclePin?: (todo: WeekTodo) => void;
  only?: string | null; // narrowed to one character: other cards and its finished cells are hidden
};
export type Edits = { base: Baseline; setDraft: (f: (d: Draft) => Draft) => void; failed: Record<string, string>; finishTiming?: (id: string) => TodoDraft | undefined };
type Item = { t: WeekTodo; monthly: boolean };
export type WeekTileContext = Edits & { cut: ReadonlySet<string>; pick?: PickMode };
type Ctx = WeekTileContext & { rank: ReadonlyMap<string, number> };

export function WeekTile({ todo, monthly, owner, ctx, showPlannedUnits }: {
  todo: WeekTodo; monthly: boolean; owner: string; ctx: WeekTileContext; showPlannedUnits?: boolean;
}) {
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
  const planDone = pk?.completed?.has(todo.id);
  const times = showPlannedUnits && !picking && counter ? planned : undefined;
  const label = [owner, todo.title, unit ? `${unit}분` : "", party ? `${party}인` : "", dopingTag(todo.kind === "boss" ? todo.doping : null), state, times ? `계획 ${times}회` : "", planDone && !done ? "계획 완료" : "", locked && !picking ? "이전 날 기록" : ""].filter(Boolean).join(", ");
  const click = () => {
    if (picking) { pk!.toggle(todo); return; }
    const progress = counter ? { units: unitsToSend(floor, cycleCount(floor, count, target)) } : { done: !done };
    const added = progress.done === true || (progress.units ?? 0) > todo.today_units;
    const timing = added ? ctx.finishTiming?.(todo.id) : undefined;
    ctx.setDraft((d) => setTodoProgress(d, ctx.base, todo.id, progress, timing));
  };
  const err = ctx.failed[todo.id];

  return (
    <div className="pd-wtile">
      <BossCell
        title={todo.title} label={err ? `${label}. ${err}` : label} kind={todo.kind === "boss" ? "boss" : todo.kind === "mission" ? "mission" : "other"} monthly={monthly}
        minutes={unit} done={done} count={counter ? `${count}/${target}${picking && planned ? ` +${planned}` : ""}` : undefined} times={times}
        reward={todo.kind === "boss" ? { meso: todo.meso, ...todo.cubes } : null} imageUrl={todo.bossImageUrl} cut={!!todo.entry_id && ctx.cut.has(todo.entry_id)}
        pizza={counter ? { target, floor, units: todo.today_units } : undefined} memo={todo.memo} party={party} doping={todo.doping} locked={locked} earlier={counter && done && todo.today_units === 0}
        pressed={picking ? undefined : counter ? undefined : done} mark={err ? "del" : undefined} picked={picking && planned > 0} pickNo={pk ? badgeFor(todo.id, pk) : undefined} planDone={planDone} onClick={click}
      />
      {picking && pk!.cyclePin && pk!.pinnable?.has(todo.id) && (
        <button type="button" className="pd-pin" data-pin={pk!.pins?.[todo.id]} aria-label={pinAria(todo.title, pk!.pins?.[todo.id])} title={pinAria(todo.title, pk!.pins?.[todo.id])} onClick={() => pk!.cyclePin!(todo)}>
          <PinIcon place={pk!.pins?.[todo.id]} />
        </button>
      )}
    </div>
  );
}

export function PinIcon({ place }: { place?: "first" | "any" | "last" }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true">
      {place === "first" ? <path d="M5 4h10M10 16V7M6.5 10.5L10 7l3.5 3.5" /> : place === "last" ? <path d="M5 16h10M10 4v9M6.5 9.5L10 13l3.5-3.5" /> : <path d="M10 3.5l2 4 4 .6-3 2.8.8 4.1L10 13l-3.8 2 .8-4.1-3-2.8 4-.6z" />}
    </svg>
  );
}

function TileRow({ items: all, owner, ctx }: { items: Item[]; owner: string; ctx: Ctx }) {
  const items = ctx.pick?.active && ctx.pick.only ? all.filter(({ t }) => ctx.pick!.pickable.has(t.id)) : all;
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
export function WeekView({ data, edits, colors, rank, onEdit, pick, panel }: { data: WeekData; edits: Edits; colors: Map<string, string>; rank: ReadonlyMap<string, number>; onEdit: () => void; pick?: PickMode; panel?: (ctx: WeekTileContext) => ReactNode }) {
  const ctx: Ctx = { ...edits, rank, pick, cut: new Set([...data.summary.weekly.cutEntryIds, ...data.summary.monthly.cutEntryIds]) };
  if (!hasAnyTodos([data.weekly, data.monthly])) {
    return (
      <>
        {panel?.(ctx)}
        <Section no="01" title="주간">
          <p>
            <Link href="/?edit=1" onClick={(e) => { if (isPlainClick(e)) { e.preventDefault(); onEdit(); } }}>수정</Link>
            <span className="pd-dim"> 항목이 없습니다</span>
          </p>
        </Section>
      </>
    );
  }
  return (
    <>
      <SummaryPanel summary={data.summary} colors={colors} />
      {panel?.(ctx)}
      {mergeCards(data).filter((c) => !(pick?.active && pick.only) || c.key === pick.only).map((c) => <CharacterCardView key={c.key} card={c} color={colors.get(c.key)} ctx={ctx} />)}
    </>
  );
}
