import { readFileSync } from "node:fs";
import { join } from "node:path";
import Link from "next/link";
import { connectDatabase } from "../../db/client";
import { ensureCurrentPlans, listPlans } from "../../db/plans";
import { getRetroEvidence } from "../../db/retro";
import { getWeekRetroImprovement, getWeeklyRetro } from "../../db/weekly-retro";
import { bossImageUrl, parseBossIconIndex } from "../../lib/boss-icons";
import { diffText } from "../../lib/ui/exec";
import { drillOf, retroHref, rowStatus, weekNeighbors, type DrillValue } from "../../lib/ui/retro";
import { Section, Shell } from "../components/Shell";
import "../preview/preview.css";
import "../week/week.css";
import "./retro.css";

export const dynamic = "force-dynamic";

// Shipped by `outputFileTracingIncludes` in next.config.mjs (key "/retro").
const read = (p: string) => readFileSync(join(/*turbopackIgnore: true*/ process.cwd(), p), "utf8");
let iconsCache: Map<string, string> | null = null;

const NUMBERS: { show: DrillValue; label: string; pick: (r: { plan_count: number; done_count: number; late_count: number; blocked_count: number }) => number }[] = [
  { show: "all", label: "계획", pick: (r) => r.plan_count },
  { show: "done", label: "완료", pick: (r) => r.done_count },
  { show: "late", label: "지연", pick: (r) => r.late_count },
  { show: "blocked", label: "막힘", pick: (r) => r.blocked_count },
];

export default async function RetroPage({ searchParams }: { searchParams: Promise<{ week?: string; show?: string }> }) {
  const q = await searchParams;
  try {
    const sql = connectDatabase();
    const now = new Date();
    const { weekly } = await ensureCurrentPlans(sql, now);
    const history = await listPlans(sql, { kind: "weekly" });
    const ids = history.map((plan) => plan.root_id);
    const selected = q.week && ids.includes(q.week) ? q.week : weekly.root_id;
    const retro = await getWeeklyRetro(sql, selected, now);
    if (!retro) throw new Error("no weekly plan");
    const show = drillOf(q.show);
    const [evidence, improvement] = await Promise.all([
      show ? getRetroEvidence(sql, selected, show === "time" ? "all" : retro.drill[show], now) : Promise.resolve([]),
      getWeekRetroImprovement(sql, selected),
    ]);
    try { iconsCache ??= parseBossIconIndex(read("public/maple/boss-icons/index.csv")); } catch {}
    const { prev, next } = weekNeighbors(ids, selected);
    const tile = (title: string, who: string | null | undefined) => {
      const url = iconsCache && bossImageUrl(iconsCache, title);
      return (
        <span className="pd-rrimg">
          <span className="pd-rricon" aria-hidden="true">{url ? <img src={url} alt="" width={36} height={36} /> : [...title.trim()].slice(0, 2).join("")}</span>
          <span className="pd-rrname"><b>{title}</b>{who && <span className="pd-dim"> {who}</span>}</span>
        </span>
      );
    };

    return (
      <Shell wide mode="retro">
        <section className="pd-card pd-retro" aria-label="주간 회고">
          <header className="pd-rhead">
            {prev ? <Link prefetch={false} className="pd-ib" href={retroHref(prev, show)} aria-label="이전 주" title="이전 주"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M12 5l-5 5 5 5" /></svg></Link> : <span />}
            <h1 className="pd-rtitle">{retro.plan.title}</h1>
            {next ? <Link prefetch={false} className="pd-ib" href={retroHref(next, show)} aria-label="다음 주" title="다음 주"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8 5l5 5-5 5" /></svg></Link> : <span />}
            <Link prefetch={false} className="pd-ib" href="/" aria-label="닫기" title="닫기"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg></Link>
          </header>

          <ul className="pd-rnums">
            {NUMBERS.map((n) => (
              <li key={n.show}>
                <Link prefetch={false} href={retroHref(selected, show === n.show ? undefined : n.show)} aria-current={show === n.show ? "true" : undefined} className="pd-rnum">
                  <b>{n.pick(retro)}</b><span>{n.label}</span>
                </Link>
              </li>
            ))}
            <li>
              <Link prefetch={false} href={retroHref(selected, show === "time" ? undefined : "time")} aria-current={show === "time" ? "true" : undefined} className="pd-rnum"
                aria-label={`예상 ${retro.expected_minutes}분, 실제 ${retro.actual_minutes}분, 차이 ${retro.diff_minutes}분`}>
                <b>{diffText(retro.expected_minutes, retro.actual_minutes)}</b><span>예상 → 실제 (분)</span>
              </Link>
            </li>
          </ul>

          {improvement && improvement.changes.length > 0 && (
            <p className="pd-dim pd-rimp">
              지난 회고로 바꾼 시간: {improvement.changes.map((c) => `${c.title} ${c.previousMinutes ?? "—"}→${c.minutes}분`).join(", ")}
            </p>
          )}

          <h2 className="pd-sr">{show ? "근거" : "보스 기록"}</h2>
          {show ? (
            evidence.length === 0 ? <p className="pd-dim">없음</p> : (
              <ul className="pd-rrows" aria-label={`${NUMBERS.find((n) => n.show === show)?.label ?? "예상 → 실제"} 근거`}>
                {evidence.map((t) => (
                  <li key={t.id} className="pd-rrow">
                    {tile(t.title, t.character_name)}
                    <span className="pd-rrstat">
                      {diffText(t.expected_minutes ?? 0, t.actual_minutes)}분
                      {t.reasons.length > 0 && <span className="pd-dim"> {t.reasons.join(" · ")}</span>}
                    </span>
                  </li>
                ))}
              </ul>
            )
          ) : retro.rows.length === 0 ? <p className="pd-dim">보스가 없습니다</p> : (
            <ul className="pd-rrows">
              {retro.rows.map((r) => {
                const s = rowStatus(r);
                const reasons = [...new Set([r.missReason, ...r.runReasons])].filter((reason) => reason && reason !== s.label);
                return (
                  <li key={r.todoId} className="pd-rrow" data-status={r.status}>
                    {tile(r.title, r.characterName)}
                    <span className="pd-rrstat">
                      {s.text && `${s.text}분`}{s.label && <span className="pd-rlabel"> {s.label}</span>}
                      {reasons.length > 0 && <span className="pd-dim"> {reasons.join(" · ")}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </Shell>
    );
  } catch {
    return (
      <Shell wide mode="retro">
        <Section no="01" title="오류">
          <p role="alert">불러오지 못했습니다. 새로고침하세요.</p>
          <p><Link prefetch={false} className="pd-ib" href="/" aria-label="닫기" title="닫기"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" /></svg></Link></p>
        </Section>
      </Shell>
    );
  }
}
