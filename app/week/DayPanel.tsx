"use client";
import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { DayPlanDetail, DayPlanPick } from "../../db/day-plan";
import { arrange, recommend, type Plan, type Segment } from "../../lib/day-planner";
import type { DopingItem } from "../../lib/doping-items";
import { difficultyKey, cellLetters } from "../../lib/ui/boss-cell";
import { buildDayRuns, chipText, pickDone, recommendRuns, confirmPayload, cyclePick, pickSource, picksFromPlan, planOrder, runsFromPicks, samePicks, segmentsFromPicks, segmentTotal, segmentView, storedPickState, tapMeaning, type Picks, type RunGroup } from "../../lib/ui/day";
import { koMessage } from "../../lib/ui/messages";
import { formatMesoOk } from "../../lib/ui/meso";
import { remainingUnits } from "../../lib/week-logic";
import { Spinner } from "../components/Spinner";
import { setTodo, type Baseline, type Draft } from "../../lib/ui/draft";
import { actualMinutes, clearTimesPatch, diffText, parseMinutesInput, reasonText, recordedToday, startPatch, stopPatch, timerState, withReason } from "../../lib/ui/exec";
import { confirmDayPlanAction } from "./day-actions";
import type { WeekData, WeekTodo } from "./types";
import type { PickMode } from "./WeekView";

export type DayLoad = { items: DopingItem[] | null; itemsProblem: string | null; stored: DayPlanDetail | null; today: string };

const MINUTES_MIN = 1;
const MINUTES_MAX = 1440;
const MINUTES_DEFAULT = 60;
const QUICK_MINUTES = [30, 60, 90, 120];
const doping = (file: string) => `/maple/doping-icons/${encodeURIComponent(file)}`;

function RunTile({ todo, title, count, minutes }: { todo?: WeekTodo; title: string; count: number; minutes: number }) {
  const url = todo?.kind === "boss" ? todo.bossImageUrl : null;
  return (
    <span className="pd-rt" title={title}>
      <span className="pd-ico" data-n={cellLetters(title).length > 1 ? 2 : 1} data-d={todo?.kind === "boss" ? difficultyKey(title) ?? undefined : undefined}>
        {url ? <img src={url} alt="" width={50} height={50} /> : <span aria-hidden="true">{cellLetters(title)}</span>}
      </span>
      <span className="pd-rm" aria-hidden="true">{minutes}분{count > 1 ? ` ×${count}` : ""}</span>
    </span>
  );
}

// The plan lays out horizontally: time runs left to right in 30-minute columns, each with a doping band above it, the bosses side by side.
// Everything is rendered as text or an <img> (no HTML from data). `extra` adds controls under a boss (the execution list).
function Timeline({ segments, items, todos, names, colors, extra }: {
  segments: Segment[]; items: readonly DopingItem[]; todos: ReadonlyMap<string, WeekTodo>; names: ReadonlyMap<string, string>; colors: ReadonlyMap<string, string>;
  extra?: (g: RunGroup) => ReactNode;
}) {
  const tile = (g: RunGroup) => (
    <div key={`${g.run.todoId}-${g.count}`} className="pd-hrun">
      <RunTile todo={todos.get(g.run.todoId)} title={g.run.title ?? g.run.todoId} count={g.count} minutes={Math.round(g.run.unitMinutes)} />
      {extra?.(g)}
    </div>
  );
  return (
    <div className="pd-hl" role="region" aria-label="계획" tabIndex={0}>
      {segments.map((seg, i) => {
        const v = segmentView(seg, items);
        const color = colors.get(seg.characterId);
        const total = segmentTotal(seg);
        return (
          <section key={i} className="pd-hseg" style={color ? ({ "--cc": color } as CSSProperties) : undefined}>
            <div className="pd-hseghead">
              <span className="pd-segname">{names.get(seg.characterId) ?? ""}</span>
              <span className="pd-segmin" title="분">{seg.startMinute}–{seg.startMinute + total}</span>
              <span className="pd-segmeso">{formatMesoOk(seg.meso)}</span>
            </div>
            <div className="pd-hcols">
              {v.cols.map((c, j) => (
                <div key={j} className="pd-hcol" data-level={c.level ?? undefined}>
                  <div className="pd-hband">
                    {c.label && <span className="pd-fillno" data-low={c.underfilled ? "1" : undefined} title="블록 채움">{c.label}</span>}
                    <span className="pd-hdrinks">
                      {c.drinks.map((d, k) => <img key={k} src={doping(d.item.icon)} alt="" title={`${Math.round(d.minute)}분 ${d.item.name}`} width={16} height={16} />)}
                    </span>
                  </div>
                  <div className="pd-hruns">{c.runs.map(tile)}</div>
                </div>
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// The planner state lives in the home screen: the picks survive closing the panel (until the page reloads).
export function useDayPlanner(view: WeekData, data: DayLoad | null, hasDraft: boolean, onStored: (d: DayPlanDetail) => void) {
  const { runs, todos, monthly } = useMemo(() => buildDayRuns(view), [view]);
  const names = useMemo(() => new Map([...view.weekly.groups, ...view.monthly.groups].map((g) => [g.character.id, g.character.name])), [view]);
  const items = data?.items ?? [];
  const stored = data?.stored ?? null;
  const todoById = useMemo(() => {
    const m = new Map<string, WeekTodo>();
    for (const p of [view.weekly, view.monthly]) for (const g of p.groups) for (const t of [...g.bosses, ...g.missions, ...g.others]) m.set(t.id, t);
    return m;
  }, [view]);

  const [minutes, setMinutes] = useState(MINUTES_DEFAULT);
  const [picks, setPicks] = useState<Picks>({});
  const [rec, setRec] = useState<{ plan: Plan; picks: Picks } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false); // a second click before the screen re-renders must not send a second request

  // The recommendation is just a pre-selection: the first change falls back to arrange() and the source becomes `own`.
  const plan = useMemo<Plan>(() => (rec && samePicks(picks, rec.picks) ? rec.plan : arrange(runsFromPicks(runs, picks), items)), [rec, picks, runs, items]);
  const order = useMemo(() => new Map(planOrder(plan).map((id, i) => [id, i + 1] as const)), [plan]);
  const pickable = useMemo(() => new Set(runs.map((r) => r.todoId)), [runs]);
  const hasPicks = Object.keys(picks).length > 0;

  const setN = (n: number) => setMinutes(Math.min(MINUTES_MAX, Math.max(MINUTES_MIN, Math.round(n) || MINUTES_MIN)));
  const recommendNow = () => {
    const p = recommend(recommendRuns(runs, monthly), items, minutes);
    setPicks(picksFromPlan(p));
    setRec({ plan: p, picks: picksFromPlan(p) });
    setError(null);
  };
  const toggle = (t: WeekTodo) => { setPicks((cur) => cyclePick(cur, t.id, remainingUnits(t))); setError(null); };

  async function confirm() {
    if (inFlight.current || confirming || hasDraft || !hasPicks) return;
    inFlight.current = true;
    setConfirming(true);
    setError(null);
    try {
      const r = await confirmDayPlanAction(confirmPayload(plan, minutes, pickSource(picks, rec?.picks ?? null)));
      if (r.ok) onStored(r.stored); // success and alreadyConfirmed: the screen shows the STORED plan
      else setError(koMessage(r.field, r.message));
    } catch {
      setError("서버에 연결하지 못했습니다");
    } finally {
      inFlight.current = false;
      setConfirming(false);
    }
  }

  // What the home cells get: pick mode while the panel is open without a plan; the plan's badges once one exists; else nothing.
  function pickMode(panelOpen: boolean): PickMode | undefined {
    if (tapMeaning(panelOpen, !!stored) === "pick") return { active: true, picks, order, pickable, toggle };
    if (stored) return { active: false, ...storedPickState(stored.picks), pickable, toggle: () => {} };
    return undefined;
  }
  return { runs, todos, todoById, names, items, stored, minutes, setN, picks, rec, plan, hasPicks, confirming, error, hasDraft, recommendNow, confirm, pickMode };
}
export type DayPlanner = ReturnType<typeof useDayPlanner>;

// The collapsible `오늘 계획` panel between the summary and the character cards.
export function DayPanel({ planner: pl, data, loading, open, onToggle, colors, exec }: {
  planner: DayPlanner; data: DayLoad | null; loading: boolean; open: boolean; onToggle: () => void; colors: Map<string, string>;
  exec: { draft: Draft; base: Baseline; setDraft: (f: (d: Draft) => Draft) => void };
}) {
  const { stored, items, todos, names, plan, picks, rec, minutes } = pl;
  const chip = chipText(stored, pl.todoById);
  const header = (
    <button type="button" className="pd-daybar" aria-expanded={open} aria-controls="pd-daypanel" title="오늘 계획" onClick={onToggle}>
      <ClockIcon />
      {chip && <b className="pd-daychip">{chip}</b>}
      {stored && <svg className="pd-i pd-dim" viewBox="0 0 20 20" aria-label="확정됨" role="img"><title>확정됨</title><rect x="4.5" y="9" width="11" height="7.5" rx="2" /><path d="M7 9V6.5a3 3 0 016 0V9" /></svg>}
      <svg className="pd-i pd-chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" /></svg>
    </button>
  );
  let body: ReactNode;
  if (loading && !data) body = <p className="pd-dim" role="status"><Spinner /></p>;
  else if (stored) {
    // ---- a day that already has a plan: read-only
    const segs = segmentsFromPicks(stored.picks, (id) => { const t = todos.get(id); return t ? t.meso / t.target_count : 0; });
    const total = segs.reduce((s, x) => s + x.meso, 0);
    const last = segs[segs.length - 1];
    const plannedMinutes = last ? last.startMinute + last.minutes + last.transitionMinutes : 0;
    body = (
      <>
        <div className="pd-dayctl">
          <ClockIcon />
          <b>{plannedMinutes}분</b>
          <span title={stored.plan.pick_source === "recommended" ? "추천" : "직접 고름"} aria-label={stored.plan.pick_source === "recommended" ? "추천" : "직접 고름"}>
            {stored.plan.pick_source === "recommended"
              ? <svg className="pd-i" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l2 4.5 4.8.5-3.6 3.2 1 4.8L10 13.6 5.8 16l1-4.8L3.2 8l4.8-.5z" /></svg>
              : <svg className="pd-i" viewBox="0 0 20 20" aria-hidden="true"><path d="M13.5 3.5l3 3L7 16H4v-3z" /></svg>}
          </span>
          <span className="pd-fixed" title="확정된 계획은 바꿀 수 없습니다">확정</span>
          <span className="pd-daytotal">{formatMesoOk(total)}</span>
        </div>
        <Timeline segments={segs} items={items} todos={todos} names={names} colors={colors} extra={(g) => {
          const p = stored.picks.find((x) => x.todo_id === g.run.todoId);
          const t = pl.todoById.get(g.run.todoId);
          return p && t ? <ExecControls p={p} t={t} planId={stored.plan.root_id} exec={exec} /> : null;
        }} />
      </>
    );
  } else {
    // ---- no plan yet
    const warn = plan.warnings.find((w) => w.kind === "shortest-run");
    body = (
      <>
        <div className="pd-dayctl">
          <ClockIcon />
          <span className="pd-stepper" role="group" aria-label="분">
            <button type="button" aria-label="분 줄이기" disabled={minutes <= MINUTES_MIN} onClick={() => pl.setN(minutes - 1)}>−</button>
            <input aria-label="분" inputMode="numeric" value={minutes} onChange={(e) => pl.setN(Number(e.target.value.replace(/\D/g, "")))} />
            <button type="button" aria-label="분 늘리기" disabled={minutes >= MINUTES_MAX} onClick={() => pl.setN(minutes + 1)}>+</button>
          </span>
          <span className="pd-chips" role="group" aria-label="빠른 선택">
            {QUICK_MINUTES.map((m) => <button type="button" key={m} className="pd-chip" aria-pressed={minutes === m} onClick={() => pl.setN(m)}>{m}</button>)}
          </span>
          <button type="button" className="pd-ab" aria-label="추천" title={data?.itemsProblem ?? "추천"} disabled={!!data?.itemsProblem || !data?.items || pl.runs.length === 0} onClick={pl.recommendNow}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3l2 4.5 4.8.5-3.6 3.2 1 4.8L10 13.6 5.8 16l1-4.8L3.2 8l4.8-.5z" /></svg>
          </button>
        </div>
        {data?.itemsProblem && <p className="pd-err" role="status">{data.itemsProblem}</p>}
        {pl.hasPicks && (
          <div className="pd-daysum">
            <b>{plan.minutes + plan.transitionMinutes}분</b>
            <span>{formatMesoOk(plan.meso)}</span>
            {rec && samePicks(picks, rec.picks) && <svg className="pd-i" viewBox="0 0 20 20" role="img" aria-label="추천"><title>추천</title><path d="M10 3l2 4.5 4.8.5-3.6 3.2 1 4.8L10 13.6 5.8 16l1-4.8L3.2 8l4.8-.5z" /></svg>}
          </div>
        )}
        {pl.hasPicks && plan.segments.length > 0 && <Timeline segments={plan.segments} items={items} todos={todos} names={names} colors={colors} />}
        {!pl.hasPicks && rec && warn?.kind === "shortest-run" && <p className="pd-dim" role="status">{`가장 짧은 항목 ${warn.title} ${warn.minutes}분`}</p>}
        {rec && !pl.hasPicks && !warn && <p className="pd-dim" role="status">{`${minutes}분 안에 넣을 항목이 없습니다`}</p>}
        <div className="pd-dayact">
          {pl.hasDraft && (
            <span className="pd-hint" title="반영 안 된 변경이 있어 확정할 수 없습니다" aria-label="반영 안 된 변경이 있어 확정할 수 없습니다">
              <svg className="pd-i" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="M10 6.5v4.2M10 13.3v.1" /></svg>
            </span>
          )}
          <button type="button" className="pd-confirm pd-primary" disabled={pl.confirming || pl.hasDraft || !pl.hasPicks} aria-busy={pl.confirming || undefined} onClick={pl.confirm}>
            {pl.confirming ? <Spinner /> : "확정"}
          </button>
        </div>
        {pl.error && <p className="pd-err" role="alert">{pl.error}</p>}
      </>
    );
  }
  // The panel expands downward (grid rows 0fr -> 1fr), so nothing jumps; closed, it is out of the tab order.
  return (
    <div className="pd-fold" data-open={open ? "1" : undefined}>
      {header}
      <div className="pd-dayx" data-open={open ? "1" : undefined} inert={!open} aria-hidden={!open}>
        <div className="pd-dayxin">
          <section id="pd-daypanel" className="pd-day" aria-label="오늘 계획">{body}</section>
        </div>
      </div>
    </div>
  );
}

function ClockIcon() {
  return <svg className="pd-i" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="6.5" /><path d="M10 6.5V10l2.5 1.5" /></svg>;
}

// The execution controls under a boss of a confirmed plan: start/stop, typed minutes, expected -> actual, and a reason when not done.
function ExecControls({ p, t, planId, exec }: { p: DayPlanPick; t: WeekTodo; planId: string; exec: { draft: Draft; base: Baseline; setDraft: (f: (d: Draft) => Draft) => void } }) {
  const { draft, base, setDraft } = exec;
  const patch = (p2: Parameters<typeof setTodo>[3]) => setDraft((d) => setTodo(d, base, p.todo_id, p2));
  const dt = draft.todos[p.todo_id];
  const state = timerState(dt);
  const done = pickDone(p, t);
  const actual = actualMinutes({ typed: dt?.minutes, startedAt: dt?.startedAt, endedAt: dt?.endedAt, recorded: recordedToday(t, base.today) });
  const diff = diffText(p.planned_minutes, actual);
  const shown = dt?.minutes != null ? String(dt.minutes) : actual !== null ? String(actual) : "";
  return (
    <div className="pd-xc" data-done={done ? "1" : undefined}>
      <span className="pd-extimer" role="group" aria-label="시간 재기">
        <button type="button" className="pd-ib" aria-label="시작" title="시작" aria-pressed={state === "running"} onClick={() => patch(startPatch(new Date()))}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M7 5l8 5-8 5z" /></svg>
        </button>
        <button type="button" className="pd-ib" aria-label="끝" title="끝" disabled={state !== "running"} onClick={() => patch(stopPatch(new Date(), t, p))}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="6" y="6" width="8" height="8" rx="1" /></svg>
        </button>
        {(dt?.startedAt || dt?.endedAt) && (
          <button type="button" className="pd-ib" aria-label="시간 지우기" title="시간 지우기" onClick={() => patch(clearTimesPatch())}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg>
          </button>
        )}
      </span>
      <input className="pd-exmin" aria-label="걸린 분" inputMode="numeric" value={shown} onChange={(e) => { const v = parseMinutesInput(e.target.value); if (v !== "ignore") patch({ minutes: v }); }} />
      {diff && <span className="pd-exdiff">{diff}</span>}
      {!done && (
        <input className="pd-exwhy" aria-label="사유" placeholder="사유" maxLength={200} value={reasonText(draft, p.todo_id, p.miss_reason)}
          onChange={(e) => setDraft((d) => withReason(d, planId, p.todo_id, e.target.value))} />
      )}
    </div>
  );
}
