"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { DRAFT_KEY, emptyDraft, parseDraft, type Draft } from "../../lib/ui/draft";

// The draft lives in state and in localStorage; `restored` is the draft found at load (for the notice).
export function useDraft() {
  const [draft, setDraftState] = useState<Draft>(emptyDraft);
  const [restored, setRestored] = useState<Draft | null>(null);
  const ready = useRef(false);

  useEffect(() => {
    let found: Draft | null = null;
    try {
      const text = localStorage.getItem(DRAFT_KEY);
      found = parseDraft(text);
      if (text && !found) localStorage.removeItem(DRAFT_KEY); // malformed or from an unknown version: start clean
    } catch {}
    if (found) { setDraftState(found); setRestored(found); }
    ready.current = true;
  }, []);

  const save = (d: Draft) => {
    try {
      if (JSON.stringify(d) === JSON.stringify(emptyDraft())) localStorage.removeItem(DRAFT_KEY);
      else localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {}
  };
  const setDraft = useCallback((next: Draft | ((d: Draft) => Draft)) => {
    setDraftState((d) => {
      const n = typeof next === "function" ? next(d) : next;
      if (ready.current) save(n);
      return n;
    });
  }, []);
  return { draft, setDraft, restored, dismissRestored: () => setRestored(null) };
}
