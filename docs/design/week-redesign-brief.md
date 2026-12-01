# Week screen redesign: brief

Source for the delegation prompts (HANDOFF template). Decisions are in `docs/STATUS.md` ("Design redesign"). Visual reference: `docs/design/mockups/week-ab.html` (open it in a browser; fake data). Rules: `docs/design/apple-hig-for-web.md`.

Status: **draft, waiting for the human** (see STATUS "Parked": difficulty colors for easy, chaos and extreme, the 10 extra bosses, final look).

## Two independent chunks (separate worktrees, no shared files)

### Chunk R1: totals and limit (Implementer, logic only)

Pure functions with tests; no schema change.

- Image lookup: read `public/maple/boss-icons/index.csv` (header `id,name,file`, starts with a BOM; strip it). The image of an entry = the row whose `name` equals the entry's boss name after removing the difficulty word (이지, 노멀, 하드, 카오스, 익스트림). No match: return nothing, the UI shows a letter placeholder. All 25 catalog bosses match.
- Income per entry = crystal price / party size (existing reward rule). Cubes per entry = `bronze`, `silver`, `gold` from `data/boss-catalog.csv`, looked up by boss name and difficulty; a 0 is a real 0.
- Weekly totals (weekly bosses only): `now` (done entries) and `all` (every registered weekly entry), for meso and for cubes (per type and sum). Per character and for the account. Monthly bosses (only the Black Mage) go into a separate monthly total, never into the weekly one. Missions and Dragon Island (드래곤 아일랜드, a monthly mission) have no crystal: 0 meso, 0 cubes.
- Sale limit: constant `MAX_SOLD_CRYSTALS = 90` in `lib/limits.ts` next to the 12-boss limit. It counts every registered boss entry that has a crystal, the monthly Black Mage included. Registration keeps accepting input. When more than 90 are registered, sort by own share (price / party) descending, count the first 90, and report which entries are cut. The cut entries are excluded from all totals (both the weekly and the monthly ones).
- Output: a plain serializable shape the screen can use: totals plus `cutEntryIds` and `overLimit: boolean`.
- Tests: totals with party split, zero cubes, a monthly boss, exactly 90, 91 (lowest share cut), ties, a character with no crystals, the BOM in `index.csv`.
- Do not format meso here; formatting for display (units of 억, 만) lives in `lib/ui/meso.ts`.

### Chunk R2: restyle (UI profile, screens only)

Apply the sample to `app/preview/preview.css`, `app/week/week.css`, `app/register/register.css` and the components in `app/components/`. Keep behavior, server actions and tests intact; keep `pd-` class names unique per file.

- **Tokens** (light / dark), pastel on a softly tinted base (the human found the gray and purple look dull and technical; plain cool gray and beige are both out): page `#f4f3f9` / `#2c2b33`; card `#ffffff` / `#36353e`; inner `#f9f8fc` / `#403f49`; line and track `#e7e5f0` / `#54525e`; text `#17181a` / `#f2f3f5`; dim `#6c717a` / `#aeb3bb`; weekly done lavender `#a995ee` / `#bba9f5` with DARK check text `#1b1633`; monthly done butter `#f1c765` / `#f6d47e` with dark check text `#2a2208`; cube colors bronze `#ecb98f`, silver `#8f98a8` (a nearly neutral cool gray, darker than the gray base; the earlier blues looked too blue), gold `#f4d065` (dark `#e6b48a`, `#c3c8d2`, `#f4d778`). Pastel fills always carry dark text.
- **Boss and mission cell (v9):** no box, no background, no border around the cell. The square boss image 50 px (2x of the 25 px source, `image-rendering: pixelated`) with a 3 px difficulty frame (radius 4 px) is the cell; under it plain small text: the crystal icon (monthly crystal for the monthly boss) in front of the crystal amount (price / party, `0.48억` style) and the cubes it drops as `icon count` in the order gold, silver, bronze (a cube type that is 0 is not shown; the cell height may differ between bosses, cells align at the top). Frame colors from the in-game scheduler pills: easy `#8d939b`, normal `#4a90d9`, hard `#e5526a`, chaos `#17181a` with a thin yellow `#f2c230` outer line, extreme `#5a1d1d` with a thin red `#d6453a` outer line. No letter badge. A mission (no image, no price) is only a neutral 3 px frame with its first letter, nothing below. Name and difficulty only in `title` and `aria-label`.
- **Done state:** a done cell is dimmed (image and the text under it; `--done-dim`, 25% since 2026-12-01, was 45%) and a small round check badge (22 px, a 2 px ring in the card color) sits on the top right of the image, NOT dimmed: weekly purple `#a995ee` (dark `#bba9f5`), monthly gold `#f1c765` (dark `#f6d47e`, dark check text on gold). The cell's size and border never change. Hunting boxes keep their own approved look.
- **No layout shift on click:** checking a boss, mission or box changes only opacity and the check badge; the totals in the card head are static; the press state is a slight brightness change, never a scale.
- **No boss names on tiles** (human): the name and difficulty live only in `title` and `aria-label`; the names toggle goes away.
- **Item icons keep their aspect ratio:** they are not square (crystal 31x38 and 32x38, cubes 35x35). Never stretch them into a square (that made them look dirty). Sample v6 shows them at about 80% (crystal 30 px high, cubes 28 px high, width automatic, smooth scaling) because the native size looked big; the human judges whether this looks clean, otherwise go back to native size. The boss icons (25 px) are shown at exactly 2x with `image-rendering: pixelated`.
- **Meso format:** in 억 with exactly 2 decimals, the digits beyond the million unit are cut, not rounded (`2.40억`, `0.48억`, 0 is `0`); expected maximum is about 100억 per character. This replaces `formatMeso` for the income cells (write a small pure function with tests: cut, zero, a 3-person party share). Counts: bronze up to 3 digits per character, silver and gold 2 digits.
- **Top block (spec from a second designer chat, adopted by the human 2026-11-30; sample v19 is the reference; it replaces all earlier ring, bar and legend versions):** the top summary is ONE panel split left and right; the character checklists below stay as they are. Purpose: before logging in to the game the owner sees what is left and how long it takes; no statistics, no decoration, no duplicated detail.
  - **Left, two ring tiles (weekly, monthly):** each a single ring (completion of all items of the period; weekly lavender, monthly butter; no per-character colors), in the middle the main text **remaining expected time** (large) and the small completion `64% 완료` under it, below the ring the **confirmed income of the period's schedule** (large; everything registered, as if all were cleared; it does not change when an item is checked, cut entries excluded) and under it the three cube icons in the order gold, silver, bronze with the confirmed counts. Clicking a tile selects the period and switches the right chart; the selected tile has a soft background. No `주간` / `월간` word inside the ring (the title of the chart and the colors say it).
  - **Right, comparison chart by character (horizontal bars):** title `주간 현황` / `월간 현황` and a segmented control `수익 | 큐브 | 남은시간` (one at a time). One row per character in a fixed order with the character's own color dot, name, bar and the real value at the right; the account (`계정`) is a row too because its items count in the ring. Axis ticks under the bars.
  - **Revenue chart:** left aligned, grows to the right in the character color, ONE absolute scale for all characters (never normalized per character): `maxScale = max(5, ceil(maxRevenue / 5) * 5)` with revenue in 억 (2.39 -> 5, 6.16 -> 10, 12.30 -> 15). Value `2.39억`.
  - **Time chart:** right aligned, all bars end at the same right edge. The bar length is each character's TOTAL expected time as a GRAY bar; the done part fills it from the left in the character color (human, 2026-11-30: color = done, like the rings), the rest stays gray; value = remaining minutes. Scale: `maxScale = max(30, ceil(maxTotalMinutes / 30) * 30)` from the total, never from the remaining time, so the scale does not shrink while items are checked. The axis runs from the scale down to 0 (0 at the right). A small legend (`완료`, `남은 시간`) is shown only for this chart. Expected time comes from the checklist (`expected_minutes`; a hunting counter = minutes per unit x target, done minutes = units done x minutes per unit), not from measured play time.
  - **Cube chart:** the confirmed cube count per character, left aligned, ONE continuous bar per character filled from the left in the order gold, silver, bronze, each part in its cube color (pastel), with straight (square) boundaries between the parts and only the outer ends round, one absolute scale `max(50, ceil(maxTotalCubes / 50) * 50)`; the value at the right is the total count, the per-type counts in the tooltip; a small legend (gold, silver, bronze) is shown only for this chart. Revenue and cube bars have TWO layers (human, after v22: fill gray first, then color inside): the gray bar is the CONFIRMED value of the schedule (static, sets the length and the scale), the color inside it grows from the left with what the checked items earn (cube: per type section; revenue: the character color); same two-step intro. The numbers at the right are the confirmed values, the earned part is in the tooltip. Only completion, earned fill and remaining time move when an item is checked.
  - **Time chart detail:** the FULL gray bar (the total expected time) is the base and the character color fills it from the left as a pill with BOTH ends round (the done part), so its right end is round and overlaps the gray (no gap, no split into two pieces). All times everywhere are in minutes only (`145분`, never hours).
  - **Minimum length:** a non-zero bar (revenue, cubes, total time, done part) is never shorter than the bar height (14 px), so its end can always be round; a very small value looks at most 14 px longer than it is.
  - **Time bar animation (two steps):** first the gray full bar (the total) grows from the right edge to the left; when it is full, the colored done part grows from the left end of it to the right (CSS: the second transition is delayed by the length of the first, only on the intro and when the period or metric is switched; later checks only move the gray part).
  - **Decided (human, 2026-11-30): in the time bar the color = done, the gray = the rest, like the rings; the value at the right is the remaining minutes.**
  - **Sticky mini summary:** when the summary panel has scrolled out of the top of the viewport, a slim fixed bar slides in at the top with the two rings as two thin horizontal bars side by side (weekly lavender, monthly butter; fill = completion; the remaining minutes at the right of each); clicking it scrolls to the top. No layout shift (fixed position).
  - **Account row:** the `계정` row (Dragon Island, a monthly mission) appears only in the monthly view of the chart, never in the weekly one. A hunting run is 30 minutes (human), so a weekly counter of 6 is 180 minutes.
  - **Motion:** rings and bars grow from empty on the first paint and when the period or metric is switched, and move from the previous value to the new one when an item is checked (CSS transitions, about 0.7 to 0.8 s; they run also under `prefers-reduced-motion`, human's choice 2026-12-01); nothing else on the screen may move (fixed layout). Tooltips for exact values are optional.
  - **Principles:** minimalism, remaining time is the most important figure, same scale inside one metric, consistent character color, order and spacing, color semantics (weekly lavender, monthly butter), pastel (no saturated colors). Income is what accumulates, time is what shrinks.
- **Fixed layout (human: only colors may change):** no width may depend on a value that changes on click. Verify by clicking every boss, mission and box: nothing may move horizontally or vertically.
- **Counter cell (pizza, human 2026-11-30):** a mission with a target count of 2 or more is ONE cell like every other (the minutes line above, a 50 px frame, text under it: `3/6`), no separate row of boxes. The SQUARE frame itself is cut into N equal wedges by rays from its center, starting at 12 o'clock, clockwise (no circle inside the square; a 1.2 px line in the card color between wedges), and the first letter of the mission name is shown in the center (800 weight, ~21 px, with a card-colored halo so it stays readable on any wedge). Colors by meaning: a wedge from an EARLIER day (already fixed, cannot change) = the period's done color at full strength; a wedge of TODAY (can still change until 00:00 KST) = the same color LIGHT (about 40%); an empty wedge = gray at 60%. Every click fills the NEXT wedge; a click on the full pie returns to the FLOOR (the units of earlier days), never below it and never plain 0 when earlier days have units. A full pie is the done state (dimmed cell, check badge). The screen sends `todo.units` with today's units = the shown count minus the floor. The cell keeps its size and never shifts the layout.
- **Monthly visibility:** the monthly boss (Black Mage) is listed with the character's other bosses, with no divider and no separate section (human, round 3): it must not add scrolling, the user may reorder it among the others, its done check is gold and it stays visible and undoable; the card has no group headings; the account card holds the account-level monthly items.
- **Over the limit** (`overLimit`): a small `90↑` chip near the totals (tooltip explains), cut tiles get a dashed outline and 55% opacity. Nothing is shown when not over.
- **Income per character:** not shown inside the cards and not in a legend; the chart on the right shows revenue and remaining time per character (see the top block).
- **Press state** on every tile, box and button: a background tint on `:active`, never a scale (see "No layout shift"); `touch-action: manipulation`; focus ring unchanged; 44 px targets; at least 10 px gaps between tiles.
- **Rename** the mock item "용의 섬" in `lib/ui/mock.ts` to 드래곤 아일랜드.
- Check: both themes, 360 px width, text at 200%; contrast still passes the repository contrast test (`lib/ui/contrast.ts`); pastel backgrounds always carry dark text.

## Order

R1 and R2 can run in parallel in two worktrees. R2 reads the totals through the shape defined in R1; until R1 lands R2 may use the mock data in `lib/ui/mock.ts` for the totals strip. Orchestrator integrates, checks both on the `dev` database with fake data, and asks the human before merging to `main`.

## Open before delegating

1. Final look at sample v3, then the human's explicit go-ahead.
2. Resolved: the 10 icon-only bosses (발록, 혼테일, 힐라, 반 레온, 아카이럼, 핑크빈, 시그너스, 카웅, 카이, 메이린) are monthly or season bosses that are never cleared; the catalog stays as it is. Their images are simply unused.
3. Dark theme: the sample's earlier white page background was a bug in the sample (theme attribute on an inner element); in the app set the theme on `html`/`body` so the page background changes too.

- **Corner radii (human: too round):** the font is round, so shapes are squarer: cards 14 px, buttons, avatar and hunting boxes 8 px, bars 3 px (tokens `--r-card`, `--r-sm`, `--r-bar`); the boss image frame stays 4 px.

- **Card layout (human):** left column 88 px: the character photo (placeholder square with the initial until photos exist, 72 px) with the name and level below; right column: the items (boss row with the monthly boss last, missions, hunting boxes) laid out horizontally. Under 560 px the column stacks (phone pass later). The card has a 2 px border in the character's chosen color (the photo will become the character's outfit image and cannot carry the color, so the photo stays neutral). Clicking the small color swatch next to the name opens a picker with ten pastel tones (mint `#b5e0c8`, pink `#f6bfcb`, sky `#bcd6f4`, butter `#f7df9c`, lavender `#d3c6f2`, peach `#f8c9b0`, aqua `#b3e2e0`, candy `#eec1e0`, lime `#d5e6a8`, periwinkle `#c5cbea`); no free color picker and no saturated colors. The chosen color is the character's color everywhere. Storage is open (see STATUS).

- **Cube bar dividers:** the 2 px straight divider (card color) is drawn only between two sections that both have a value; a section of 0 has no width and no divider, so the first visible section (for example bronze when gold and silver are 0) starts with a clean round left end. There is no minimum width for the earned part of a section (the human rejected it).

## Data contract between the logic (chunk A) and the screens (chunk C1)

The screens must not compute totals themselves. Chunk A produces this shape (TypeScript, in `lib/`; adapt the names to the repository's style but keep the meaning and the field set). All amounts are plain numbers (meso, minutes, counts); formatting is done by the screens.

```ts
type Period = "w" | "m";                                   // weekly, monthly
type Cubes = { gold: number; silver: number; bronze: number };  // the display order is gold, silver, bronze

type CharacterPeriod = {
  characterId: string | null;      // null = the account row
  name: string;
  kind: "char" | "acct";
  color: string | null;            // one of the ten tones or null (default by position)
  confirmedMeso: number;           // everything registered in the period as if all were cleared; entries cut by the 90-limit excluded
  earnedMeso: number;              // part of it earned by the checked items
  confirmedCubes: Cubes;
  earnedCubes: Cubes;
  totalMinutes: number;            // expected minutes of everything registered (a hunting counter = minutes per unit x target)
  doneMinutes: number;             // done items; a hunting counter counts units done x minutes per unit
  items: number;                   // items of the period (a hunting counter is ONE item, done at its full count)
  doneItems: number;
};

type PeriodSummary = {
  period: Period;
  characters: CharacterPeriod[];   // card order; the account row is present in the monthly summary only
  totals: { confirmedMeso: number; earnedMeso: number; confirmedCubes: Cubes; earnedCubes: Cubes; totalMinutes: number; doneMinutes: number; items: number; doneItems: number };
  scales: { mesoOk: number; cubes: number; minutes: number };      // 억 (max(5, ceil(max/5)*5)), counts (max(50, ceil(max/50)*50)), minutes (max(30, ceil(max/30)*30) from totalMinutes)
  overLimit: boolean;              // more than the sale limit (90 crystals, monthly Black Mage included) are registered
  cutEntryIds: string[];           // entries not counted because of the limit (lowest own share = price / party first)
};

type WeekSummary = { weekly: PeriodSummary; monthly: PeriodSummary };
```

Rules: the limit constant is `MAX_SOLD_CRYSTALS = 90` next to `MAX_WEEKLY_BOSSES_PER_CHARACTER` in `lib/limits.ts`; the ranking is by own share (price / party size) descending; meso amounts in 억 are displayed with two decimals, cut not rounded (`lib/ui/` formatter); the boss image is found by the boss name without the difficulty word from `public/maple/boss-icons/index.csv` (header `id,name,file`, starts with a BOM) and the file is `public/maple/boss-icons/<file>`.

Edit lock (human, 2026-11-30): checks and hunting boxes of the current Seoul day stay editable (unchecking within the same day is fine); from 00:00 KST the records of earlier days are locked, for every kind of item (hunting boxes, normal tiles, the monthly boss). Chunk A must verify what the server does today and fix it where it allows more.

## Edit mode and batch apply: contract between the server (chunk D) and the screens (chunk E2)

References: the samples `docs/design/mockups/register-ab.html` (edit mode) and `week-ab.html` (view mode), STATUS "EDIT MODE instead of a separate registration page" and its rounds 2 and 3, "Decisions on the first look". The two screens are ONE screen in two modes. Nothing is written to the database while the user edits or checks: the changes wait in the browser (draft, kept in `localStorage`, restored after a refresh with a notice, a warning before leaving) and the `반영` button sends them in ONE call.

```ts
// lib/changes.ts (written by chunk D, imported by the screens)
export type EntryFields = {
  kind: "boss" | "mission";
  title: string;               // a boss with its difficulty word as the catalog names it ("하드 스우"), or the mission name
  minutes: number | null;      // expected minutes; null = no timer (the item counts 0 minutes)
  partySize: number;           // >= 1, bosses only
  rewardMeso: number;          // crystal price / party size for a catalog boss
  doping: string;              // bosses only; missions never have doping
  memo: string;
  targetCount: number;         // >= 1; 1 = one ordinary check, >= 2 = that many boxes (a counter)
  cycle: "weekly" | "monthly";  // period missions (a calendar) are NOT part of this round
};
export type Change =
  | { op: "character.add"; tempId: string; name: string; color: string | null }
  | { op: "character.rename"; characterId: string; name: string }
  | { op: "character.color"; characterId: string; color: string | null }
  | { op: "character.hide"; characterId: string }                          // soft delete: use_yn = 'N'
  | { op: "characters.order"; ids: string[] }                              // the visible characters in their new order
  | { op: "entry.add"; tempId: string; characterId: string; fields: EntryFields }   // characterId: a real id, or the tempId of a character added in the same batch (there is no account owner: the account is an ordinary character named 계정)
  | { op: "entry.edit"; rootId: string; expectedVersion: string; fields: Partial<EntryFields> }
  | { op: "entry.delete"; rootId: string }
  | { op: "entries.order"; characterId: string; rootIds: string[] } // the order of ALL entries of that owner (bosses and missions together)
  | { op: "todo.done"; todoId: string; done: boolean; runDate: string }
  | { op: "todo.units"; todoId: string; units: number; runDate: string }   // counters: SET the units of that day
  | { op: "todo.minutes"; todoId: string; runDate: string; minutes: number | null };
export type ChangeResult = { index: number; ok: true; id?: string } | { index: number; ok: false; message: string };  // id = the real id of a tempId
export type ApplyResult = { results: ChangeResult[] };                      // one result per change, in order
// server action: applyChangesAction(changes: Change[]): Promise<{ ok: true; data: ApplyResult } | { ok: false; message: string }>
```

Server behavior (chunk D): changes are applied in the given order; each change is independent (one that fails does not stop the others; a change that refers to a tempId whose add failed fails too, with a clear message); `todo.*` are SET semantics, so sending the same batch twice never duplicates or counts twice; a `todo.*` change for an EARLIER Seoul day is refused (the 00:00 KST edit lock); an edit of a registration with a stale `expectedVersion` fails for that change only. Editing or deleting a registration (`entry.edit`, `entry.delete`) applies AT ONCE to the todos of the CURRENT period (week or month) that have no done record yet (update their snapshot fields, or remove them); todos that already have a done record stay as they are. Adding a registration (`entry.add`) makes its todo exist in the current period at once. `character.hide` hides the character, its registrations and this period's todos everywhere (views, summary, registration reads); the past records stay in the database and in `/export`. Period missions with a calendar are NOT part of this round (parked). The `계정` card is an ordinary character: no account owner, no account row; a character is part of a period's summary and chart only if it has at least one registered item in that period.
