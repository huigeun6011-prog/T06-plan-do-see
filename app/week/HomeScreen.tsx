"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import type { CatalogRow } from "../../lib/catalog";
import { applyChanges } from "../../lib/ui/apply-client";
import { afterApply, changeCount, emptyDraft, toChanges, type Draft } from "../../lib/ui/draft";
import { leaveAfter, shouldAskLeave, type LeaveChoice } from "../../lib/ui/leave";
import { koMessage } from "../../lib/ui/messages";
import { applyDraftToWeek, baselineOf } from "../../lib/ui/week-draft";
import type { RegistrationData } from "../register/types";
import { draftProblem } from "../../lib/ui/edit-model";
import { EditView } from "./EditView";
import { useDraft } from "./useDraft";
import { WeekView } from "./WeekView";
import type { WeekData } from "./types";

// One screen, two modes. Nothing is sent until `반영`; every change waits in the draft.
export function HomeScreen({ week, reg, catalog, icons, edit }: { week: WeekData; reg: RegistrationData; catalog: CatalogRow[]; icons: Record<string, string>; edit: boolean }) {
  const router = useRouter();
  const { draft, setDraft, restored, dismissRestored } = useDraft();
  const base = useMemo(() => baselineOf(week, reg), [week, reg]);
  const view = useMemo(() => applyDraftToWeek(week, draft), [week, draft]);
  const count = changeCount(draft, base);
  const problem = draftProblem(draft, reg, catalog);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!count) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [count]);

  async function apply(): Promise<boolean> {
    const keyed = toChanges(draft, base);
    if (!keyed.length || busy) return false;
    setBusy(true);
    setToast(null);
    const r = await applyChanges(keyed.map((k) => k.change));
    setBusy(false);
    if (!r.ok) {
      setToast(koMessage(undefined, r.message));
      router.refresh();
      return false;
    }
    const okKeys: string[] = [];
    const ids: Record<string, string> = {};
    const fails: Record<string, string> = {};
    for (const res of r.data.results) {
      const k = keyed[res.index];
      if (!k) continue;
      if (res.ok) {
        okKeys.push(k.key);
        const c = k.change;
        if (res.id && "tempId" in c) ids[c.tempId] = res.id;
      } else fails[k.key.slice(k.key.indexOf(":") + 1)] = koMessage(undefined, res.message);
    }
    setFailed(fails);
    setDraft((d) => afterApply(d, okKeys, ids));
    const bad = Object.keys(fails).length;
    setToast(bad ? `${bad}개는 반영하지 못했습니다: ${Object.values(fails)[0]}` : "반영했습니다");
    router.refresh();
    return bad === 0;
  }

  // Leaving edit mode through the header switch with unapplied changes: ask first.
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    if (!edit || !shouldAskLeave(count)) return;
    const click = (ev: MouseEvent) => {
      const a = (ev.target as Element).closest?.('.pd-modesw a[href="/"]');
      if (a) { ev.preventDefault(); ev.stopPropagation(); setAsking(true); }
    };
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [edit, count]);
  async function choose(c: LeaveChoice) {
    setAsking(false);
    const ok = c === "apply" ? await apply() : undefined;
    if (c === "discard") revert();
    if (leaveAfter(c, ok) === "leave") router.push("/");
  }

  const revert = () => { setDraft(emptyDraft()); setFailed({}); setToast(null); };
  const setD = (f: (d: Draft) => Draft) => setDraft(f);

  return (
    <>
      {restored && count > 0 && (
        <p className="pd-banner" role="status">반영 안 된 변경 {count}개를 복원했습니다 <button type="button" className="pd-link2" onClick={dismissRestored}>확인</button></p>
      )}
      {edit ? (
        <EditView reg={reg} base={base} draft={draft} setDraft={setD} catalog={catalog} icons={icons} failed={failed} />
      ) : (
        <WeekView data={view} edits={{ base, setDraft: setD, failed }} />
      )}
      {asking && (
        <div className="pd-modalbg" onClick={() => setAsking(false)}>
          <div className="pd-modal" role="dialog" aria-modal="true" aria-label="반영 안 된 변경" onClick={(e) => e.stopPropagation()}>
            <p>반영 안 된 변경 {count}개</p>
            <button type="button" className="pd-primary" autoFocus onClick={() => choose("apply")}>반영하고 나가기</button>
            <button type="button" onClick={() => choose("discard")}>버리고 나가기</button>
            <button type="button" onClick={() => choose("stay")}>계속 수정</button>
          </div>
        </div>
      )}
      {toast && <p className="pd-toast" role="status">{toast}</p>}
      {(count > 0 || busy) && (
        <div className="pd-applybar" role="region" aria-label="변경 사항">
          <span className="pd-applycount">변경 {count}개</span>
          <span className="pd-applyhint">{problem ?? "이 브라우저에 임시 저장됨"}</span>
          <button type="button" className="pd-pill" onClick={revert} disabled={busy}>되돌리기</button>
          <button type="button" className="pd-pill pd-primary" onClick={apply} disabled={busy || !!problem}>{busy ? "반영 중" : "반영"}</button>
        </div>
      )}
    </>
  );
}
