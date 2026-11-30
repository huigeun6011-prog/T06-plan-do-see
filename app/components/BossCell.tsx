import { bossImageFile, difficultyKey, formatEok } from "../../lib/ui/boss-cell";

export type CellReward = { price: number; bronze: number; silver: number; gold: number };

const CUBES = [["gold", "cube_gold_2711033.png"], ["silver", "cube_silver_2711032.png"], ["bronze", "cube_bronze_add_2730034.png"]] as const;

// Boss or mission cell: no box. Framed image (letter placeholder without one), reward text under it, check badge when done.
export function BossCell({ title, label, kind, monthly, done, count, reward, party, icons, busy, expanded, pressed, onClick }: {
  title: string; label: string; kind: "boss" | "mission" | "other"; monthly: boolean; done: boolean; count?: string;
  reward: CellReward | null; party: number; icons: Record<string, string>; busy?: boolean;
  expanded?: boolean; pressed?: boolean; onClick: () => void;
}) {
  const file = kind === "boss" ? bossImageFile(icons, title) : null;
  const letter = [...title.trim()][0] ?? "";
  const crystal = monthly ? "crystal_4001929_monthly.png" : "crystal_4001928_weekly.png";
  return (
    <button
      type="button" className="pd-cell" data-done={done} data-monthly={monthly ? "1" : undefined}
      aria-pressed={pressed} aria-expanded={expanded} aria-label={label} title={label} disabled={busy} onClick={onClick}
    >
      <span className="pd-ico" data-d={kind === "boss" ? difficultyKey(title) ?? undefined : undefined}>
        {file ? <img src={`/maple/boss-icons/${file}`} alt="" width={50} height={50} /> : <span aria-hidden="true">{letter}</span>}
      </span>
      {done && <span className="pd-chk" aria-hidden="true">✓</span>}
      <span className="pd-info" aria-hidden="true">
        {count && <span>{count}</span>}
        {reward && reward.price > 0 && (
          <span className="pd-pr"><img src={`/maple/item-icons/${crystal}`} alt="" />{formatEok(Math.floor(reward.price / Math.max(1, party)))}</span>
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
