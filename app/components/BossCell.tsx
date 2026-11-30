import { difficultyKey } from "../../lib/ui/boss-cell";
import { formatDeadline } from "../../lib/ui/deadline";
import { formatMesoOk } from "../../lib/ui/meso";

export type CellReward = { meso: number; bronze: number; silver: number; gold: number };

const CUBES = [["gold", "cube_gold_2711033.png"], ["silver", "cube_silver_2711032.png"], ["bronze", "cube_bronze_add_2730034.png"]] as const;

// Boss or mission cell: no box. Framed image (letter placeholder without one), reward text under it, check badge when done.
export function BossCell({ title, label, kind, monthly, done, count, minutes, deadline, times, reward, imageUrl, cut, busy, expanded, pressed, onClick }: {
  title: string; label: string; kind: "boss" | "mission" | "other"; monthly: boolean; done: boolean; count?: string; minutes?: number | null; deadline?: string | null; times?: number;
  reward: CellReward | null; imageUrl: string | null; cut?: boolean; busy?: boolean;
  expanded?: boolean; pressed?: boolean; onClick: () => void;
}) {
  const letter = [...title.trim()][0] ?? "";
  const crystal = monthly ? "crystal_4001929_monthly.png" : "crystal_4001928_weekly.png";
  return (
    <button
      type="button" className="pd-cell" data-done={done} data-monthly={monthly ? "1" : undefined} data-cut={cut ? "1" : undefined}
      aria-pressed={pressed} aria-expanded={expanded} aria-label={label} title={label} disabled={busy} onClick={onClick}
    >
      <span className="pd-tm" aria-hidden="true">
        {minutes ? <><svg viewBox="0 0 12 12"><circle cx="6" cy="7" r="4" /><path d="M6 7V4.8M4.5 1.2h3" /></svg>{minutes}분</> : null}
      </span>
      <span className="pd-ico" data-d={kind === "boss" ? difficultyKey(title) ?? undefined : undefined}>
        {imageUrl ? <img src={imageUrl} alt="" width={50} height={50} /> : <span aria-hidden="true">{letter}</span>}
      </span>
      {done && <span className="pd-chk" aria-hidden="true">✓</span>}
      <span className="pd-info" aria-hidden="true">
        {count && <span>{count}</span>}
        {times ? <span>×{times}</span> : null}
        {formatDeadline(deadline) && <span>{formatDeadline(deadline)}</span>}
        {reward && reward.meso > 0 && (
          <span className="pd-pr"><img src={`/maple/item-icons/${crystal}`} alt="" />{formatMesoOk(reward.meso)}</span>
        )}
        {reward && (
          <span className="pd-cu">
            {CUBES.map(([k, f]) => reward[k] > 0 && <span key={k}><img src={`/maple/item-icons/${f}`} alt="" />{reward[k]}</span>)}
          </span>
        )}
      </span>
    </button>
  );
}
