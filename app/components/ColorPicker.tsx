"use client";
import { useEffect, useRef, useState } from "react";
import { CHARACTER_COLORS } from "../../lib/character-colors";
import { CHARACTER_COLOR_NAMES } from "../../lib/ui/character-color-names";
import { koMessage } from "../../lib/ui/messages";
import { setCharacterColorAction } from "../week/actions";

// Swatch next to the name; the popover shows the ten tones. Optimistic: the parent gets the new color first, restored on failure.
export function ColorPicker({ characterId, color, onColor }: { characterId: string; color: string; onColor: (c: string) => void }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  async function choose(next: string) {
    setOpen(false);
    if (next === color) return;
    const old = color;
    setError(null);
    onColor(next);
    const r = await setCharacterColorAction(characterId, next);
    if (!r.ok) {
      onColor(old);
      setError(koMessage(undefined, r.message));
    }
  }

  return (
    <span className="pd-colorbox" ref={box}>
      <button type="button" className="pd-csw" aria-label="대표 색 고르기" title="대표 색 고르기" aria-expanded={open} onClick={() => setOpen(!open)} />
      {open && (
        <span className="pd-cpick" role="group" aria-label="대표 색">
          {CHARACTER_COLORS.map((c, i) => (
            <button type="button" key={c} style={{ background: c }} aria-pressed={c === color} aria-label={CHARACTER_COLOR_NAMES[i]} title={CHARACTER_COLOR_NAMES[i]} onClick={() => choose(c)} />
          ))}
        </span>
      )}
      {error && <span className="pd-err" role="status">{error}</span>}
    </span>
  );
}
