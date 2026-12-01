# 0008 — Drag and drop with @dnd-kit

- **Status:** accepted (the human tried it on 2026-12-01: "드래그 아주 좋아"; installed `@dnd-kit/core` 6.3.1 and `@dnd-kit/sortable` 10.0.0)
- **Date:** 2026-12-01

## Context

In the edit mode the human wants to reorder boss cells and mission cells by dragging them, with the other cells moving aside to show where the held cell will land (human, 2026-12-01). The `<` `>` buttons already reorder through the draft (`entries.order`) and stay as the keyboard fallback. Native HTML5 drag and drop does not work on touch screens and gives no live preview of the target slot, so a library is the sensible choice (the human allowed libraries "if needed").

## Decision

Use `@dnd-kit/core` and `@dnd-kit/sortable` (stable line, no `@dnd-kit/react` 0.x). Rules: reorder only inside one character, bosses among bosses and missions among missions; a click still opens the editor (activation distance about 6 px); touch drags start after a short press (about 200 ms); the order is written into the draft by the same path as the `<` `>` buttons, so `normalizeDraft` and the single `반영` stay the only write path. Exact installed versions are written in `package.json` and in the STATUS decision log.

## Alternatives considered

- Native HTML5 drag and drop: no touch support, no live preview without extra code.
- Writing pointer-event dragging by hand: more code and more bugs (scroll vs drag on touch, keyboard, focus) than a small dependency.
- `@dnd-kit/react` (0.x): newer, but pre-1.0, so the API may still change.
- Only the `<` `>` buttons: works, but the human asked for dragging.

## Consequences

- One new runtime dependency (two packages, a few tens of KB in the edit mode bundle). Revisit if it becomes unmaintained or breaks with a React or Next major upgrade.
- Dragging across characters is not supported (a different meaning: the registration's owner would change).
- Phone behaviour (long press, scrolling) is only checked in the later phone pass.
