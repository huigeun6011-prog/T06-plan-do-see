"use client";
import { useRef, useState } from "react";
import { applyChanges } from "../../lib/ui/apply-client";
import { koMessage } from "../../lib/ui/messages";
import { clampMinutes, decisionChanges, defaultChoices, type Choice, type PendingRetro } from "../../lib/ui/retro";
import { Spinner } from "../components/Spinner";

// The one question after a finished week: per boss with a difference, keep the registered minutes or take the average. One `확인`.
export function RetroCard({ retro, locked, onBusy, onDone }: { retro: PendingRetro; locked: boolean; onBusy: (busy: boolean) => void; onDone: () => void }) {
  const { rows } = retro;
  const [choices, setChoices] = useState<Record<string, Choice>>(() => defaultChoices(rows));
  const [busy, setBusy] = useState(false);
  const sending = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const set = (entryId: string, patch: Partial<Choice>) => setChoices((c) => ({ ...c, [entryId]: { ...c[entryId], ...patch } }));

  // `확인` sends the rows set to change; `넘기기` sends an empty list. Either way the week is marked decided, once.
  async function send(skip: boolean) {
    if (locked || sending.current) return;
    sending.current = true;
    setBusy(true);
    onBusy(true);
    setError(null);
    try {
      const r = await applyChanges([{ op: "retro.decide", planId: retro.planId, changes: skip ? [] : decisionChanges(choices) }]);
      const first = r.ok ? r.data.results[0] : undefined;
      if (r.ok && first?.ok) { onDone(); return; }
      setError(r.ok ? koMessage(undefined, first && !first.ok ? first.message : "") : koMessage(undefined, r.message));
    } finally {
      sending.current = false;
      setBusy(false);
      onBusy(false);
    }
  }

  return (
    <section className="pd-card pd-rcard" aria-label="지난 주간 회고" aria-busy={busy || undefined} inert={locked}>
      <h2 className="pd-h">{retro.title} 회고</h2>
      {rows.length === 0 && <p className="pd-dim">바꿀 수 있는 보스 등록이 없습니다.</p>}
      <ul className="pd-rcrows">
        {rows.map((r) => {
          const c = choices[r.entryId];
          return (
            <li key={r.entryId} className="pd-rcrow">
              <span className="pd-rcname">{r.title}<span className="pd-dim"> {r.characterName}</span></span>
              <span className="pd-rcnums">등록 {r.expectedMinutes}분 · 평균 {r.suggestedMinutes}분</span>
              <span className="pd-stepper" role="group" aria-label={`${r.title} 분`}>
                <button type="button" aria-label="줄이기" disabled={busy} onClick={() => set(r.entryId, { minutes: clampMinutes(c.minutes - 1) })}>−</button>
                <output aria-label="바꿀 시간">{c.minutes}</output>
                <button type="button" aria-label="늘리기" disabled={busy} onClick={() => set(r.entryId, { minutes: clampMinutes(c.minutes + 1) })}>+</button>
              </span>
              <span className="pd-seg3 pd-neutral" role="group" aria-label="선택">
                <button type="button" aria-pressed={c.change} disabled={busy} onClick={() => set(r.entryId, { change: true })}>{c.minutes}분으로 바꾸기</button>
                <button type="button" aria-pressed={!c.change} disabled={busy} onClick={() => set(r.entryId, { change: false })}>그대로</button>
              </span>
            </li>
          );
        })}
      </ul>
      {error && <p className="pd-err" role="alert">{error}</p>}
      <div className="pd-rcact">
        <button type="button" className="pd-link2" disabled={busy} onClick={() => send(true)}>넘기기</button>
        {rows.length > 0 && <button type="button" className="pd-confirm pd-primary" disabled={busy} aria-label={busy ? "확인 중" : undefined} onClick={() => send(false)}>{busy ? <Spinner /> : "확인"}</button>}
      </div>
    </section>
  );
}
