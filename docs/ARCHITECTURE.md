# Architecture

Update this file whenever structure, components or conventions change.

## Repository layout

```text
.
├── AGENTS.md          # instructions for all AI agents (CLAUDE.md points here)
├── README.md          # for humans
├── neon.ts            # Neon project config (Postgres only)
├── app/               # Next.js App Router: pages, server actions, route handlers, styles
├── db/                # server-side SQL and queries (plain SQL, parameterized)
├── lib/               # pure logic shared by server and screens (time, validation, limits, catalog parser); lib/ui/ holds screen logic with tests
├── data/              # boss-catalog.csv: the boss list (name, difficulty, cycle, max party, crystal price, cubes)
├── contracts/         # pds-schema-v2.json, checked against the database by a test
├── tests/             # Vitest tests
├── docs/              # project memory: status, plans, decisions, architecture, task text
│   ├── STATUS.md  PROJECT.md  ARCHITECTURE.md  ROADMAP.md  TASK.md
│   ├── agents/        # roles and handoff formats
│   ├── plans/         # one file per planned piece of work
│   └── decisions/     # ADRs
├── scripts/           # dev and maintenance scripts
└── .github/           # issue and PR templates, CI
```

## Components

| Component | Responsibility | Location |
|---|---|---|
| Schema and DB scripts | DDL, apply script with branch guard (`dev` default, `test` for tests, `production` only with `--production`) | `db/schema.sql`, `scripts/` |
| Seoul time helpers | periods (Thursday and 1st boundaries), deadline display (00:00 shown as 24:00 of the previous day) and input | `lib/time.ts` |
| Validation | typed input checks shared by all data functions | `lib/validate.ts`, `lib/todo-sort.ts` |
| Data access (server only) | plain SQL functions that take an `sql` client first: characters, versioned registrations, plans with idempotent todo generation, todos (CRUD, search, filter, sort, week view), run records, retro numbers and overview, improvement todos, export snapshot | `db/*.ts` |
| Export | `GET /export` downloads one JSON snapshot (all rows including history, derived retro totals) | `app/export/route.ts`, `db/export.ts` |
| Schema contract | tables, columns, relations, date rules, aggregates; a test compares it with the database | `contracts/pds-schema-v2.json` |
| UI shell (mock data) | `/preview`: numbered cards, character cards, boss tiles, icon slot, theme on the wrapper, contrast tested from the CSS. Shared pieces (`Shell` with the nav `주간` / `수정`, the no-login notice slot and the wide container; `IconTile`, `BossTile`, `CharacterCard`, `Section`) are used by the real screens too | `app/preview/`, `app/components/`, `lib/ui/` |
| This-week screen (home page `/`) | server component calls `loadWeek` (a constant number of statements: todos with the current registration, character and run records, grouped per character and per period); client `WeekView` renders tiles; actions `setDoneAction` (explicit desired state, idempotent), `setCountAction` (sets today's units), `setMinutesAction`; pure helpers for strip, filter, box states, minutes parsing | `app/page.tsx`, `app/week/`, `db/week.ts`, `lib/week-logic.ts`, `lib/ui/week-ui.ts` |
| Registration screen (`/register`) | characters, boss picker from the catalog, missions, paste box with preview, edit with expected-version conflict check, reorder, delete; limits (12 weekly bosses per character, account level missions only) enforced on the server inside the insert; Korean messages mapped in `lib/ui/messages.ts` | `app/register/`, `db/register.ts`, `db/entry-limits.ts`, `lib/limits.ts`, `lib/entry-lines.ts`, `lib/catalog.ts`, `lib/ui/register-logic.ts` |
| Week summary logic | `buildWeekSummary` and `summaryScales` turn the week items into `WeekSummary` (weekly and monthly, per character: confirmed and earned meso and cubes, expected and done minutes, items; account row monthly only; the 90-crystal limit by own share, cut entries leave meso and cubes but stay in minutes and items); `loadWeekSummary` and `loadWeek().summary`; `formatMesoOk` (억, two decimals, cut); boss image URL from `public/maple/boss-icons/index.csv`; the edit lock: from 00:00 KST records of earlier Seoul days cannot be changed | `lib/week-summary.ts`, `lib/boss-icons.ts`, `lib/ui/meso.ts`, `db/week.ts`, `db/runs.ts` |
| Week summary panel | `SummaryPanel`: two ring tiles and the by-character chart (`수익 / 큐브 / 남은시간`) from `data.summary`, with CSS transitions and a sticky mini bar; pure widths, ticks and colors in `lib/ui/summary-chart.ts`; character colors shared with the cards | `app/components/SummaryPanel.tsx`, `lib/ui/summary-chart.ts` |
| Character color | nullable `game_character.color` with a CHECK of the 24 pastel tones (hue order, ADR 0007 amendment; default by position steps by 7) (additive, idempotent); `CHARACTER_COLORS`; `setCharacterColor`; `setCharacterColorAction`; part of the character reads, the week summary and the export; NULL means the default tone by position | `db/schema.sql`, `lib/character-colors.ts`, `db/characters.ts`, `app/week/actions.ts` |
| View mode polish | the `보기 | 수정` icon switch in `Shell`, the minutes line above each cell, the name pill in the character color, the optional deadline text (`lib/ui/deadline.ts`); `ColorPicker` is unused until the edit mode | `app/components/Shell.tsx`, `app/components/BossCell.tsx`, `lib/ui/deadline.ts` |
| Edit batches | the screens send ONE ordered `Change[]` (`lib/changes.ts`); `applyChanges` applies each change independently and returns a result per change (tempIds resolved, dependents of a failed add fail, `todo.*` SET semantics, 00:00 KST lock, stale `expectedVersion` fails only that change); registration edits and deletes change or remove the current period's not-yet-done todos at once; characters are hidden with `use_yn` (unique name among active ones); registrations without an owner were moved to an ordinary character `계정`; expected minutes may be null | `lib/changes.ts`, `db/changes.ts`, `db/characters.ts`, `db/entries.ts`, `db/register.ts`, `app/week/actions.ts` |
| One screen, two modes | the home `/` shows the view or, with `?edit=1`, the edit mode (`/register` redirects); every check, counter click, minutes change and registration edit waits in a draft (`lib/ui/draft.ts`, kept in `localStorage`, restored after a refresh), the pure `toChanges` turns it into the `Change[]` of `lib/changes.ts`, the apply bar sends it through `lib/ui/apply-client.ts` to `applyChangesAction`; the summary panel is recomputed in the browser from the draft (edit mode hides it); the counter is a pizza cell (`lib/ui/` pizza geometry) | `app/week/HomeScreen.tsx`, `app/components/*`, `lib/ui/draft.ts`, `lib/ui/edit-model.ts`, `lib/ui/apply-client.ts` |
| Client-side mode switch | `HomeScreen` owns the view/edit mode as client state (the `edit` prop is only the first value); the `보기 | 수정` icons (`Shell` `onMode`) and the empty-week `수정` link (`WeekView` `onEdit`) call `goMode`, which changes the mode and the address with `history.pushState` (no server render); `popstate` follows back and forward; modified clicks keep normal link behaviour; pure rules in `lib/ui/mode.ts` (`modeOnPop`, `isPlainClick`); `app/page.tsx` caches the parsed catalog and icon index per server instance (a failed read is retried) | `app/week/HomeScreen.tsx`, `app/components/Shell.tsx`, `app/week/WeekView.tsx`, `lib/ui/mode.ts`, `app/page.tsx` |
| Cheap week load | `ensureCurrentPlans` first reads both current plans and whether any active registration lacks its todo slot in ONE statement; when everything is there a page view sends no write and needs 2 sequential round trips (was 4, with 4 write statements); missing plans or todos still go through the old idempotent `ensurePeriodPlan` and `generateTodos` | `db/plans.ts`, `db/week.ts`, `tests/week.test.ts` |
| Done check, party fade, registration time sync | a done cell is dimmed with `--done-dim` (image, info, minutes line and the party badge); the check badge is LIGHT (`--chk-today`) when the record is from today and SOLID when from an earlier Seoul day (`data-day`, counters count as earlier when today's units are 0); `syncRecurringTodos` updates the current period's todos from an edited registration: a todo with a done record only gets its `expected_minutes` (clear minutes x the todo's own target), a todo without one gets the full sync; leaving edit mode refreshes the server data in the background (`shouldRefreshOnSwitch`) | `app/components/BossCell.tsx`, `app/week/week.css`, `db/registration-sync.ts`, `lib/ui/mode.ts` |
| Crawler hints | `app/robots.ts` (Disallow /), `robots: noindex, nofollow` metadata in `app/layout.tsx`, `X-Robots-Tag` header on every route in `next.config.mjs` (also `/export`); this only stops crawlers that obey, access control is task 7 | `app/robots.ts`, `app/layout.tsx`, `next.config.mjs` |
| Week screen restyle | pastel tokens and radius tokens in `app/preview/preview.css`; the Tmoney Round Wind font from `app/fonts/` through `next/font/local` in `app/layout.tsx`; `BossCell` (no box, framed image, crystal and cube text, done badge); one card per character with the photo and name on the left and the items on the right; pure helpers (icon index parser, image lookup, 억 format, default colors) in `lib/ui/boss-cell.ts`; the home page reads the catalog and the icon index on the server | `app/components/BossCell.tsx`, `app/week/WeekView.tsx`, `lib/ui/boss-cell.ts` |
| Floating editor | the entry editor is a popover under the selected cell (`FloatingEditor`, `placeEditor` flips it above when there is no room; width in ONE constant `EDITOR_WIDTH`), vertical one-field-per-line layout, dimming layer, `확인` closes (outside click and Esc too), one click on another cell switches | `app/week/EditView.tsx`, `lib/ui/editor-place.ts` |
| Memo marker, time toggle | `MemoMark` (round amber `!` at the top-right of the image, hover/focus/tap popover, plain text, hidden on done cells); the time row is `시간` + minutes stepper + a clock toggle (minutes = null when off) | `app/components/BossCell.tsx`, `app/week/EditView.tsx` |
| Boss picker rules | `canPickBoss(candidate, ctx)`: a boss already registered is closed for all its difficulties; at 12 live weekly bosses weekly candidates are closed and the monthly Black Mage stays open; swap keeps its own boss open; the picker sits under the boss row, dims the rest when one is selected (`--pick-dim`) | `lib/ui/week-draft.ts`, `app/week/EditView.tsx` |
| Draft normalization | every draft update goes through `normalizeDraft(draft, base)`: values equal to the saved ones leave no trace (done, units, minutes, entry fields, rename, color, orders, dangling temp ids); a stored draft is normalized on load | `lib/ui/draft.ts`, `app/week/HomeScreen.tsx` |
| Apply bar, leave dialog, result list | the bottom `.pd-applybar` slides up/down (always mounted, `data-on`, tokens `--bar-slide`, `--bar-ease`), icon buttons, rounded rectangle; leaving edit mode with changes asks apply / discard / stay (`lib/ui/leave.ts`) plus `beforeunload`; failed changes are listed per change by `describeFailure` (`lib/ui/apply-result.ts`), the server now names the failing field in Korean (`db/changes.ts`, `lib/validate.ts`) | `app/week/HomeScreen.tsx`, `lib/ui/` |
| Drag and drop reorder | `DragRow` (one `@dnd-kit` context per row group: bosses, missions; same character only), activation distance 6 px, touch press 200 ms, `moveWithinGroup` writes `entries.order` into the draft; `<` `>` stay as the keyboard fallback; deleted cells sort after live ones | `app/week/EditView.tsx`, `lib/ui/edit-model.ts`, ADR 0008 |
| Counter minutes, progress | `minutes` is per unit; todo total = minutes x count; a cell shows the per-unit minutes; summary totals carry `progress` (finished items count 1, running counters their done share) used by the rings and the sticky bar | `lib/week-summary.ts`, `app/components/SummaryPanel.tsx` |
| One color rule | `colorsByPosition(list)` gives the default pastel by position for characters without a saved color; home and edit cards both use it; a saved or picked color wins | `lib/ui/summary-chart.ts` |
| Design tokens added | `--bar-h` (chart bar thickness, shared with the sticky bar), `--bar-slide`, `--bar-ease`, `--pick-gap`, `--pick-dim`, `--newchar-w`, `--ink-nudge` (Hangul ink offset .06em measured from the font), `--memo` | `app/week/week.css`, `app/preview/preview.css` |
| Scheduler screenshot recognition | browser-only recognizer of the in-game MAPLE SCHEDULER boss list: a pure core on RGBA pixels (`recognizeSchedulerPixels`: portrait and difficulty-badge comparison against `public/maple/boss-icons/` and `difficulty-badges/`, distance and margin thresholds, no OCR) and a wrapper (`recognizeScheduler(file)`: PNG signature and 2560x1440 header check before decoding, `createImageBitmap`, lazily cached reference images). QHD (2560x1440) only; any other size, FHD included, is `unsupported-layout`. The panel and the rows are found from the image (row background and spacing give position and scale, `scheduler-layout.ts`), not from fixed coordinates; the boss order of the in-game list (`data/boss-scheduler-order.csv`, mirrored in `scheduler-order.ts`) is a soft check that flags a contradicting row `ambiguous` and never changes a value. Contract in `lib/recognition/types.ts` and `docs/plans/0002-maple-screenshot-recognition.md`. Verified on 2 real QHD screenshots (12 rows each, all right, about 0.7 to 1.1 s in Node) and synthetic QHD tests (shifted panel, other scale, unreadable rows, swapped order). Private samples live in git-ignored `tests/private-fixtures/` | `lib/recognition/`, `tests/recognition-*.test.ts` |
| Scheduler import (edit mode) | drop a PNG on a character card or pick a file; `planSchedulerImport` turns an `ok` result into draft changes: the recognized list REPLACES the character's bosses (same title kept untouched, a title deleted in the draft is restored, other live bosses marked deleted, new ones added with `DEFAULT_BOSS_MINUTES` 20 and party 1, same boss at several difficulties keeps the highest, missions untouched, the monthly boss only replaced when the image has one, final order = screenshot rows); ANY unreadable row refuses the whole import; the screen is locked while reading and a late result is dropped (`request-token`) | `lib/ui/scheduler-import.ts`, `lib/ui/request-token.ts`, `app/week/EditView.tsx` |
| Cell details | `cellLetters` (first two letters on letter tiles), blue party badge (number, only party >= 2, inside the image's bottom-right), mission frame in the period color (weekly lavender, monthly butter), edit marks at the top-right (the memo marker moves left when both exist), `Spinner` while applying or reading, `hasPickableBoss` (the boss add cell is not drawn when nothing can be picked), charts without minimum bar lengths, `orderBySaved` (home follows the saved entry order) | `lib/ui/boss-cell.ts`, `lib/ui/week-draft.ts`, `lib/ui/week-ui.ts`, `app/components/` |
| Doping level (D2) | every boss has a doping level, default 쌀먹 (`entry.doping` stays; `base` and any legacy text READ as 쌀먹, 콜렉터 and 풀도핑 are stored by name); `lib/doping.ts` (`dopingLevel`, `dopingStored`, `usesChampionCoin`, `dopingTag`); the week todos carry the CURRENT registration's doping; the editor has three chips instead of a text input; the cell shows the 챔피언의 가호 icon (콜렉터) or that plus the MVP icon (풀도핑) at the image's bottom-left, nothing for 쌀먹; the champion-coin forecast is recorded in STATUS but not built | `lib/doping.ts`, `db/week.ts`, `app/components/BossCell.tsx`, `app/week/EditView.tsx` |
| Boss catalog | CSV in the repository, read on the server by `app/register/page.tsx` and parsed by `lib/catalog.ts`; reward of a catalog entry = crystal price / party size; no image field yet | `data/boss-catalog.csv`, `lib/catalog.ts` |
| Screenshot recognition prototype | replay the fixed-layout FHD scheduler and sequence experiments locally, including badge matching, buff comparisons and browser OCR | [`scripts/maple-recognition/`](../scripts/maple-recognition/README.md) |
| Connection check (throwaway) | the page and the public `/ping` route are removed; `db/ping.*` and the production `ping` table are still there and go later | `db/ping.*` |

No screen exists yet for the retro, history, overview, improvement or event plans (server side is built, see `docs/ROADMAP.md`).

Screen conventions: server actions are `'use server'` files next to the screen and return serializable results (`{ ok: true, ... }` or `{ ok: false, field?, message }`) with generic errors; logic that can be tested goes into pure functions under `lib/` or `lib/ui/` because there are no DOM test tools; each screen has its own CSS file with `pd-` prefixed class names that must not repeat across files (Next.js keeps CSS of earlier routes loaded).

## Data model

Five tables (`game_character`, `entry`, `plan`, `todo`, `run_record`) and the view `todo_state`; details in `docs/plans/0001-core-schema.md`, decision in ADR 0004. Versioned: `plan`, `entry`. Done state and retro numbers are derived. The tables exist on the Neon `dev`, `test` and `production` branches (production is empty). Edits to a registration create a new version and change only todos generated afterwards (todos hold a snapshot).

## Data flow

Browser -> Vercel (Next.js server code) -> Neon Postgres over HTTP (`@neondatabase/serverless`). Server code reads `DATABASE_URL`; the browser never sees it. Screens call server actions (and the export is a route handler); the server validates, runs parameterized SQL and returns a result; pages are rendered on demand (`force-dynamic`) from the database, so data survives refresh and restart.

## Conventions

- Naming: TypeScript, files in lowercase.
- SQL: plain SQL, values only as query parameters, never concatenated. Table DDL lives in `db/*.sql` and is idempotent.
- Error handling: validate input on the server; show text as text (React escapes it); never return connection details.
- Testing: Vitest in `tests/` (`npm test`); change behavior, add or update a test.
- Branches: `feat/<slug>`, `fix/<slug>`, `docs/<slug>`; one worktree per branch. Merge to `main` only with the human's OK.
- Secrets: `.env.local` and Vercel environment variables only; `.env*` is git-ignored except `.env.example`.
- Neon branches: `production` (real data), `dev` (development), `test` (automated tests, reset by the tests). A worktree's `.env.local` holds `dev` and `test` addresses plus the markers `NEON_BRANCH=dev` and `TEST_NEON_BRANCH=test`; the main folder's file is `production`. The schema script and the DB tests refuse to run unless the markers match, so never run them in the main folder.
- Driver: bigint ids arrive as strings, `text[]` as string arrays, timestamps as `Date`; dates must be selected as text (`date::text`) to avoid time-zone shifts.

## External dependencies

| Dependency | Why | Decision |
|---|---|---|
| `@dnd-kit/core`, `@dnd-kit/sortable` | drag and drop reorder in the edit mode | ADR 0008 |
| `pngjs`, `@types/pngjs` (devDependencies only) | decode the sample PNGs in the recognizer tests; not used by the app | chosen by Implementer, test-only |
| Next.js, React, TypeScript | App framework with server code in one project | ADR 0003 |
| `@neondatabase/serverless` | Postgres driver for the serverless runtime (HTTP) | ADR 0003, chosen by Implementer per Neon guidance |
| Neon (Postgres) | Server database | ADR 0003 |
| Vercel (Hobby) | Hosting; connected to the GitHub repo, a push to `main` deploys to production | ADR 0003 |
| Vitest | Tests | ADR 0003 |
| `@anthropic-ai/sdk` (planned) | AI recap, server-side only | ADR 0005 |
