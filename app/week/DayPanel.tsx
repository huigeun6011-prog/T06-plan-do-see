"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { DayPlanDetail, DayPlanPick } from "../../db/day-plan";
import { arrange, recommend, type Plan, type Segment } from "../../lib/day-planner";
import type { DopingItem } from "../../lib/doping-items";
import { buildDayRuns, chipText, pickDone, plannedMesoPerUnit, recommendRuns, confirmPayload, cyclePick, pickSource, picksFromPlan, planOrder, runsFromPicks, samePicks, segmentsFromPicks, segmentView, storedPickState, tapMeaning, type Picks, type RunGroup } from "../../lib/ui/day";
import { koMessage } from "../../lib/ui/messages";
import { formatMesoOk } from "../../lib/ui/meso";
import { remainingUnits } from "../../lib/week-logic";
import { Spinner } from "../components/Spinner";
import { stopwatchView, type Stopwatch } from "../../lib/ui/exec";
import { BossCell } from "../components/BossCell";
import { confirmDayPlanAction } from "./day-actions";
import type { WeekData, WeekTodo } from "./types";
import { WeekTile, type PickMode, type WeekTileContext } from "./WeekView";

export type DayLoad = { items: DopingItem[] | null; itemsProblem: string | null; stored: DayPlanDetail | null; today: string };

const MINUTES_MIN = 1;
const MINUTES_MAX = 1440;
const MINUTES_DEFAULT = 60;
const QUICK_MINUTES = [30, 60, 90, 120];
const doping = (file: string) => `/maple/doping-icons/${encodeURIComponent(file)}`;

type Timers = {
  get: (id: string) => Stopwatch | undefined;
  toggle: (id: string) => void;
  reset: (id: string) => void;
};

function PlanCards({ segments, items, names, colors, renderTile, order }: {
  segments: Segment[]; items: readonly DopingItem[]; names: ReadonlyMap<string, string>; colors: ReadonlyMap<string, string>;
  renderTile: (g: RunGroup, owner: string) => ReactNode;
  order?: ReadonlyMap<string, number>;
}) {
  return (
    <div className="pd-hl" role="region" aria-label="계획" tabIndex={0}>
      {segments.map((seg, i) => {
        const { cols } = segmentView(seg, items);
        const color = colors.get(seg.characterId);
        const name = names.get(seg.characterId);
        const drinks = cols.flatMap((c) => c.drinks);
        const groups = [...new Map(cols.flatMap((c) => c.runs.map((g) => [g.run.todoId, g] as const))).values()];
        if (order) groups.sort((a, b) => (order.get(a.run.todoId) ?? 0) - (order.get(b.run.todoId) ?? 0));
        return (
          <section key={`${seg.characterId}:${i}`} className="pd-hseg" style={color ? ({ "--cc": color } as CSSProperties) : undefined}>
            <div className="pd-hseghead">
              {name && <span className="pd-segname" title={name}>{name}</span>}
              {drinks.length > 0 && (
                <span className="pd-hdrinks">
                  {drinks.map((d, k) => {
                    const label = `${Math.round(d.minute)}분 ${d.item.name}`;
                    return <img key={k} src={doping(d.item.icon)} alt={label} title={label} width={16} height={16} />;
                  })}
                </span>
              )}
            </div>
            <div className="pd-hruns">
              {groups.map((g) => <div key={g.run.todoId} className="pd-hrun">{renderTile(g, name ?? "")}</div>)}
            </div>
          </section>
        );
      })}
    </div>
  );
}

// The planner state lives in the home screen: the picks survive closing the panel (until the page reloads).
export function useDayPlanner(view: WeekData, data: DayLoad | null, hasDraft: boolean, onStored: (d: DayPlanDetail) => void) {
  const { runs, monthly } = useMemo(() => buildDayRuns(view), [view]);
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
    if (stored) return {
      active: false, ...storedPickState(stored.picks), pickable, toggle: () => {},
      completed: new Set(stored.picks.filter((p) => pickDone(p, todoById.get(p.todo_id))).map((p) => p.todo_id)),
    };
    return undefined;
  }
  return { runs, monthly, todoById, names, items, stored, minutes, setN, rec, plan, hasPicks, confirming, error, hasDraft, recommendNow, confirm, pickMode };
}
export type DayPlanner = ReturnType<typeof useDayPlanner>;

// The collapsible `오늘 계획` panel between the summary and the character cards.
export function DayPanel({ planner: pl, data, loading, open, onToggle, colors, ctx, timers }: {
  planner: DayPlanner; data: DayLoad | null; loading: boolean; open: boolean; onToggle: () => void; colors: Map<string, string>;
  ctx: WeekTileContext; timers: Timers;
}) {
  const { stored, items, monthly, todoById, names, plan, rec, minutes } = pl;
  const storedPicks = new Map(stored?.picks.map((p) => [p.todo_id, p]));
  const segments = stored ? segmentsFromPicks(stored.picks, (id) => plannedMesoPerUnit(todoById.get(id), ctx.cut)) : plan.segments;
  const total = stored ? segments.reduce((sum, segment) => sum + segment.meso, 0) : plan.meso;
  const summary = stored ? chipText(stored, todoById) : pl.hasPicks ? `오늘 ${minutes}분` : "";
  const revenue = formatMesoOk(total);
  const barLabel = summary
    ? `오늘 계획, ${summary.slice("오늘 ".length)}${stored ? " 완료" : ""}, ${revenue}${stored ? ", 확정됨" : ""}`
    : "오늘 계획";
  const cards = (
    <PlanCards segments={segments} items={items} names={names} colors={colors} order={stored ? ctx.pick?.order : undefined} renderTile={(g, owner) => {
      const id = g.run.todoId;
      const todo = todoById.get(id);
      const pick = storedPicks.get(id);
      if (!todo) return pick ? <SnapshotTile pick={pick} kind={g.run.kind ?? "mission"} /> : null;
      return (
        <>
          <WeekTile todo={todo} monthly={monthly.has(id)} owner={owner} ctx={ctx} showPlannedUnits />
          {pick && todo.kind === "boss" && <TimerPill title={todo.title} timer={timers.get(id)} plannedMinutes={pick.planned_minutes}
            canStart={!pickDone(pick, todo) && !todo.is_done}
            onToggle={() => timers.toggle(id)} onReset={() => timers.reset(id)} />}
        </>
      );
    }} />
  );
  const header = (
    <button type="button" className="pd-daybar" aria-expanded={open} aria-controls="pd-daypanel" aria-label={barLabel} onClick={onToggle}>
      <ClockIcon />
      <b className="pd-daychip">{summary || "오늘 계획"}</b>
      {summary && <span className="pd-daytotal">{revenue}</span>}
      {stored && <svg className="pd-i pd-dim" viewBox="0 0 20 20" aria-hidden="true"><rect x="4.5" y="9" width="11" height="7.5" rx="2" /><path d="M7 9V6.5a3 3 0 016 0V9" /></svg>}
      <svg className="pd-i pd-chev" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 8l5 5 5-5" /></svg>
    </button>
  );
  let body: ReactNode;
  if (loading && !data) body = <p className="pd-dim" role="status"><Spinner /></p>;
  else if (stored) body = cards;
  else {
    // ---- no plan yet
    const warn = plan.warnings.find((w) => w.kind === "shortest-run");
    body = (
      <>
        <div className="pd-dayctl">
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
        {pl.hasPicks && segments.length > 0 && cards}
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
    <div className="pd-fold pd-dayfold" data-open={open ? "1" : undefined}>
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

function SnapshotTile({ pick, kind }: { pick: DayPlanPick; kind: "boss" | "mission" }) {
  const done = pickDone(pick, undefined);
  const unit = Math.round(pick.planned_minutes / pick.planned_units);
  return (
    <BossCell
      title={pick.title} label={`${pick.title}, ${unit}분, 계획 ${pick.planned_units}회${done ? ", 완료" : ""}, 원래 항목 없음`}
      kind={kind} monthly={false} locked done={done} pickNo={pick.position} planDone={done}
      minutes={unit} times={pick.planned_units > 1 ? pick.planned_units : undefined}
      doping={pick.doping} imageUrl={null} reward={null} onClick={() => {}}
    />
  );
}

function TimerPill({ title, timer, plannedMinutes, canStart, onToggle, onReset }: {
  title: string; timer: Stopwatch | undefined; plannedMinutes: number; canStart: boolean; onToggle: () => void; onReset: () => void;
}) {
  const [now, setNow] = useState(0);
  const running = timer?.status === "running";
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 200);
    return () => clearInterval(id);
  }, [running]);

  const { time, tone } = stopwatchView(timer, Math.max(now, timer?.changedAt ?? 0), plannedMinutes);
  const action = running ? "일시정지" : timer?.status === "paused" ? "계속" : "시작";
  const status = { idle: "시작 전", running: "측정 중", late: "계획 시간 초과", paused: "일시정지", finished: "측정 완료" }[tone];
  return (
    <div className="pd-timer" data-tone={tone} role="group" aria-label={`${title} 타이머, ${status}`}>
      <span className="pd-timervalue">{time}</span>
      <button type="button" aria-label={`${title} 타이머 ${action}`} title={action} disabled={!running && !canStart} onClick={onToggle}>
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <circle cx="10" cy="10" r="7" />
          {running ? <path d="M8.5 7.5v5m3-5v5" /> : <path d="m9 7.5 3.5 2.5L9 12.5z" />}
        </svg>
      </button>
      <button type="button" aria-label={`${title} 타이머 초기화`} title="초기화" disabled={!timer} onClick={onReset}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5v4h4M4.4 8.7a6 6 0 1 1-.1 3.1" /></svg>
      </button>
    </div>
  );
}
