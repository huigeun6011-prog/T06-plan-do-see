# Apple HIG, distilled for this web app

Training sheet for every agent that touches screens (UI, Implementer, Reviewers). Read it before you change layout, color, text or controls.

- **Source:** Apple Human Interface Guidelines, pages Layout, Typography, Color, Dark Mode, Accessibility, Buttons, Toggles, Alerts, Feedback, Loading, Undo and Redo, Writing. Read on 2026-11-30 (Apple serves the page text as JSON at `https://developer.apple.com/tutorials/data/design/human-interface-guidelines/<page>.json`; the normal page is JavaScript-only and cannot be fetched as plain HTML).
- **Caveat:** the HIG is written for native Apple apps (iOS, macOS, ...). We build a **website**. A "point" (pt) maps to one CSS `px`. Anything about SF Symbols, Dynamic Type, Liquid Glass, haptics, VoiceOver APIs or the system accent color is background only. Apple's fonts and symbols may not be embedded in a website; use `system-ui` (which resolves to SF on Apple devices) or our own stack. When HIG and WCAG (the web standard) differ, follow the stricter one.
- **Taste of the human (wins over any rule here):** minimal visible text, calm off-white base with pastel color points, PC first with the phone fully usable (AGENTS.md section 8, `docs/design/week-redesign-brief.md`).

## 1. The ideas worth keeping (in order of value)

1. **Hierarchy first.** Most important thing top and leading (top-left for us). Align things that belong together; indent subordinate things; group with space, a container or a separator line. Do not add decoration to create hierarchy; use size, weight, color, position.
2. **Progressive disclosure.** Show the common thing, hide the rest behind a toggle, menu or expandable area. Our `Aa` names toggle and "show only remaining" are exactly this.
3. **One obvious primary action per view.** Use style (filled vs plain), not size, to mark the preferred button; same-size buttons read as equal choices. At most one or two prominent buttons per view. A destructive action is never the prominent one.
4. **Every control has a press state.** A button without visible `:active` feels broken.
5. **Don't interrupt for undoable or expected things.** Alerts only for rare, irreversible, destructive actions or critical info. Completing a todo is undoable, so no confirm dialog; deleting a registration is not, so confirm (and say what is lost). Prefer undo over "are you sure".
6. **Feedback matches importance.** Status: passive and next to the thing it describes (our remaining strip). Success of a frequent action: the changed tile itself is the feedback. Errors: near the field, plain words, say what to do. Do not show a modal for information only.
7. **Show something immediately.** Render the skeleton or last known state; show a spinner or label change (`저장 중…`) only when a wait is longer than about a second. Let people keep working while it loads.
8. **Never color alone.** Every state change must also differ in shape, icon, text or border style (done = check mark or count + color; locked = dashed). Color-blind users and bright sunlight both break color-only signals.
9. **Respect the user's system settings** (dark mode, larger text, reduce motion, increased contrast) instead of inventing app-only ones.
10. **Plain, short, verb-first words.** Labels are verbs ("Save", "Add boss"), not cute phrases. Same word for the same thing everywhere (keep a term list). Avoid "Error"; say what happened. Sentence case or one chosen style, used consistently.

## 2. Numbers (use these; they are the checkable part)

| Topic | Rule | Our reading |
|---|---|---|
| Touch target | default 44x44 pt, absolute minimum 28 pt on iOS | Keep **44 px** for anything tapped on a phone. WCAG 2.2 AA floor is 24 px (2.5.8). |
| Spacing around controls | about **12 pt** around bezeled controls, about **24 pt** around unbordered ones | Our boxes and tiles use 6-8 px gaps: tight. Use 8 px minimum between 44 px targets, 12 px where mistaps cost data. |
| Text size | iOS default 17 pt, minimum 11 pt; macOS default 13 pt, minimum 10 pt | Web body 16 px. Nothing a person must read below 12 px (0.75rem). 11 px only for decoration like a badge letter that is also announced elsewhere. |
| Font weight | avoid Ultralight, Thin, Light. Use Regular, Medium, Semibold, Bold | Same. Never `font-weight: 300` or lighter. |
| Text contrast (WCAG AA) | up to 17 pt: **4.5:1**; 18 pt or bold: **3:1** | Same, in light and dark. Dark Mode page asks for 4.5:1 minimum and **7:1 for small text** where possible. |
| Text scaling | support at least **200%** enlargement | Use `rem`, not fixed `px`, for text and for containers that hold text; layouts must wrap or stack at 200% zoom. Check the 360 px width at 200%. |
| Truncation | keep to a minimum when text grows; do not truncate in scroll areas unless the full text opens elsewhere | `text-overflow: ellipsis` only with a way to read the full name (title, tap, toggle). |
| Primary buttons per view | one or two | |
| Alert buttons | at most three | |

## 3. Layout

- **Order by importance, group related things, align.** Reading order is top to bottom, leading to trailing.
- **Layout follows available space, not device type.** Use width-based breakpoints and container sizing, never user-agent or "is it a phone" checks. Same functions on every size; only the amount shown may change (for example switch columns to a stack, expose a menu's items inline).
- **Safe areas:** on phones the notch, rounded corners and home bar can cover content. Web equivalent: `viewport-fit=cover` plus `padding: env(safe-area-inset-*)` on edge-fixed bars, and `100dvh` instead of `100vh`.
- **Do not put important controls at the bottom edge of a desktop window** (people drag windows partly off screen). A bottom action bar is fine on a phone, not on a wide screen.
- **Long text lines:** keep reading width bounded (about 60-75 characters). A full-width paragraph on a wide monitor is a bug.
- **Test the smallest and the largest layout first**, then the text size at 200%.
- **Backgrounds** that fill the window should extend under bars; do not letterbox.

## 4. Typography

- **Few typefaces** (we use one family). Express hierarchy with size, weight, color. Keep the hierarchy intact when text is enlarged: primary stuff stays on top.
- **A small fixed scale, used by role not by taste.** Apple's iOS roles: Large Title 34 / Title 28 / Title 22 / Title 20 / Headline 17 semibold / Body 17 / Callout 16 / Subhead 15 / Footnote 13 / Caption 12 / 11 (from memory of the iOS table, not on the page text we read; treat as a reference, not a rule). Web translation we should adopt: **title 20-24, section heading 18-20 semibold, body 16, secondary 14, caption 12**, with `line-height` about 1.4 for body, 1.2-1.3 for headings.
- **Leading:** three or more lines need normal-or-looser leading; tight leading only for one or two lines in a constrained row.
- **Numbers:** `font-variant-numeric: tabular-nums` for anything that changes or lines up (counts, meso, minutes). We already do this.
- **When text grows:** prioritize the content people care about; do not scale chrome (tab titles) as much as content. Stack horizontal rows vertically; reduce column count.

## 5. Color

- **Use color by meaning, consistently.** The same color must never mean two things (for us: green = done, nothing else; red = error/destructive only).
- **Semantic tokens, not raw values.** Name colors by purpose (`--bg`, `--card`, `--fg`, `--dim`, `--line`, `--done`, `--err`) and swap the values per theme. We already do this; keep adding tokens instead of hex values in components. Apple's own layering: primary background for the page, secondary for grouped content, tertiary for groups inside groups. Our `--bg` / `--card` / `--tile` is that.
- **Provide light, dark and an increased-contrast variant** of every custom color. Web: `prefers-color-scheme`, `prefers-contrast: more`.
- **Test outdoors-like conditions:** bright sun makes colors look darker and muted; dim rooms make them look bright. Avoid mid-gray text on mid-gray surfaces.
- **Accent sparingly:** color the one primary action's background, not the text of many controls. In a monochrome app (ours), one accent beats many.
- **Culture:** red is not "bad" everywhere; pair it with text.
- **Inclusive:** pairs like red/green and blue/orange fail for color-blind users; add text, shape or icon.

## 6. Dark mode

- **Follow the system by default.** Apple advises against an app-only appearance switch because people think the app is broken if it ignores the system setting. A manual override is allowed (the human likes ours), but the **default must be the system preference** and the override must be remembered.
- Dark is **not** a plain inversion: backgrounds dimmer, foregrounds brighter, large white areas toned down (soften whites on dark; pure white glows).
- Contrast must hold in both modes **and** with increased contrast on. Check dark text on dark surfaces especially.
- Icons and images: make sure each asset reads in both themes (a dark outline for light backgrounds, or the reverse). Boss and character images with white backgrounds need a tile behind them in dark mode.

## 7. Controls

**Buttons.** Style, content, role. Role = normal, primary, cancel, destructive. Give the primary role to the most likely action, never to a destructive one (people click prominent buttons without reading). Label with a verb; icon-only only when the icon is universal, and then add an accessible name (`aria-label`) and a tooltip (`title`) on desktop. Hit area at least 44x44. Always a press state and a visible keyboard focus ring. For a slow action, show progress inside the button and change the label ("Saving...") rather than a separate spinner.

**Toggles.** Use for two opposite states of one thing. State difference must be obvious without color (fill, check, position). Outside a list row, prefer a button that toggles its look (pressed/unpressed) over a switch; keep `aria-pressed`. Our pill toggles follow this.

**Lists and tables.** Rows are tappable as a whole; one primary tap action per row, secondary actions in a menu or an edit mode. Row height grows with text, never clips it.

**Gestures.** Prefer tap. Give every gesture an on-screen alternative (no swipe-only delete, no long-press-only edit). No multi-finger gestures. Drag to reorder needs up/down buttons as well (we have reorder buttons; keep them).

**Alerts and confirmation.** Title says what happened and why, in one or two lines; buttons are specific verbs ("Delete boss", "Keep"), not OK/Cancel when the action is destructive. No alert at page load. Ask twice only for hard-to-recover deletes (Apple's cognitive-accessibility advice).

**Undo.** If an action can be undone, offer undo near the result, say what it will undo, and show the result of undoing. Our tile tap toggles done/undone and the box editor locks earlier days; that is consistent.

**Loading.** Show structure or last data at once; keep the screen usable; use an indeterminate spinner only when length is unknown.

**Motion.** Respect `prefers-reduced-motion`: replace slides and zooms with fades or nothing. No auto-dismissing messages that vanish before they can be read (time-boxed UI hurts people who need more time); dismiss by an explicit action, or keep it until the next action.

## 8. Accessibility checklist (mapped to the web)

- Text enlarges to 200% with no loss of content or function. Use `rem`. Wrap, do not clip.
- Contrast 4.5:1 (3:1 for large/bold), both themes; also for focus rings and icons that carry meaning (3:1).
- Meaning is never color only.
- Every control reachable and usable by keyboard; visible `:focus-visible`; logical tab order; no keyboard trap; do not override browser or OS shortcuts.
- Accessible names for icon-only controls; state exposed (`aria-pressed`, `aria-current`, `aria-invalid`, `aria-live` for the saved/failed message).
- Targets 44 px with spacing; simple gestures with alternatives.
- Respect `prefers-color-scheme`, `prefers-contrast`, `prefers-reduced-motion`.
- Do not autoplay audio or video; no flashing.
- Screen-reader text for visual-only information (`.pd-sr` exists).

## 9. Writing (our texts are Korean; the principles carry over)

- Say less: put the most important words first; remove every word that is not needed; read it aloud.
- Verb-first, specific labels; avoid "click here", "OK", "Error".
- One term per concept across the whole app. Keep a term list (for example 주간, 수정, 확정) and reuse it.
- Tone matches the moment: neutral and short for errors; do not be cute.
- Write for everyone: plain words, no jargon, no gendered wording; texts must still fit when 30-40% longer (other languages, larger text).

## 10. Web techniques that deliver the HIG ideas (apply on request, one concern per change)

| Technique | Why |
|---|---|
| `<meta name="color-scheme" content="light dark">` and `:root { color-scheme: light dark }` plus `@media (prefers-color-scheme: dark)` for the default theme; stored override wins | Native form controls and scrollbars match; default follows the system |
| `@media (prefers-contrast: more)` token overrides | Increased-contrast users |
| `@media (prefers-reduced-motion: reduce)` | Motion sensitivity |
| `:active` style on every button and tile; `:focus-visible` ring | Press state and keyboard use |
| `@media (hover: hover)` around hover-only styles | Touch screens have no hover |
| `touch-action: manipulation` on tappable controls | Removes the double-tap-zoom delay on phones; relevant to our "double click leaves one record" test |
| `-webkit-tap-highlight-color: transparent` once a press state exists | Avoid the gray flash on iOS |
| Inputs at `font-size: 16px` or more; `inputmode="numeric"` for minutes | iOS Safari zooms the page when a smaller input gets focus; right keypad |
| `viewport-fit=cover`, `env(safe-area-inset-*)`, `100dvh` | Notch and moving browser bars |
| `rem` and `clamp()` for text, `min()`/`max()` for container widths, `gap` instead of margins | Scales with 200% zoom and sizes |
| Container queries (`@container`) on a character card | Layout follows the space the card actually has (HIG: size, not device) |
| `font-variant-numeric: tabular-nums` | Counts and meso line up |
| `aria-live="polite"` region for save results | Feedback for screen-reader users |
| A shared token file (`--space-*`, `--radius-*`, `--text-*`, `--hit: 44px`) used by all `pd-` CSS | One place to tune numbers, as the human wants |

## 11. Where our UI stands (read from the code on 2026-11-30; not a visual review)

The live page was reachable but its screenshot timed out, and production holds no data, so this is a code reading of `app/preview/preview.css`, `app/week/week.css` and `docs/ARCHITECTURE.md`.

**Already in line with the HIG:** semantic color tokens with a dark theme; 44 px targets (`.pd-tile`, `.pd-box`, `.pd-pill`, `.pd-chipbtn`); `:focus-visible` ring; `tabular-nums`; progressive disclosure (names toggle, remaining-only); locked boxes use a dashed border, not color alone; undoable completion without a dialog; minimal text; no motion.

**Gaps and risks:**
1. No `:active` press state on buttons, tiles or boxes.
2. Done state on a tile is a green border and the mark is a count badge; a single completed tile may differ from an open one by color only. Add a check glyph or filled background.
3. Gaps of 6-8 px between 44 px targets (`.pd-boxlist`, `.pd-wrow`, `.pd-tiles`) are tight for the box editor, where a mistap changes counts.
4. Several text sizes are below 12 px: `.pd-name` `.7rem`, `.pd-badge` `.7rem`, `.pd-mark` `.7rem`, `.pd-party` `.75rem` (the last is on the edge). Name labels are also cut at `max-width: 72px` with an ellipsis and no way to read the rest.
5. Dark mode is an app toggle; verify that the default follows `prefers-color-scheme` and that the choice is remembered. Light theme was never checked by eye (STATUS.md).
6. Fixed `px` text sizes (icon `calc(var(--pd-icon) * .45)`, name max-width 72px) do not grow with 200% text; the one-line boss row on desktop (`flex-wrap: nowrap` from 900 px) must wrap again at larger text.
7. No `prefers-reduced-motion`, `prefers-contrast`, safe-area or `touch-action` handling.
8. Colors are written as raw hex in several places (`#177a50`, `#ffffff`, badge tones) next to the tokens; the badge tones are meaning-bearing and should be tokens with a documented meaning.
9. Font stack lists Pretendard first; confirm it is actually loaded, otherwise the fallback decides the look.
10. Not verified: loading and error feedback during a server action (is there a pending state on tap?), the 360 px layout, and 200% text.
