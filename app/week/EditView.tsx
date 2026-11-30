"use client";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { catalogTitle, findCatalogRow, groupCatalog, rewardFor, type CatalogRow } from "../../lib/catalog";
import type { EntryFields } from "../../lib/changes";
import { CHARACTER_COLORS } from "../../lib/character-colors";
import { bossImageUrl } from "../../lib/boss-icons";
import { difficultyKey } from "../../lib/ui/boss-cell";
import { CHARACTER_COLOR_NAMES } from "../../lib/ui/character-color-names";
import { deleteEntry, editEntry, moveInList, type Baseline, type Draft } from "../../lib/ui/draft";
import { ACCOUNT_ID, bossLimitReached, entriesOf, entryOrder, liveFields, ownerProblem, ownersOf, type EEntry, type EOwner } from "../../lib/ui/edit-model";
import { formatMesoOk } from "../../lib/ui/meso";
import type { RegistrationData } from "../register/types";
import { BossCell } from "../components/BossCell";
import { IconTile } from "../components/IconTile";


type SetDraft = (f: (d: Draft) => Draft) => void;
const tempId = () => `tmp-${Math.random().toString(36).slice(2, 9)}`;

const PATHS = {
  up: "M5 12l5-5 5 5", down: "M5 8l5 5 5-5", left: "M12 5l-5 5 5 5", right: "M8 5l5 5-5 5", plus: "M10 4v12M4 10h12",
  trash: "M4 6h12M8 6V4h4v2M6 6l1 10h6l1-10", swap: "M4 7h11l-3-3M16 13H5l3 3", undo: "M7 5L4 8l3 3M4 8h8a4 4 0 010 8H9", close: "M5 5l10 10M15 5L5 15",
} as const;
function Ib({ icon, label, onClick, disabled, danger }: { icon: keyof typeof PATHS; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" className="pd-ib" data-danger={danger ? "1" : undefined} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS[icon]} /></svg>
    </button>
  );
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void }) {
  return (
    <span className="pd-stepper" role="group" aria-label={label}>
      <button type="button" aria-label={`${label} 줄이기`} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
      <input aria-label={label} inputMode="numeric" value={value} onChange={(e) => { const n = Number(e.target.value.replace(/\D/g, "")); onChange(Math.min(max, Math.max(min, n || min))); }} />
      <button type="button" aria-label={`${label} 늘리기`} disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
    </span>
  );
}

function Editor({ e, max, price, move, onChange, onToggleDelete, onSwap, onClose }: {
  e: EEntry; max: number | null; price: number | null; move: [() => void, () => void, boolean, boolean];
  onChange: (p: Partial<EntryFields>) => void; onToggleDelete: () => void; onSwap: () => void; onClose: () => void;
}) {
  const f = e.fields;
  const isBoss = f.kind === "boss";
  const timer = f.minutes !== null;
  return (
    <div className="pd-editor" role="group" aria-label={`${f.title} 수정`}>
      {!isBoss && (
        <label className="pd-fld">이름<input value={f.title} maxLength={100} onChange={(ev) => onChange({ title: ev.target.value })} aria-invalid={!f.title.trim()} /></label>
      )}
      {isBoss && (
        <label className="pd-fld">파티<Stepper label="파티" value={f.partySize} min={1} max={max ?? 99} onChange={(n) => onChange({ partySize: n, ...(price !== null ? { rewardMeso: rewardFor(price, n) } : {}) })} /></label>
      )}
      <div className="pd-fld">시간
        <span className="pd-seg3" role="group" aria-label="시간">
          <button type="button" aria-pressed={timer} onClick={() => onChange({ minutes: f.minutes ?? 10 })}>시간 있음</button>
          <button type="button" aria-pressed={!timer} onClick={() => onChange({ minutes: null })}>시간 없음</button>
        </span>
        {timer && <Stepper label="분" value={f.minutes ?? 1} min={1} max={10000} onChange={(n) => onChange({ minutes: n })} />}
      </div>
      {!isBoss && (
        <>
          <div className="pd-fld">주기
            <span className="pd-seg3" role="group" aria-label="주기">
              {(["weekly", "monthly"] as const).map((c) => <button type="button" key={c} aria-pressed={f.cycle === c} onClick={() => onChange({ cycle: c })}>{c === "weekly" ? "주간" : "월간"}</button>)}
            </span>
          </div>
          <div className="pd-fld">횟수
            <Stepper label="횟수" value={f.targetCount} min={1} max={1000} onChange={(n) => onChange({ targetCount: n })} />
            {f.targetCount >= 2 && <span className="pd-boxprev" aria-hidden="true">{Array.from({ length: Math.min(f.targetCount, 12) }, (_, i) => <i key={i} />)}</span>}
          </div>
        </>
      )}
      {isBoss && <label className="pd-fld">도핑<input value={f.doping} maxLength={100} onChange={(ev) => onChange({ doping: ev.target.value })} /></label>}
      <label className="pd-fld pd-wide">메모<input value={f.memo} maxLength={500} onChange={(ev) => onChange({ memo: ev.target.value })} /></label>
      <div className="pd-editacts">
        <Ib icon="left" label="왼쪽으로" onClick={move[0]} disabled={move[2]} />
        <Ib icon="right" label="오른쪽으로" onClick={move[1]} disabled={move[3]} />
        {isBoss && <Ib icon="swap" label="다른 보스나 난이도로 바꾸기" onClick={onSwap} />}
        <Ib icon={e.deleted ? "undo" : "trash"} label={e.deleted ? "삭제 취소" : "삭제"} danger={!e.deleted} onClick={onToggleDelete} />
        <Ib icon="close" label="닫기" onClick={onClose} />
      </div>
    </div>
  );
}

// Boss picker: the boss images, then each difficulty as the framed image with its crystal price.
function Picker({ catalog, icons, onPick, onClose }: { catalog: CatalogRow[]; icons: Map<string, string>; onPick: (r: CatalogRow) => void; onClose: () => void }) {
  const groups = useMemo(() => groupCatalog(catalog), [catalog]);
  const [boss, setBoss] = useState<string | null>(null);
  const picked = groups.find((g) => g.boss === boss);
  return (
    <div className="pd-picker" role="group" aria-label="보스 고르기">
      <div className="pd-pickgrid">
        {groups.map((g) => {
          const url = bossImageUrl(icons, g.boss);
          return (
            <button type="button" key={g.boss} className="pd-pickboss" aria-pressed={boss === g.boss} aria-label={g.boss} title={g.boss} onClick={() => setBoss(g.boss)}>
              {url ? <img src={url} alt="" width={50} height={50} /> : <span aria-hidden="true">{g.boss[0]}</span>}
            </button>
          );
        })}
        <Ib icon="close" label="닫기" onClick={onClose} />
      </div>
      {picked && (
        <div className="pd-pickdiff">
          {picked.rows.map((r) => {
            const title = catalogTitle(r);
            const url = bossImageUrl(icons, r.boss);
            return (
              <button type="button" key={title} className="pd-cell" aria-label={title} title={title} onClick={() => onPick(r)}>
                <span className="pd-ico" data-d={difficultyKey(title) ?? undefined}>{url ? <img src={url} alt="" width={50} height={50} /> : <span aria-hidden="true">{r.boss[0]}</span>}</span>
                <span className="pd-info" aria-hidden="true"><span className="pd-pr"><img src={`/maple/item-icons/crystal_4001928_weekly.png`} alt="" />{formatMesoOk(r.price)}</span></span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

function NamePop({ o, onName, onColor, onClose }: { o: EOwner; onName: (n: string) => void; onColor: (c: string) => void; onClose: () => void }) {
  const box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) onClose(); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [onClose]);
  return (
    <span className="pd-npop" ref={box} role="group" aria-label="이름과 대표 색">
      <input aria-label="이름" value={o.name} maxLength={30} autoFocus onChange={(e) => onName(e.target.value)} aria-invalid={!o.name.trim()} />
      <span className="pd-swatches">
        {CHARACTER_COLORS.map((c, i) => (
          <button type="button" key={c} style={{ background: c }} aria-pressed={c === o.color} aria-label={CHARACTER_COLOR_NAMES[i]} title={CHARACTER_COLOR_NAMES[i]} onClick={() => onColor(c)} />
        ))}
      </span>
    </span>
  );
}

function removeChar(d: Draft, id: string): Draft {
  const { [id]: _o, ...order } = d.entries.order;
  void _o;
  return {
    ...d,
    chars: { ...d.chars, added: d.chars.added.filter((c) => c.tempId !== id), order: d.chars.order ? d.chars.order.filter((x) => x !== id) : null },
    entries: { ...d.entries, added: d.entries.added.filter((e) => e.ownerId !== id), order },
  };
}

export function EditView({ reg, draft, setDraft, catalog, icons, failed }: { reg: RegistrationData; base: Baseline; draft: Draft; setDraft: SetDraft; catalog: CatalogRow[]; icons: Record<string, string>; failed: Record<string, string> }) {
  const iconMap = useMemo(() => new Map(Object.entries(icons)), [icons]);
  const owners = ownersOf(reg, draft);
  const movable = owners.filter((o) => !o.account);
  const [open, setOpen] = useState<string | null>(null);
  const [picker, setPicker] = useState<{ owner: string; swap: string | null } | null>(null);
  const [pop, setPop] = useState<string | null>(null);

  const setName = (id: string, name: string) => setDraft((d) => {
    const n = d.chars.added.find((c) => c.tempId === id);
    return n ? { ...d, chars: { ...d.chars, added: d.chars.added.map((c) => (c === n ? { ...c, name } : c)) } } : { ...d, chars: { ...d.chars, rename: { ...d.chars.rename, [id]: name } } };
  });
  const setColor = (id: string, color: string) => setDraft((d) => {
    const n = d.chars.added.find((c) => c.tempId === id);
    return n ? { ...d, chars: { ...d.chars, added: d.chars.added.map((c) => (c === n ? { ...c, color } : c)) } } : { ...d, chars: { ...d.chars, color: { ...d.chars.color, [id]: color } } };
  });
  const moveChar = (id: string, to: number) => setDraft((d) => {
    const ids = ownersOf(reg, d).filter((o) => !o.account).map((o) => o.id);
    return { ...d, chars: { ...d.chars, order: moveInList(ids, ids.indexOf(id), to) } };
  });
  const hideChar = (o: EOwner, on: boolean) => setDraft((d) => (o.isNew ? removeChar(d, o.id) : { ...d, chars: { ...d.chars, hidden: on ? [...d.chars.hidden, o.id] : d.chars.hidden.filter((x) => x !== o.id) } }));
  const addChar = () => setDraft((d) => ({ ...d, chars: { ...d.chars, added: [...d.chars.added, { tempId: tempId(), name: `새 캐릭터 ${d.chars.added.length + 1}`, color: null }] } }));

  const addEntry = (ownerId: string, fields: EntryFields) => {
    const id = tempId();
    setDraft((d) => ({ ...d, entries: { ...d.entries, added: [...d.entries.added, { tempId: id, ownerId, fields }], order: { ...d.entries.order, [ownerId]: [...entryOrder(reg, d, ownerId), id] } } }));
    setOpen(id);
  };
  const bossFields = (r: CatalogRow): EntryFields => ({ kind: "boss", title: catalogTitle(r), minutes: 10, partySize: 1, rewardMeso: rewardFor(r.price, 1), doping: "base", memo: "", targetCount: 1, cycle: r.cycle });
  const missionFields = (n: number): EntryFields => ({ kind: "mission", title: `미션 ${n}`, minutes: 5, partySize: 1, rewardMeso: 0, doping: "", memo: "", targetCount: 1, cycle: "weekly" });

  function pick(r: CatalogRow) {
    if (!picker) return;
    if (picker.swap) {
      const swapId = picker.swap;
      setDraft((d) => {
        const cur = entriesOf(reg, d, picker.owner).find((e) => e.id === swapId);
        const party = Math.min(cur?.fields.partySize ?? 1, r.maxParty);
        return editEntry(d, swapId, { title: catalogTitle(r), cycle: r.cycle, partySize: party, rewardMeso: rewardFor(r.price, party) });
      });
    } else addEntry(picker.owner, bossFields(r));
    setPicker(null);
  }

  function moveEntry(ownerId: string, id: string, dir: -1 | 1) {
    setDraft((d) => {
      const ids = entryOrder(reg, d, ownerId);
      const i = ids.indexOf(id);
      return { ...d, entries: { ...d.entries, order: { ...d.entries.order, [ownerId]: moveInList(ids, i, i + dir) } } };
    });
  }

  function cell(e: EEntry, ownerName: string) {
    const f = e.fields;
    const row = f.kind === "boss" ? findCatalogRow(catalog, f.title) : undefined;
    const monthly = f.cycle === "monthly";
    const counter = f.targetCount >= 2;
    const mark = e.deleted ? "del" : e.isNew ? "new" : e.edited ? "edit" : undefined;
    const err = failed[e.id];
    return (
      <div className="pd-wtile" key={e.id} data-deleted={e.deleted ? "1" : undefined}>
        <BossCell
          title={f.title} label={[ownerName, f.title, f.minutes ? `${f.minutes}분` : "", f.partySize > 1 ? `${f.partySize}인` : "", e.deleted ? "삭제 예정" : "", err ?? ""].filter(Boolean).join(", ")}
          kind={f.kind} monthly={monthly} done={false} minutes={f.minutes} times={counter ? f.targetCount : undefined}
          reward={f.kind === "boss" ? { meso: f.rewardMeso, gold: row?.gold ?? 0, silver: row?.silver ?? 0, bronze: row?.bronze ?? 0 } : null}
          imageUrl={f.kind === "boss" ? bossImageUrl(iconMap, f.title) : null} pizza={counter ? { target: f.targetCount, floor: 0, units: 0 } : undefined}
          mark={err ? "del" : mark} expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)}
        />
        {e.deleted && <span className="pd-del">삭제 예정</span>}
      </div>
    );
  }

  function card(o: EOwner, index: number) {
    const entries = entriesOf(reg, draft, o.id);
    const bosses = entries.filter((e) => e.fields.kind === "boss");
    const missions = entries.filter((e) => e.fields.kind === "mission");
    const limit = bossLimitReached(liveFields(entries));
    const problem = ownerProblem(entries, catalog);
    const openEntry = entries.find((e) => e.id === open);
    const pos = movable.findIndex((m) => m.id === o.id);
    const canAdd = !o.account && !o.hidden;
    return (
      <article className="pd-char" data-hidden={o.hidden ? "1" : undefined} data-new={o.isNew ? "1" : undefined} key={o.id} aria-label={o.name} style={o.color ? ({ "--cc": o.color } as CSSProperties) : undefined}>
        <div className="pd-portrait">
          <IconTile label={o.name || "?"} size={72} />
          {o.account ? <span className="pd-job">{o.name}</span> : (
            <span className="pd-nameline">
              <button type="button" className="pd-job pd-jobbtn" title="이름과 색 바꾸기" aria-expanded={pop === o.id} onClick={() => setPop(pop === o.id ? null : o.id)}>{o.name || "이름 없음"}</button>
              {pop === o.id && <NamePop o={o} onName={(n) => setName(o.id, n)} onColor={(c) => setColor(o.id, c)} onClose={() => setPop(null)} />}
            </span>
          )}
          {o.hidden ? (
            <span className="pd-del">삭제 예정 <button type="button" className="pd-link2" onClick={() => hideChar(o, false)}>취소</button></span>
          ) : !o.account && (
            <div className="pd-cact">
              <Ib icon="up" label="위로" disabled={pos <= 0} onClick={() => moveChar(o.id, pos - 1)} />
              <Ib icon="down" label="아래로" disabled={pos >= movable.length - 1} onClick={() => moveChar(o.id, pos + 1)} />
              <Ib icon="trash" label="캐릭터 삭제" danger onClick={() => hideChar(o, true)} />
            </div>
          )}
        </div>
        <div className="pd-right">
          {!o.hidden && (
            <>
              <div className="pd-wrowbox"><div className="pd-wrow">
                {bosses.map((e) => cell(e, o.name))}
                {canAdd && <button type="button" className="pd-addcell" aria-label="보스 추가" title={limit ? "주간 보스는 12개까지" : "보스 추가"} disabled={limit} onClick={() => setPicker({ owner: o.id, swap: null })}><svg viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS.plus} /></svg></button>}
              </div></div>
              <div className="pd-wrowbox"><div className="pd-wrow">
                {missions.map((e) => cell(e, o.name))}
                {canAdd && <button type="button" className="pd-addcell" aria-label="미션 추가" title="미션 추가" onClick={() => addEntry(o.id, missionFields(missions.length + 1))}><svg viewBox="0 0 20 20" aria-hidden="true"><path d={PATHS.plus} /></svg></button>}
              </div></div>
              {picker?.owner === o.id && <Picker catalog={catalog} icons={iconMap} onPick={pick} onClose={() => setPicker(null)} />}
              {openEntry && (
                <Editor
                  e={openEntry} max={openEntry.fields.kind === "boss" ? findCatalogRow(catalog, openEntry.fields.title)?.maxParty ?? null : null}
                  price={openEntry.fields.kind === "boss" ? findCatalogRow(catalog, openEntry.fields.title)?.price ?? null : null}
                  move={[() => moveEntry(o.id, openEntry.id, -1), () => moveEntry(o.id, openEntry.id, 1), o.account || entries[0]?.id === openEntry.id, o.account || entries.at(-1)?.id === openEntry.id]}
                  onChange={(p) => setDraft((d) => editEntry(d, openEntry.id, p))}
                  onToggleDelete={() => { setDraft((d) => deleteEntry(d, openEntry.id, !openEntry.deleted)); if (openEntry.isNew) setOpen(null); }}
                  onSwap={() => setPicker({ owner: o.id, swap: openEntry.id })} onClose={() => setOpen(null)}
                />
              )}
              {problem && <p className="pd-err" role="status">{problem}</p>}
            </>
          )}
        </div>
      </article>
    );
  }

  return (
    <>
      {owners.map((o, i) => card(o, i))}
      <div className="pd-addchar"><button type="button" className="pd-pill" onClick={addChar}>캐릭터 추가</button></div>
    </>
  );
}

