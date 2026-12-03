"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { bossImageUrl } from "../../lib/boss-icons";
import { difficultyKey } from "../../lib/ui/boss-cell";
import { applyChanges } from "../../lib/ui/apply-client";
import { nextFocusIndex } from "../../lib/ui/leave";
import { koMessage } from "../../lib/ui/messages";
import {
  DRILL_VALUES, chipText, faceLetters, filterGroups, groupCandidates, minutesTone, overlayChanges, overlayChoices, rowLine, isFaded, type RetroRowUnits, clampMinutes,
  type DrillValue, type OverlayChoice, type Tone, type RetroOverlay,
} from "../../lib/ui/retro";
import { RETRO_OVERLAY_TEXT as T } from "../../lib/ui/retro-text";
import { CharacterFace } from "../components/CharacterFace";
import { Spinner } from "../components/Spinner";
import { Stepper } from "./EditView";
import { loadRetroOverlayAction } from "./retro-actions";

const FOCUSABLE = "button:not(:disabled), input:not(:disabled)";

// The mission/boss tile of the home cell: difficulty-colored frame, boss icon or the first two letters. The name lives in title/aria-label only.
function Tile({ title, isBoss, icons, period }: { title: string; isBoss: boolean; icons: ReadonlyMap<string, string>; period?: "w" | "m" }) {
  const url = isBoss ? bossImageUrl(icons, title) : null;
  const letters = faceLetters(title);
  return (
    <span className="pd-ico" role="img" aria-label={title} title={title} data-n={letters.length > 1 ? 2 : 1} data-d={isBoss ? difficultyKey(title) ?? undefined : undefined} data-p={period}>
      {url ? <img src={url} alt="" width={50} height={50} /> : <span aria-hidden="true">{letters}</span>}
    </span>
  );
}

// The timer icon of the home cell with minutes beside it (blank when there is no number, so tiles keep their height).
function Clock({ minutes, tone }: { minutes: number | null; tone?: Tone }) {
  return (
    <span className="pd-tm" data-tone={tone || undefined} aria-hidden="true">
      {minutes === null ? null : <><svg viewBox="0 0 12 12"><circle cx="6" cy="7" r="4" /><path d="M6 7V4.8M4.5 1.2h3" /></svg>{minutes}{T.minutes}</>}
    </span>
  );
}

type CardProps = { name: string | null; color: string | null; jobKey: string | null; children: React.ReactNode };
function Card({ name, color, jobKey, children }: CardProps) { // same grammar as the home character card
  return (
    <section className="pd-rgrp" style={color ? ({ "--cc": color } as CSSProperties) : undefined} aria-label={name ?? undefined}>
      <div className="pd-rpor"><CharacterFace name={name ?? ""} jobKey={jobKey} />{name && <span className="pd-rjob" title={name}>{name}</span>}</div>
      <div className="pd-rbl">{children}</div>
    </section>
  );
}

function Decision({ retro, icons, colors, locked, onBusy, onDecided }: { retro: RetroOverlay; icons: ReadonlyMap<string, string>; colors: ReadonlyMap<string, string>; locked: boolean; onBusy: (busy: boolean) => void; onDecided: (planId: string) => void }) {
  const jobs = useMemo(() => new Map(retro.groups.map((g) => [g.characterId, g.jobKey])), [retro]);
  const [choices, setChoices] = useState<Record<string, OverlayChoice>>(() => overlayChoices(retro.decisionRows));
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const set = (id: string, patch: Partial<OverlayChoice>) => setChoices((c) => ({ ...c, [id]: { ...c[id], ...patch } }));

  // Double-click guard: the ref blocks a second call before the busy state has rendered.
  async function send(skip: boolean) {
    if (locked || sending.current) return;
    sending.current = true;
    setBusy(true);
    onBusy(true);
    setError(null);
    try {
      const planId = retro.plan.root_id;
      const r = await applyChanges([{ op: "retro.decide", planId, changes: skip ? [] : overlayChanges(choices) }]);
      const first = r.ok ? r.data.results[0] : undefined;
      if (r.ok && first?.ok) { onDecided(planId); return; }
      setError(r.ok ? koMessage(undefined, first && !first.ok ? first.message : "") : koMessage(undefined, r.message));
    } finally {
      sending.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <div className="pd-rdec" aria-busy={busy || undefined}>
      <h2 className="pd-rh">{T.decide}</h2>
      {groupCandidates(retro.decisionRows).map((g) => (
        <Card key={g.characterId} name={g.characterName} color={colors.get(g.characterId) ?? g.characterColor} jobKey={jobs.get(g.characterId) ?? null}>
          {g.rows.map((r) => {
            const c = choices[r.entryId];
            const tone = minutesTone(r.registrationDiffMinutes);
            return (
              <div key={r.entryId} className="pd-rrow2" data-off={c.on ? undefined : "1"}>
                <span className="pd-rcol"><Clock minutes={r.registeredMinutes} /><Tile title={r.title} isBoss icons={icons} /></span>
                <span className="pd-rmd" aria-hidden="true"><svg className="pd-rarrow" viewBox="0 0 20 20"><path d="M3 10h13M11 5l5 5-5 5" /></svg></span>
                <span className="pd-rcol"><Clock minutes={r.actualMinutesPerUnit} tone={tone} /><Tile title={r.title} isBoss icons={icons} /></span>
                <span className="pd-rmd pd-rstep"><Stepper label={r.title} value={c.minutes} min={1} max={10000} disabled={!c.on} onChange={(n) => set(r.entryId, { minutes: clampMinutes(n) })} /></span>
                <span className="pd-rmd pd-rcheck"><button type="button" role="checkbox" aria-checked={c.on} aria-label={`${r.title} ${T.apply}`} className="pd-rck" onClick={() => set(r.entryId, { on: !c.on })} /></span>
              </div>
            );
          })}
        </Card>
      ))}
      {error && <p className="pd-err" role="alert">{error}</p>}
      <div className="pd-ract">
        <button type="button" className="pd-rbtn" disabled={busy} onClick={() => send(true)}>{T.skip}</button>
        <button type="button" className="pd-primary pd-rbtn" disabled={busy} aria-label={busy ? T.applying : undefined} onClick={() => send(false)}>{busy ? <Spinner /> : T.apply}</button>
      </div>
    </div>
  );
}

// The weekly retro as a sheet over the home. One payload per week: the chips only filter it on the client.
export function RetroOverlayView({ startId, icons, colors, locked, onClose, onDecided }: { startId: string | undefined; icons: Record<string, string>; colors: ReadonlyMap<string, string>; locked: boolean; onClose: () => void; onDecided: (planId: string) => void }) {
  const iconMap = useMemo(() => new Map(Object.entries(icons)), [icons]);
  const [retro, setRetro] = useState<RetroOverlay | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [drill, setDrill] = useState<DrillValue>("all");
  const cache = useRef(new Map<string, RetroOverlay>());
  const newer = useRef<string[]>([]); // weeks we walked back from, newest last
  const token = useRef(0);
  const sheet = useRef<HTMLDivElement>(null);

  async function show(id: string | undefined) {
    const mine = ++token.current;
    const hit = id ? cache.current.get(id) : undefined;
    if (hit) { setRetro(hit); setState("ready"); setDrill("all"); return true; }
    setState("loading");
    try {
      const r = await loadRetroOverlayAction(id);
      if (mine !== token.current) return false;
      if (!r.ok || !r.retro) { setState(r.ok ? "ready" : "error"); if (r.ok) setRetro(null); return false; }
      cache.current.set(r.retro.plan.root_id, r.retro);
      setRetro(r.retro);
      setState("ready");
      setDrill("all");
      return true;
    } catch {
      if (mine === token.current) setState("error");
      return false;
    }
  }
  useEffect(() => { void show(startId); return () => { token.current++; }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const prevId = retro?.previous?.planId;
  const nextId = newer.current.at(-1);
  const goPrev = async () => { if (!retro || !prevId) return; const from = retro.plan.root_id; if (await show(prevId)) newer.current.push(from); };
  const goNext = () => { const id = newer.current.pop(); if (id) void show(id); };

  const [deciding, setDeciding] = useState(false); // a decision is in flight: nothing in the sheet can be used or closed
  const frozen = locked || deciding;
  const close = () => { if (!frozen) onClose(); };
  // Esc closes, Tab stays inside the sheet.
  useEffect(() => {
    sheet.current?.focus();
    const key = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); close(); }
      else if (ev.key === "Tab") {
        const els = [...(sheet.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? [])];
        ev.preventDefault();
        els[nextFocusIndex(els.indexOf(document.activeElement as HTMLElement), els.length, ev.shiftKey)]?.focus();
      }
    };
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  });

  const groups = useMemo(() => (retro ? filterGroups(retro.groups, drill) : []), [retro, drill]);
  const decide = retro && !retro.decision && retro.decisionRows.length > 0;

  return (
    <div className="pd-rov" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="pd-rsheet" ref={sheet} tabIndex={-1} role="dialog" aria-modal="true" aria-label={T.dialog} inert={frozen}>
        <header className="pd-rhd">
          <button type="button" className="pd-ib" aria-label={T.prevWeek} title={T.prevWeek} disabled={!prevId} onClick={goPrev}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 5l-5 5 5 5" /></svg></button>
          <h1 className="pd-rtt">{retro?.plan.title ?? ""}</h1>
          <button type="button" className="pd-ib" aria-label={T.nextWeek} title={T.nextWeek} disabled={!nextId} onClick={goNext}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 5l5 5-5 5" /></svg></button>
          <button type="button" className="pd-ib" aria-label={T.close} title={T.close} onClick={close}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg></button>
        </header>
        {state === "loading" && <p className="pd-rmid" role="status"><Spinner /></p>}
        {state === "error" && <p className="pd-err pd-rmid" role="alert">{T.loadFailed}</p>}
        {state === "ready" && !retro && <p className="pd-dim pd-rmid">{T.empty}</p>}
        {state === "ready" && retro && (
          <div key={retro.plan.root_id}>
            {decide && <Decision retro={retro} icons={iconMap} colors={colors} locked={locked} onBusy={setDeciding} onDecided={onDecided} />}
            <ul className="pd-rchips">
              {DRILL_VALUES.map((k) => (
                <li key={k}>
                  <button type="button" className="pd-rchip" aria-pressed={drill === k} onClick={() => setDrill(k)}>
                    <b>{chipText(retro.chips, k)}</b>
                    <span>{T.chips[k]}</span>
                  </button>
                </li>
              ))}
            </ul>
            {groups.length === 0 ? <p className="pd-dim pd-rmid">{T.empty}</p> : groups.map((g) => (
              <Card key={g.characterId ?? "-"} name={g.characterName} color={(g.characterId && colors.get(g.characterId)) || g.characterColor} jobKey={g.jobKey}>
                <div className="pd-rflow">
                  {g.rows.map((row) => {
                    const r = row as typeof row & RetroRowUnits;
                    const line = rowLine(r);
                    const monthly = r.periodKind === "monthly";
                    return (
                      <div key={r.todoId} className="pd-rt2" data-faded={isFaded(r) ? "1" : undefined}>
                        <Clock minutes={r.actualMinutes} />
                        <Tile title={r.title} isBoss={r.isBoss} icons={iconMap} period={r.isBoss ? undefined : monthly ? "m" : "w"} />
                        <span className="pd-rtx" data-tone={line.tone || undefined}>{line.text}{line.rest && <small className="pd-rrest">{line.rest}</small>}</span>
                      </div>
                    );
                  })}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
