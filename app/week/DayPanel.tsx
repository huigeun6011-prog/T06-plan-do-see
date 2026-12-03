"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { DayPlanDetail, DayPlanPick } from "../../db/day-plan";
import { arrange, arrangeWithMustDos, recommend, recommendWithMustDos, type Plan, type Segment } from "../../lib/day-planner";
import type { DopingItem } from "../../lib/doping-items";
import { activePins, candidateCharacters, narrowByCharacter, runsForRecommendation, setPin as pinTo, tapListPin, type Pins } from "../../lib/ui/day-narrow";
import { bossImageUrl } from "../../lib/boss-icons";
import { CharacterFace } from "../components/CharacterFace";
import { PLAN_TEXT } from "../../lib/ui/plan-text";
import { keepRecommendation, planAvailability, segmentTotalMinutes, buildDayRuns, chipText, remainingMustDos, pickDone, plannedMesoPerUnit, recommendRuns, confirmPayload, cyclePick, picksFromPlan, planOrder, runsFromPicks, segmentsFromPicks, segmentView, historyDefaultId, storedPickState, tapMeaning, type Picks, type RunGroup } from "../../lib/ui/day";
import { koMessage } from "../../lib/ui/messages";
import { formatMesoOk } from "../../lib/ui/meso";
import { remainingUnits } from "../../lib/week-logic";
import { Spinner } from "../components/Spinner";
import { stopwatchView, type Stopwatch } from "../../lib/ui/exec";
import { BossCell } from "../components/BossCell";
import { confirmDayPlanAction, loadDayPlanHistoryAction, reviseDayPlanAction } from "./day-actions";
import type { WeekData, WeekTodo } from "./types";
import { WeekTile, type PickMode, type WeekTileContext } from "./WeekView";

export type DayLoad = { items: DopingItem[] | null; itemsProblem: string | null; stored: DayPlanDetail | null; today: string };

const MINUTES_MIN = 1;
const MINUTES_MAX = 1440;
const MINUTES_DEFAULT = 60;
const PIN_CONFLICT = "고정 순서가 맞지 않습니다";
const QUICK_MINUTES = [30, 60, 90, 120];

type Timers = {
  get: (id: string) => Stopwatch | undefined;
  toggle: (id: string) => void;
  reset: (id: string) => void;
};

function PlanCards({ segments, items, names, colors, renderTile }: {
  segments: Segment[]; items: readonly DopingItem[]; names: ReadonlyMap<string, string>; colors: ReadonlyMap<string, string>;
  renderTile: (g: RunGroup, owner: string) => ReactNode;
}) {
  return (
    <div className="pd-hl" role="region" aria-label="계획" tabIndex={0}>
      {segments.map((seg, i) => {
        const { cols } = segmentView(seg, items);
        const color = colors.get(seg.characterId);
        const name = names.get(seg.characterId);
        const groups = [...new Map(cols.flatMap((c) => c.runs.map((g) => [g.run.todoId, g] as const))).values()];
        return (
          <section key={`${seg.characterId}:${i}`} className="pd-hseg" style={color ? ({ "--cc": color } as CSSProperties) : undefined}>
            <div className="pd-hseghead">
              <CharacterFace name={name ?? ""} />
              {name && <span className="pd-segname" title={name}>{name}</span>}
              <span className="pd-segmin">{segmentTotalMinutes(seg)}{PLAN_TEXT.minutes}</span>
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
  const [pins, setPins] = useState<Pins>({});
  const [only, setOnly] = useState<string | null>(null); // character icon filter
  const [revising, setRevising] = useState(false);
  const [rec, setRec] = useState<{ plan: Plan; picks: Picks; pins: Pins; minutes: number } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false); // a second click before the screen re-renders must not send a second request

  const pinnable = useMemo(() => new Set(runs.filter((r) => r.kind === "boss").map((r) => r.todoId)), [runs]);
  const active = useMemo(() => activePins(pins, pinnable), [pins, pinnable]);
  const pinned = Object.keys(active).length > 0;
  const characters = useMemo(() => candidateCharacters(runs), [runs]);
  // Narrowed candidates; pinned and picked ones stay reachable whatever the filter says.
  const pickable = useMemo(() => new Set([...narrowByCharacter(runs, only).map((r) => r.todoId), ...Object.keys(picks), ...Object.keys(active)]), [runs, only, picks, active]);

  // The recommendation is just a pre-selection: the first change falls back to arrange() and the source becomes `own`.
  // With pins the must-do planner runs; a budget that is too small leaves `need` and no plan.
  const { plan, need, conflict } = useMemo<{ plan: Plan; need: number | null; conflict: boolean }>(() => {
    const kept = keepRecommendation(rec, picks, active);
    if (kept) return { plan: kept, need: kept.minutes > minutes ? Math.ceil(kept.minutes) : null, conflict: false }; // minutes are only the budget
    const chosen = runsFromPicks(runs, picks);
    if (!pinned) {
      const p = arrange(chosen, items);
      return revising && p.minutes > minutes ? { plan: p, need: Math.ceil(p.minutes), conflict: false } : { plan: p, need: null, conflict: false }; // a revision never saves over its budget
    }
    const r = arrangeWithMustDos(runs, chosen, items, minutes, active);
    if (r.ok) return { plan: r.plan, need: null, conflict: false };
    // pinConflict: first/last pins cannot share one visit per character; no plan, saving stays blocked until a pin changes
    return { plan: arrange([], items), need: "requiredMinutes" in r ? r.requiredMinutes : 0, conflict: "pinConflict" in r };
  }, [rec, picks, active, pinned, runs, items, minutes, revising]);
  const order = useMemo(() => new Map(planOrder(plan).map((id, i) => [id, i + 1] as const)), [plan]);
  const { show: showPlan, canConfirm: hasPicks } = planAvailability(picks, plan, need);
  const source = keepRecommendation(rec, picks, active) ? "recommended" : "own";

  const setN = (n: number) => setMinutes(Math.min(MINUTES_MAX, Math.max(MINUTES_MIN, Math.round(n) || MINUTES_MIN)));
  const recommendNow = () => {
    const r = recommendWithMustDos(runsForRecommendation(runs, only, active), items, minutes, active, monthly);
    if (!r.ok) {
      if ("pinConflict" in r) setError(PIN_CONFLICT);
      else if ("requiredMinutes" in r) setError(`최소 ${r.requiredMinutes}분`);
      else { setPins(activePins(active, new Set(runs.map((x) => x.todoId).filter((id) => !r.unavailableTodoIds.includes(id))))); setError("고를 수 없는 항목이 있습니다"); }
      return;
    }
    setPicks(picksFromPlan(r.plan));
    setRec({ plan: r.plan, picks: picksFromPlan(r.plan), pins: { ...active }, minutes });
    setError(null);
  };
  // Inside the plan: a pinned boss is un-pinned and removed; an optional one keeps the unit cycle / removal.
  const toggle = (t: WeekTodo) => {
    if (pins[t.id] && pinnable.has(t.id)) { const r = tapListPin(pins, picks, t.id, remainingUnits(t)); setPins(r.pins); setPicks(r.picks); }
    else setPicks((cur) => cyclePick(cur, t.id, remainingUnits(t)));
    setError(null);
  };
  // In the home list: a boss toggles the required pin (a recommended one becomes required); missions keep the unit cycle.
  const tapList = (t: WeekTodo) => {
    if (!pinnable.has(t.id)) { toggle(t); return; }
    const r = tapListPin(pins, picks, t.id, remainingUnits(t));
    setPins(r.pins); setPicks(r.picks); setError(null);
  };
  const setPin = (t: WeekTodo, place: "first" | "any" | "last") => {
    const r = pinTo(pins, picks, t.id, place, remainingUnits(t));
    setPins(r.pins); setPicks(r.picks); setError(null);
  };

  const reset = () => { setPicks({}); setPins({}); setOnly(null); setRec(null); setError(null); };
  // Replan from a confirmed plan: its unfinished must-dos keep their pins and stay picked.
  const startRevise = () => {
    if (!stored) return;
    const keep: Pins = { ...remainingMustDos(stored.picks, runs) };
    reset();
    setPins(keep);
    setPicks(Object.fromEntries(Object.keys(keep).map((id) => [id, runs.find((r) => r.todoId === id)?.units ?? 1])));
    setMinutes(stored.plan.budget_minutes);
    setRevising(true);
  };
  const cancelRevise = () => { reset(); setRevising(false); };
  // Back to the start state of an unconfirmed plan (browser state only).
  const clear = () => { reset(); setMinutes(MINUTES_DEFAULT); };
  const hasAnything = Object.keys(picks).length > 0 || Object.keys(pins).length > 0 || !!rec;

  async function confirm() {
    if (inFlight.current || confirming || hasDraft || !hasPicks) return;
    inFlight.current = true;
    setConfirming(true);
    setError(null);
    try {
      const payload = confirmPayload(plan, minutes, source, data?.today);
      const r = revising && stored
        ? await reviseDayPlanAction({ ...payload, today: data?.today, expectedVersionId: stored.plan.id })
        : await confirmDayPlanAction(payload);
      if (r.ok) {
        onStored(r.stored); // the screen shows the STORED plan (also after a conflict or an already confirmed plan)
        if (revising) { reset(); setRevising(false); }
        if ("conflict" in r && r.conflict) setError("계획이 이미 바뀌었습니다");
      } else setError(koMessage(r.field, r.message));
    } catch {
      setError("서버에 연결하지 못했습니다");
    } finally {
      inFlight.current = false;
      setConfirming(false);
    }
  }

  // What the home cells get: pick mode while the panel is open without a plan (or while replanning); the plan's badges once one exists; else nothing.
  function pickMode(panelOpen: boolean): PickMode | undefined {
    if (tapMeaning(panelOpen, !!stored && !revising) === "pick") return { active: true, picks, order, pickable, toggle, tapList, pins: active, pinnable, setPin, only };
    if (stored) return {
      active: false, ...storedPickState(stored.picks), pickable, toggle: () => {},
      completed: new Set(stored.picks.filter((p) => pickDone(p, todoById.get(p.todo_id))).map((p) => p.todo_id)),
    };
    return undefined;
  }
  return { runs, monthly, todoById, names, items, stored, minutes, setN, rec, plan, need, conflict, showPlan, hasPicks, confirming, error, hasDraft, recommendNow, confirm, pickMode, characters, only, setOnly, pins: active, revising, startRevise, cancelRevise, clear, hasAnything };
}
export type DayPlanner = ReturnType<typeof useDayPlanner>;

// The collapsible `오늘 계획` panel between the summary and the character cards.
export function DayPanel({ planner: pl, data, loading, failed = false, onRetry = () => {}, open, onToggle, colors, ctx, timers, icons }: {
  icons: Record<string, string>; planner: DayPlanner; data: DayLoad | null; loading: boolean; failed?: boolean; onRetry?: () => void; open: boolean; onToggle: () => void; colors: Map<string, string>;
  ctx: WeekTileContext; timers: Timers;
}) {
  const { stored, items, monthly, todoById, names, plan, rec, minutes } = pl;
  const showStored = !!stored && !pl.revising;
  const storedPicks = new Map(stored?.picks.map((p) => [p.todo_id, p]));
  const mesoOf = (id: string) => plannedMesoPerUnit(todoById.get(id), ctx.cut);
  const segments = showStored ? segmentsFromPicks(stored!.picks, mesoOf) : plan.segments;
  const total = showStored ? segments.reduce((sum, segment) => sum + segment.meso, 0) : plan.meso;
  const iconMap = useMemo(() => new Map(Object.entries(icons)), [icons]);
  const [selected, setSelected] = useState<string | null>(null);
  const [history, setHistory] = useState<DayPlanDetail[] | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const storedId = stored?.plan.id;
  const loadingHistory = useRef(false);
  const currentId = useRef(storedId);
  currentId.current = storedId;
  useEffect(() => { setHistory(null); setSelected(null); setHistoryOpen(false); setHistoryError(false); loadingHistory.current = false; }, [storedId]); // a new version: reload on the next look
  const toggleHistory = async () => {
    if (historyOpen) { setHistoryOpen(false); return; }
    setHistoryOpen(true);
    if (history || !data || loadingHistory.current) return; // a second tap while loading must not send a second request
    loadingHistory.current = true;
    const asked = storedId; // a reply for an older version must not fill a newer one
    setHistoryError(false);
    try {
      const r = await loadDayPlanHistoryAction(data.today);
      if (currentId.current !== asked) return;
      if (r.ok) setHistory(r.history); else setHistoryError(true);
    } catch { if (currentId.current === asked) setHistoryError(true); } finally { if (currentId.current === asked) loadingHistory.current = false; }
  };
  const summary = showStored ? chipText(stored, todoById) : pl.showPlan ? `오늘 ${minutes}분` : "";
  const revenue = formatMesoOk(total);
  const barLabel = summary
    ? `오늘 계획, ${summary.slice("오늘 ".length)}${showStored ? " 완료" : ""}, ${revenue}${showStored ? ", 확정됨" : ""}`
    : "오늘 계획";
  const cards = (
    <PlanCards segments={segments} items={items} names={names} colors={colors} renderTile={(g, owner) => {
      const id = g.run.todoId;
      const todo = todoById.get(id);
      const pick = storedPicks.get(id);
      if (!todo) return pick ? <SnapshotTile pick={pick} kind={g.run.kind ?? "mission"} imageUrl={g.run.kind !== "mission" ? bossImageUrl(iconMap, pick.title) : null} orphan /> : null;
      return (
        <>
          <WeekTile todo={todo} monthly={monthly.has(id)} owner={owner} ctx={ctx} showPlannedUnits inPlan />
          {showStored && pick && todo.kind === "boss" && <TimerPill title={todo.title} timer={timers.get(id)} plannedMinutes={pick.planned_minutes}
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
  else if (!data && failed) {
    // No successful lookup yet: never show the "no plan" state, and offer no confirm/recommend until a lookup succeeds.
    body = (
      <div className="pd-dayact">
        <p className="pd-err" role="alert">오늘 계획을 불러오지 못했습니다</p>
        <button type="button" className="pd-ab" aria-label="다시 불러오기" title="다시 불러오기" onClick={onRetry}>
          <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5v4h4M4.4 8.7a6 6 0 1 1-.1 3.1" /></svg>
        </button>
      </div>
    );
  } else if (showStored) {
    body = (
      <>
        {cards}
        <div className="pd-dayact">
          <button type="button" className="pd-ab" aria-label="다시 계획" title="다시 계획" disabled={pl.hasDraft} onClick={pl.startRevise}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5v4h4M4.4 8.7a6 6 0 1 1-.1 3.1" /></svg>
          </button>
          <button type="button" className="pd-ab" aria-label="계획 기록" title="계획 기록" aria-expanded={historyOpen} onClick={toggleHistory}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 10a6.5 6.5 0 102-4.6M3.5 3.5v3h3M10 6.5V10l2.5 1.5" /></svg>
          </button>
        </div>
        {historyOpen && (
          <div className="pd-snaps" aria-label="계획 기록">
            {historyError && <p className="pd-err" role="alert">불러오지 못했습니다</p>}
            {!history && !historyError && <Spinner />}
            {history && history.length > 0 && (() => {
              const shown = history.find((h) => h.plan.id === selected) ?? history.find((h) => h.plan.id === historyDefaultId(history.map((x) => x.plan.id))) ?? history[0];
              const move = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
                const to = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? history.length - 1 : -1;
                if (to < 0 || to >= history.length) return;
                e.preventDefault();
                setSelected(history[to].plan.id);
                document.getElementById(`pd-ver-${history[to].plan.id}`)?.focus();
              };
              return (
                <>
                  <div className="pd-vers" role="tablist" aria-label="계획 버전">
                    {history.map((h, i) => (
                      <button type="button" key={h.plan.id} id={`pd-ver-${h.plan.id}`} role="tab" className="pd-ver" aria-selected={h.plan.id === shown.plan.id} aria-controls="pd-verpanel" tabIndex={h.plan.id === shown.plan.id ? 0 : -1}
                        aria-label={`${i + 1}번째 계획, ${h.plan.budget_minutes}분${h.plan.id === storedId ? ", 현재" : ""}`} onClick={() => setSelected(h.plan.id)} onKeyDown={(e) => move(e, i)}>
                        {i + 1}
                      </button>
                    ))}
                  </div>
                  <div id="pd-verpanel" role="tabpanel" className="pd-snap" aria-labelledby={`pd-ver-${shown.plan.id}`}>
                    <span className="pd-snaplabel">{`${shown.plan.budget_minutes}분`}</span>
                    <PlanCards segments={segmentsFromPicks(shown.picks, mesoOf)} items={items} names={names} colors={colors}
                      renderTile={(g) => { const pk = shown.picks.find((x) => x.todo_id === g.run.todoId); return pk ? <SnapshotTile pick={pk} kind={g.run.kind ?? "mission"} imageUrl={g.run.kind !== "mission" ? bossImageUrl(iconMap, pk.title) : null} /> : null; }} />
                  </div>
                </>
              );
            })()}
          </div>
        )}
      </>
    );
  } else {
    // ---- no plan yet
    const warn = plan.warnings.find((w) => w.kind === "shortest-run");
    body = (
      <>
        <div className="pd-dayctl">
          {pl.characters.length > 1 && (
            <span className="pd-charrow" role="group" aria-label="캐릭터">
              {pl.characters.map((id) => (
                <button type="button" key={id} className="pd-charbtn" style={{ "--cc": colors.get(id) } as CSSProperties}
                  aria-pressed={pl.only === id} aria-label={names.get(id) ?? ""} title={names.get(id)} onClick={() => pl.setOnly(pl.only === id ? null : id)}>
                  <CharacterFace name={names.get(id) ?? ""} />
                </button>
              ))}
            </span>
          )}
          <span className="pd-stepper" role="group" aria-label="분">
            <button type="button" aria-label="분 줄이기" disabled={minutes <= MINUTES_MIN} onClick={() => pl.setN(minutes - 1)}>−</button>
            <input aria-label="분" inputMode="numeric" value={minutes} onChange={(e) => pl.setN(Number(e.target.value.replace(/\D/g, "")))} />
            <button type="button" aria-label="분 늘리기" disabled={minutes >= MINUTES_MAX} onClick={() => pl.setN(minutes + 1)}>+</button>
          </span>
          <span className="pd-chips" role="group" aria-label="빠른 선택">
            {QUICK_MINUTES.map((m) => <button type="button" key={m} className="pd-chip" aria-pressed={minutes === m} onClick={() => pl.setN(m)}>{m}</button>)}
          </span>
          <button type="button" className="pd-ab" aria-label="추천" title={data?.itemsProblem ?? "추천"} disabled={!!data?.itemsProblem || !data?.items || pl.runs.length === 0} onClick={pl.recommendNow}>
            <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="4.5" y="2.5" width="11" height="15" rx="2" /><path d="M7 5.5h6M7.5 9.5h.01M10 9.5h.01M12.5 9.5h.01M7.5 12.5h.01M10 12.5h.01M12.5 12.5h.01M7.5 15h.01M10 15h.01M12.5 15h.01" /></svg>
          </button>
        </div>
        {data?.itemsProblem && <p className="pd-err" role="status">{data.itemsProblem}</p>}
        {pl.showPlan && cards}
        {!pl.showPlan && rec && warn?.kind === "shortest-run" && <p className="pd-dim" role="status">{`가장 짧은 항목 ${warn.title} ${warn.minutes}분`}</p>}
        {pl.conflict && pl.error !== PIN_CONFLICT && <p className="pd-err" role="status">{PIN_CONFLICT}</p>}
        {!!pl.need && <p className="pd-err" role="status">{`최소 ${pl.need}분`}</p>}
        {rec && !pl.showPlan && !warn && !pl.conflict && pl.error !== PIN_CONFLICT && <p className="pd-dim" role="status">{`${minutes}분 안에 넣을 항목이 없습니다`}</p>}
        <div className="pd-dayact">
          {pl.revising && (
            <button type="button" className="pd-ab" aria-label="취소" title="취소" onClick={pl.cancelRevise}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5.5 5.5l9 9M14.5 5.5l-9 9" /></svg>
            </button>
          )}
          {!pl.revising && pl.hasAnything && (
            <button type="button" className="pd-ab" aria-label={PLAN_TEXT.reset} title={PLAN_TEXT.reset} disabled={pl.confirming} onClick={pl.clear}>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6" /></svg>
            </button>
          )}
          {pl.hasDraft && (
            <span className="pd-hint" title="반영 안 된 변경이 있어 확정할 수 없습니다" aria-label="반영 안 된 변경이 있어 확정할 수 없습니다">
              <svg className="pd-i" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7" /><path d="M10 6.5v4.2M10 13.3v.1" /></svg>
            </span>
          )}
          <button type="button" className="pd-confirm pd-primary" aria-label={pl.revising ? "저장" : undefined} title={pl.revising ? "저장" : undefined} disabled={pl.confirming || pl.hasDraft || !pl.hasPicks} aria-busy={pl.confirming || undefined} onClick={pl.confirm}>
            {pl.confirming ? <Spinner /> : pl.revising ? <svg className="pd-i" viewBox="0 0 20 20" aria-hidden="true"><path d="M4.5 10.5l3.5 3.5 7.5-8" /></svg> : "확정"}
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

function SnapshotTile({ pick, kind, imageUrl, orphan = false }: { pick: DayPlanPick; kind: "boss" | "mission"; imageUrl: string | null; orphan?: boolean }) {
  const done = pickDone(pick, undefined);
  const unit = Math.round(pick.planned_minutes / pick.planned_units);
  return (
    <BossCell
      title={pick.title} label={`${pick.title}, ${unit}분, 계획 ${pick.planned_units}회${done ? ", 완료" : ""}${orphan ? ", 원래 항목 없음" : ""}`}
      kind={kind} monthly={false} locked done={done} pickNo={pick.position} planDone={done}
      minutes={unit} times={pick.planned_units > 1 ? pick.planned_units : undefined}
      doping={pick.doping} imageUrl={imageUrl} reward={null} onClick={() => {}}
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
      <button type="button" className="pd-timerbtn" aria-pressed={running} aria-label={`${title} 타이머 ${action}`} title={action} disabled={!running && !canStart} onClick={onToggle}>
        <span className="pd-timervalue">{time}</span>
      </button>
      <button type="button" aria-label={`${title} 타이머 초기화`} title="초기화" disabled={!timer} onClick={onReset}>
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 5v4h4M4.4 8.7a6 6 0 1 1-.1 3.1" /></svg>
      </button>
    </div>
  );
}
