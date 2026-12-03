"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { bossImageUrl } from "../../lib/boss-icons";
import { applyChanges } from "../../lib/ui/apply-client";
import { nextFocusIndex } from "../../lib/ui/leave";
import { koMessage } from "../../lib/ui/messages";
import {
  DRILL_VALUES, chipText, faceLetters, faceSrc, filterGroups, groupCandidates, minutesTone, overlayChanges, overlayChoices, previousText, rowLine, clampMinutes,
  type DrillValue, type OverlayChoice, type RetroOverlay,
} from "../../lib/ui/retro";
import { RETRO_OVERLAY_TEXT as T } from "../../lib/ui/retro-text";
import { Spinner } from "../components/Spinner";
import { Stepper } from "./EditView";
import { loadRetroOverlayAction } from "./retro-actions";

const FOCUSABLE = "button:not(:disabled), input:not(:disabled)";

// Square portrait with the character color as outline; the first two letters stand in until the job face exists (or fails to load).
function Face({ jobKey, name }: { jobKey: string | null; name: string | null }) {
  const src = faceSrc(jobKey);
  const [failed, setFailed] = useState(false);
  return (
    <span className="pd-rface" aria-hidden="true">
      {src && !failed ? <img src={src} alt="" width={56} height={56} onError={() => setFailed(true)} /> : faceLetters(name)}
    </span>
  );
}

function BossIcon({ title, icons }: { title: string; icons: ReadonlyMap<string, string> }) {
  const url = bossImageUrl(icons, title);
  return <span className="pd-roico" aria-hidden="true">{url ? <img src={url} alt="" width={30} height={30} /> : faceLetters(title)}</span>;
}

type CardProps = { name: string | null; color: string | null; jobKey: string | null; children: React.ReactNode };
function Card({ name, color, jobKey, children }: CardProps) {
  return (
    <section className="pd-rgrp" style={color ? ({ "--cc": color } as CSSProperties) : undefined} aria-label={name ?? undefined}>
      <div className="pd-rpor"><Face jobKey={jobKey} name={name} />{name && <span className="pd-rjob" title={name}>{name}</span>}</div>
      <div className="pd-rbl">{children}</div>
    </section>
  );
}

function Decision({ retro, icons, locked, onBusy, onDecided }: { retro: RetroOverlay; icons: ReadonlyMap<string, string>; locked: boolean; onBusy: (busy: boolean) => void; onDecided: (planId: string) => void }) {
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
        <Card key={g.characterId} name={g.characterName} color={g.characterColor} jobKey={jobs.get(g.characterId) ?? null}>
          {g.rows.map((r) => {
            const c = choices[r.entryId];
            const tone = minutesTone(r.registrationDiffMinutes);
            return (
              <div key={r.entryId} className="pd-rrow2" data-off={c.on ? undefined : "1"}>
                <BossIcon title={r.title} icons={icons} />
                <span className="pd-ron">{r.title}</span>
                <span className="pd-rtx" data-tone={tone || undefined}>{`${T.before} ${r.registeredMinutes}${T.minutes} → ${T.lastWeek} ${r.actualMinutesPerUnit}${T.minutes}`}</span>
                <span className="pd-rctl">
                  <Stepper label={r.title} value={c.minutes} min={1} max={10000} disabled={!c.on} onChange={(n) => set(r.entryId, { minutes: clampMinutes(n) })} />
                  <span className="pd-rtx">{T.minutes}</span>
                  <button type="button" role="checkbox" aria-checked={c.on} aria-label={`${r.title} ${T.apply}`} className="pd-rck" onClick={() => set(r.entryId, { on: !c.on })} />
                </span>
              </div>
            );
          })}
        </Card>
      ))}
      {error && <p className="pd-err" role="alert">{error}</p>}
      <div className="pd-ract">
        <button type="button" className="pd-link2" disabled={busy} onClick={() => send(true)}>{T.skip}</button>
        <button type="button" className="pd-primary pd-rapply" disabled={busy} aria-label={busy ? T.applying : undefined} onClick={() => send(false)}>{busy ? <Spinner /> : T.apply}</button>
      </div>
    </div>
  );
}

// The weekly retro as a sheet over the home. One payload per week: the chips only filter it on the client.
export function RetroOverlayView({ startId, icons, locked, onClose, onDecided }: { startId: string | undefined; icons: Record<string, string>; locked: boolean; onClose: () => void; onDecided: (planId: string) => void }) {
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
            {decide && <Decision retro={retro} icons={iconMap} locked={locked} onBusy={setDeciding} onDecided={onDecided} />}
            <ul className="pd-rchips">
              {DRILL_VALUES.map((k) => (
                <li key={k}>
                  <button type="button" className="pd-rchip" aria-pressed={drill === k} onClick={() => setDrill(k)}>
                    <b>{chipText(retro.chips, k)}</b>
                    <i>{`${T.previous} ${retro.previous ? chipText(retro.previous.chips, k) : T.none}`}</i>
                    <span>{T.chips[k]}</span>
                  </button>
                </li>
              ))}
            </ul>
            {groups.length === 0 ? <p className="pd-dim pd-rmid">{T.empty}</p> : groups.map((g) => (
              <Card key={g.characterId ?? "-"} name={g.characterName} color={g.characterColor} jobKey={g.jobKey}>
                {g.rows.map((r) => {
                  const line = rowLine(r);
                  return (
                    <div key={r.todoId} className="pd-rrow2">
                      <BossIcon title={r.title} icons={iconMap} />
                      <span className="pd-ron">{r.title}</span>
                      <span className="pd-rtx" data-tone={line.tone || undefined}>{line.text}<span className="pd-dim">{` · ${previousText(r.previous)}`}</span></span>
                    </div>
                  );
                })}
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
