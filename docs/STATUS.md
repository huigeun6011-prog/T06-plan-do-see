# Status

> The first thing a new agent reads after `AGENTS.md`. Keep it short and true. Owned by the Orchestrator.

- **Phase:** Active
- **Last updated:** 2026-11-30 by Claude (Orchestrator, design role)
- **Branch in use:** `main` (all finished work is merged; no open feature branch)

## Summary

ALEPH task 6: a Plan-Do-See diary for the owner's weekly MapleStory (KR) boss routine (plan, todo, run record, retro linked in a server DB, no login). Task text: `docs/TASK.md`. Loop mode with delegation (ADR 0002): the human throws one chunk at a time, the Orchestrator (you, if you talk to the human) vets it, waits for an explicit OK, delegates to Paseo workers, verifies, writes the docs, merges. Talk to the human in Korean; write repo files in English.

**Live and working** (https://plan-do-see-diary-six.vercel.app, a push to `main` deploys):
- `/` this-week screen on real data: no-login notice, remaining strip, show-only-remaining toggle, per-character cards (weekly bosses on one line, mission row, others), monthly section, tap to complete or undo, box editor for cumulative tiles (earlier days locked, today editable), minutes chip.
- `/register` (menu name `수정`): characters, boss picker from `data/boss-catalog.csv` (difficulty chips, reward = crystal price / party), missions, paste box, edit, reorder, delete, 12 weekly bosses per character, account card with missions only.
- `/export` JSON snapshot, `/preview` mock UI shell.
- Server side done and tested: schema, versioned registrations, plans with idempotent generation, todos, run records, retro numbers, grouped retro, history, overview, improvement todo, export (`db/*.ts`). The retro, improvement, history and overview have NO screen yet.

**Not built yet:** retro screen (W4), minutes and miss-reason input beyond the minutes chip (W3), event plans screen (W5), AI recap (ADR 0005, needs the API key), doping catalog, today suggestion, coin forecast, automatic clear-time measurement, boss images.

**Data:** the `production` Neon branch has the schema and is EMPTY (plus the throwaway `ping` table, 4 rows, drop only with the human's OK). The human has not entered real plans yet. The `dev` branch holds the human's own test data and my test data; truncate only after checking `NEON_BRANCH=dev`, and do not erase the human's test data without asking.

## Next step

**Current (2026-11-30): the week screen redesign.** Brief: `docs/design/week-redesign-brief.md` (with the data contract); sample: `docs/design/mockups/week-ab.html`; ADRs 0006 (font) and 0007 (character color column, images in `public/maple`). Chunks: A logic and edit lock (Implementer), B character color column (Implementer, after A, `dev` DB only), C2 tokens, font, cards, boss cells (UI), C1 summary panel and chart (UI, after A). Phone layout, license reading and anything on `production` are outside this round. Older suggested order:
1. W1d follow-ups: the boss picker asks for minutes after a chip tap because the server needs `clear_minutes >= 1` and the catalog has none (option: a default such as 10, or accept 0 as unknown; ask). Check once a character exists in production that the catalog CSV is read on Vercel (the page falls back to the typed form if not). Boss images: the human gives files; decide repository versus external address.
2. W3: minutes entry beyond the chip, miss reason (200 characters) on a todo.
3. W4: retro screen (numbers with drill-down, history, per-character and per-tag view, improvement line, ended plans without a retro on the home page).
4. W5: event plans (create, own missions, own retro).
5. Doping catalog (the human gives the table), net meso, today suggestion, monthly coin forecast.
6. AI recap (chunk 11) when the human enters the API key; screenshot import of the in-game scheduler later, not with AI for now.
7. Finish: the human enters real plans; final sweep (XSS, secrets, private-window check T06-C01, refresh keeps data, double click leaves one record); final Reviewer run; submission texts (T06-C59, C60); drop the `ping` table and `db/ping.*`; archive finished Paseo workspaces.

Open question for the human: edits to a registration change only todos generated afterwards (todos are snapshots), so changing a mission's repeat count does not change this week's tile. Leave as designed or add an "apply to this week" option.

## Environment (what exists right now)

| Thing | State |
|---|---|
| Main folder `C:\Users\User\Desktop\T06-plan-do-see` | `main`, `.env.local` points to `production`; DB scripts and DB tests REFUSE here; `npm run build` works |
| Worktree `C:\Users\User\.paseo\worktrees\1fzew51o\ui-shell` | UI agent's; branch `feat/register-catalog` (merged); `.env.local` has the `dev` address only, so DB tests fail there and UI tests work: `npx vitest run tests/ui-*.test.ts` |
| Worktree `...\1fzew51o\core-schema` | Implementer's; branch `feat/week-server` (merged); `.env.local` has `dev` and `test`; full `npm test` works here (289 tests at `d64949f`; switch it to the branch you want checked) |
| Worktrees `db-ping`, `core-schema-plan`, `review-ui-shell` | finished, can be archived |
| Paseo agents | The agents of 2026-11-26 and 27 (UI `3a7bf0f3-...`, Implementer `65420270-...`) are CLOSED and cannot be reused; create new agents with the profiles in `docs/agents/ROLES.md` in the existing workspaces (`wks_3256fb9c504da5f0` ui-shell, `wks_4c20089b9b84758d` core-schema); a new task starts with `git switch -c <branch> main` in the worktree; the agents see no conversation, so the prompt must be self-contained |
| Dev server | stopped (2026-11-27, at the human's request). To look at a screen locally start `npm run dev -- -p 3010` inside the `ui-shell` worktree (dev DB); a dev server never ends by itself, so stop it by its PID (`netstat -ano` then stop only that PID) when done |
| Neon branches | `production` (real), `dev` (development), `test` (tests reset it) |
| Browser checks | Aside CLI: `aside repl < file.js`; no state survives between calls, so each script starts with `listBrowserTabs()` and `attachBrowserTab(id)` (or `openTab(url)`); read pages with `snapshot(page)` |

## How work runs (learned the hard way)

- Delegate with a self-contained prompt (`docs/agents/HANDOFF.md`); workers do not see the conversation. Worker permission requests (human, 2026-11-30: 'let them do it, stop judging every time'): approve them without per-command review, and run the UI worker in the `auto` mode; the hard stops stay: no push or deploy by workers, nothing on the `production` database, no secrets, no deletion outside the worktree, no `taskkill /IM` style commands. Workers never edit docs.
- Verify every worker result yourself: read the diff, run the tests and the build, and for screens drive the real page with Aside on the `dev` DB. Put test data in `dev`, never in `production`.
- UI logic goes into pure functions under `lib/ui/` with tests (there are no DOM test tools). Server actions live next to the screens and return serializable results with generic Korean errors.
- Ask the human before merging to `main`, applying anything to `production`, or adding accounts, secrets or services. The human once said "decide the merge yourself" for W2; do not assume it carries over.
- The human's taste (updated 2026-11-30): minimal text, calm off-white base with pastel color points (per character), PC first and phone usable, stacked numbered cards, square boss images with a difficulty-colored frame; the task conditions are guidelines the human may break; useful extras are welcome; no AI for screenshot import for now.

## In flight

Running now (launched 2026-11-30, nothing merged yet):

| Chunk | Agent | Worktree and branch | State |
|---|---|---|---|
| A logic, scales, 90 limit, image lookup, edit lock | Implementer `206fae59-07d8-474c-a439-d21b87695d1f` | `core-schema`, `feat/summary-logic` (`aec28dc`, `6606213`) | returned and checked 2026-11-30 (332 tests, build; the edit lock removes `uncompletePlainTodo` and refuses undoing an earlier Seoul day); NOT merged |
| C2 tokens, font, cards, boss cells | UI `11f47c93-4b62-4cd2-8392-20fe1b5c44b3` (finished) | `ui-shell`, `feat/restyle-cards` (3 commits, last `ded20a3` and a fix commit on top) | returned and checked by the Orchestrator on 2026-11-30 (build, 166 UI tests, dev server HTML: cells, images and fonts are served); NOT merged, waiting for the human's look and OK |
| B character color column | Implementer `206fae59-...` (same agent) | `core-schema`, `feat/character-color` (`b335581`) | returned and checked 2026-11-30 (334 tests, build); the `color` column exists on the `dev` and `test` Neon branches only; merged into the local `feat/week-redesign`; `production` NOT touched: it needs the human's OK, the downloaded `/export` first, then `npm run db:apply:production` from the main folder with the change in it; NOT merged to `main` |
| C1 summary panel and chart | UI `11f47c93-...` (same agent) | `ui-shell`, `feat/week-redesign` (`96184f6`; = `feat/restyle-cards` + `feat/summary-logic` merged locally) | returned and checked 2026-11-30 (build, 163 UI tests, dev server renders the panel); plus C3 `62cda47` (color picker, removed controls); the human has looked at the home once; NOT merged |

Next in order: B character color column (Implementer, after A, `dev` only), C1 summary panel and chart (UI, after A is merged), then a Reviewer pass. The main folder holds commits `729827c` and `b3e840a` (docs, brief, images, fonts; not pushed). Earlier work, all merged to `main`:

| Task | Merge |
|---|---|
| Connection check page, schema, time helpers, characters, entries, plans, todos, runs, retro, improvement, export (chunks 1-9, `docs/plans/0001-core-schema.md`) | `ef09043` through the `feat/export` merge |
| UI shell `/preview` | `5761205` |
| W1a/W1b registrations server and screen | `e4b42f5` |
| W1c 12-boss limit, server and screen | `366b9ef` |
| W2a/W2b week server and screen (home page) | `48391d5` |
| W1d boss catalog picker, nav label, party label, no boss repeat count | `4a30514` |

Details: `docs/history/decision-log-2026-11.md`.

## Decision log

Short form (what + why). Full original entries with the checks that were run: `docs/history/decision-log-2026-11.md`.

**Process and tools**
- Loop mode with delegation (ADR 0002): the human throws a chunk, the Orchestrator vets, waits for an explicit OK, delegates, verifies, writes the docs. Done = task cards 1-5 and the checklist met plus a final Reviewer run with no open high or medium findings. Reviewer runs only when needed and by a different provider than the author (the human, 2026-11-27: not early, and few test agents).
- Workers never edit docs; approve their commands one by one; never kill processes by image name; `next dev` writes into AGENTS.md unless `next.config.mjs` sets `agentRules: false`. Workers use Aside only for public documentation. Real-browser checks by the Orchestrator run on the `dev` DB with fake data, removed afterwards.
- The human treats the task's pass criteria as guidelines and may break them; the Orchestrator still judges what is right and may reject ideas. Useful extras are welcome. A decision log line is written for every confirmed decision; hard-to-reverse ones also get an ADR.

**Product**
- The real data is the owner's weekly MapleStory boss routine (4 characters, a 5th in winter); the core stays domain-neutral. Goal: clear every weekly boss; suggestions (later) are advisory only, there is no "can I finish this week" forecast.
- Entry per (character, boss): clear minutes (at least 1), reward in meso, party size, doping names, memo; difficulty is part of the boss name. Account-level monthly entries (Dragon Island) have no character. Weekly reset Thursday 00:00 KST, monthly reset the 1st 00:00 KST (the retro needs the boundary).
- One plan per week; the character is a todo attribute. Plans are weekly, monthly or event (events have their own period and are never mixed). Recurring tasks are registrations; a non-repeating task is a todo inside an event. Deadlines are clean instants shown as "Wed 24:00".
- Hunting is one weekly todo with a target count (6 per week) that accumulates; one run record per todo per Seoul day, units SET not added (a double click cannot count twice). Boxes filled by earlier days are locked, today's are editable, one confirm sets today's units.
- The reward field holds the crystal price only; doping cost is not subtracted yet (revisit with the doping table). Net meso, doping catalog, today suggestion and the monthly coin forecast come later; the tool never chooses doping or simulates timers.
- Retro improvement: AI recap through the Anthropic API (ADR 0005), button only, key only in the server environment, AI never computes numbers; a manual improvement line always works; key not entered yet.
- Nexon Open API will NOT be used (slow, no static game data). The human provides game knowledge as user input. Boss images are on hold (files from the human). Screenshot import of the in-game scheduler: later, not with AI for now. Automatic clear-time measurement from a browser screen share: planned for later; maple-boss.com is not scraped.
- Boss catalog `data/boss-catalog.csv` (56 weekly and monthly rows, daily bosses dropped, short name 듄켈): prices and silver/gold cubes cross-checked with maple.ygh.kr, bronze (브에큐) with the namuwiki table; a cube count of 0 means the boss gives none (human, 2026-11-30). A catalog entry's reward = crystal price / party size (assumption).
- Registration rules: at most 12 weekly bosses per character (monthly bosses and missions not counted; numbers tunable in `lib/limits.ts`), unlimited missions, the account card holds missions only. An edit of a registration affects only todos generated afterwards (todos are snapshots).
- UI direction (superseded in part on 2026-11-30, see "Design redesign" below): minimal visible text, stacked numbered cards, dark and light themes, names toggle, PC first and phone usable (44 px targets). Top menu is `주간` and `수정`.

**Design redesign (2026-11-30, with the human; brief in `docs/design/week-redesign-brief.md`, sample in `docs/design/mockups/week-ab.html`, rules in `docs/design/apple-hig-for-web.md`)**
- Look: warm off-white base, soft cards, one pastel color per character (avatar, progress chip), minimal text. Reference the human likes: Streaks; white keyboards with pastel accent keys (Nuphy Air65 V3, Lofree Flow 2). Why: the human wants it "somewhat pretty"; minimal-text taste stays, strict black and white is dropped.
- Dark theme brighter (warm gray-brown, not near-black); done = tile border plus a small check, no color fill (human: the border-only look).
- Boss tile: the boss image becomes a square (no rounded colored box behind it); difficulty = the image frame color, no letter badge. Colors follow the in-game MAPLE SCHEDULER pills (human's screenshot): easy gray, normal blue, hard red, chaos charcoal with a light hairline, extreme dark maroon with a red hairline. Safety net: the two dark ones carry a hairline, name and difficulty stay in title and aria-label (HIG: not color alone). The in-game scheduler also shows a per-character weekly limit `2 / 12`, matching our 12-boss limit.
- Done state and color by period (human, 2026-11-30, sample v9): a done boss or mission is dimmed (about 45%, like the earlier-day hunting boxes) and gets a small round check badge, purple for weekly and gold for monthly; there is no box around a boss or mission any more, only the difficulty frame (missions: a neutral frame). The monthly boss (Black Mage) is the last cell of the character's boss row after a thin divider; the idea to fold it away was rejected (hidden state, no undo, layout jump). Account-level monthly items (Dragon Island) sit in the account card.
- Top of the week screen (human, 2026-11-30, from a second designer chat; sample v19, details in `docs/design/week-redesign-brief.md`): one panel. Left: a weekly and a monthly ring tile (completion ring, remaining expected time in the middle, `% 완료` under it, the schedule's confirmed income and cube counts (gold, silver, bronze) below; click selects the period). Right: a horizontal bar chart by character with a `수익 | 큐브 | 남은시간` switch: revenue and cubes are the CONFIRMED values of the schedule (they do not change when an item is checked): revenue left aligned on one absolute scale (`max(5, ceil(max / 5) * 5)` 억), cubes one bar per character split gold > silver > bronze in the cube colors (scale `max(50, ceil(max / 50) * 50)`); remaining time right aligned (bar = total expected minutes as a gray bar, the character color fills it from the left = done, scale `max(30, ceil(max / 30) * 30)` from the TOTAL). Revenue and cube bars are two layers too: gray = the confirmed value, color inside = what the checked items earned. All times in minutes only. The `계정` row is included. No `주간`/`월간` words in the rings, no icon legend, no per-character figures in the cards. This replaces the earlier bars, rings and legend versions (kept for reference as `docs/design/mockups/week-ab-v18.html`).
- Progress bar (human, 2026-11-30): split only per character into equal segments; inside a segment the color fills continuously (no per-item cells). Hunting boxes that are done are purple (earlier days a lighter purple), never gray. Phone layout gets a separate pass later (human).
- Income format (human, 2026-11-30): meso in 억 with 2 decimals, cut not rounded (a 1/3 party share is cut); crystal number column sized for about 100억 per character, bronze 3 digits, silver and gold 2 digits; the account total may reach 3 digits for cubes; item icons keep their aspect ratio and are shown at about 80% (human to judge the look). The hunting box UI is approved.
- Open question for the human: should boxes from earlier days stay locked? The lock (decision log 2026-11-26) came from "I only log on the day and never fill earlier days"; it is a design choice, not a technical limit, and a wrong tap on an old day cannot be fixed. Also the `분` chip (time a task took, feeds the retro) is hidden in the sample; decide minutes input with W3.
- Chaos frame: black is the main color with a thin yellow outer line (human: the yellow was too loud).
- Neutral cool-gray base (light `#f1f2f4`, dark `#2a2c30`); the warm beige was dropped because the human found it "too AI". No boss names under tiles (they stay in title and aria-label; the names toggle goes away). Item icons are shown at their native size (crystal 31x38, cubes 35x35), never stretched or fractionally scaled.
- The layout is fixed, only colors switch (human): no width or height may depend on a value that changes on click. The card-head totals are static with fixed number columns, the income and completion bars have fixed heights, the over-limit chip reserves its place, and checking a boss only dims it and shows the check. The hunting boxes, when filled, are solid purple with a white check.
- No size change on click: a boss cell keeps its size, done only dims it and shows the check badge; no scale; the press state is a slight brightness change.
- Images: `public/maple/boss-icons/` (25 px pixel PNGs, transparent, one per boss, `index.csv` with id,name,file and a BOM), matched to the catalog by boss name after stripping the difficulty word. Show at 50 px (2x) with `image-rendering: pixelated`. Keep them in the repository (349 KB).
- Totals (gross income, doping not subtracted): income and cubes are the CONFIRMED values of the period's schedule (what is registered, as if all were cleared; static), shown under the ring and per character in the chart; only completion and remaining expected time move when an item is checked. Under every boss: the crystal icon and its amount (price / party size, 2 decimals in 억) and the cubes it drops as plain small text; cubes that are 0 are not shown; no card around it. Monthly bosses count only in the monthly figures. The 90-crystal limit cuts the lowest shares from income and cubes only (not from time).
- Sale limit: at most 12 weekly bosses per character (existing) and 90 crystals across the account including the monthly Black Mage. Input beyond 90 is accepted; the calculation uses the top 90 by own share (price / party); only when over 90 a small `90↑` chip appears and the cut tiles get a dashed outline. No text on normal days. The limit is one named constant next to the 12-boss limit.
- Game facts from the human: the only monthly boss is the Black Mage; Dragon Island (드래곤 아일랜드, official name; never "용의 섬") is a monthly mission, not a boss, and has no crystal; a character never clears one boss at two difficulties in the same week.

**Stack and data**
- Next.js (React, TypeScript) on Vercel Hobby with GitHub auto-deploy (a push to `main` deploys), Neon Free Postgres, plain parameterized SQL, no ORM (ADR 0003). Driver `@neondatabase/serverless` over HTTP. Branches `production`, `dev`, `test`; DB scripts and DB tests refuse unless the markers in `.env.local` match.
- Data model in ADR 0004 and `docs/plans/0001-core-schema.md`: soft update and delete (new version row, old row `use_yn='N'`), run records unique per todo and Seoul day, done state and retro numbers derived on read (`todo_state` view, shared `TODO_SCOPE_PREDICATES`). Edits use an expected-version contract; lazy idempotent plan and todo generation on access. Seoul time uses a fixed +09:00 offset.
- Schema applied to `production` on 2026-11-27 with the human's OK (empty). Anyone with the link can read and write (task 6: login-free CRUD; access control comes in task 7), so only content that may be public goes in.

**Build history (all merged to `main`)**
- 2026-11-26: connection check page, chunks 1-8 (schema, time helpers, characters, entries, plans, todos, runs, retro, improvement), `/preview` UI shell after two review rounds.
- 2026-11-27: chunk 9 (`/export`, schema contract), W1 `/register`, W1c limits, W2 this-week screen as the home page (the connection check page and `/ping` removed), W1d catalog picker. Reviews found and fixed: sort order of new entries, stale edit after a conflict, rapid reorder races, tag rewriting on edit, plain-todo undo of an earlier day.
- Not verified yet: the light theme by eye, the 360 px layout of the week screen, whether Vercel reads `data/boss-catalog.csv` (falls back to the typed form), the stale-edit conflict and character rename on the screen.

## Parked / undecided

- Design redesign, waiting for the human (2026-11-30): a final look at sample v9 (`docs/design/mockups/week-ab.html` v9: thin completion bars plus stacked income bars in character colors, fixed totals in the card head, no boxes around bosses, a `피드백` button to click and tag what to change), then "반영해" to delegate: Implementer (totals, 90 limit, image lookup by name) and UI (restyle), in separate worktrees. The 10 icon-only bosses (발록 and others) are monthly or season bosses the human never clears: not added to the catalog (resolved).
- Human, 2026-11-30: in the crystal income (bar and ring) the EARNED amounts are packed one after another from the start, grouped per character, not placed inside a reserved section per character; the outermost ring (week or month completion) is thin (4 px) in both ring variants; the difficulty frame stays 3 px (a thinner try was reverted); the font chooser and the difficulty test legend are removed from the sample (Tmoney Round Wind is final).
- Card layout (human, 2026-11-30): the card has the character photo on the left with the name below, and the items laid out horizontally on the right; the card no longer shows income (it is in the ring legend). Character photos do not exist yet; the sample shows a square with the initial.
- Character color (human, 2026-11-30): a small color swatch next to the name opens a picker with ten pastel tones (no free color picker, no saturated palette); the color is the card's 2 px border and the character's dot and bars in the chart. The photo stays neutral because it will become the character's outfit image. OPEN: where to store it. Proposal: a nullable `color` text column on `game_character` (additive, idempotent, validated against the ten values) applied to `dev` first, `production` only with the human's OK; the sample keeps it in the browser only. Animation needs no server: it is a CSS transition; a local dev server run of the real screens comes after the restyle.
- Pastel (human, 2026-11-30: 'dull, I like pastel; it feels like a computer-science dashboard'): the sample now uses pastel tokens (lavender weekly, butter monthly, tinted base, pastel cubes, ten pastel character tones; dark text on pastel fills). The 'dashboard feel' (concentric rings plus an icon-and-number legend) is not solved by colors alone; options were put to the human (see the conversation); see the brief for the tokens.
- Expected time (human, 2026-11-30): the top summary now includes expected time. It uses the checklist's `expected_minutes` (already in the data), a hunting counter counts minutes per unit x target, done minutes = units done x minutes per unit; remaining time = total - done. Time is never measured play time. Open: where the per-unit minutes of a hunting counter come from in the real data (the sample assumes 5), and monthly items need expected minutes too.
- Chart details (human, 2026-11-30, sample v22): the time bar animates in two steps (the colored total grows from the right to the left, then the gray done part grows from its left end to the right); a non-zero bar is at least 14 px long so its end can be round; the cube bar is one continuous bar with straight boundaries between gold, silver and bronze; a sticky mini summary (two thin horizontal bars for the weekly and the monthly completion with the remaining minutes) appears at the top once the summary panel has scrolled away. DECIDED: in the time bar the color = done (like the rings).
- Decisions (human, 2026-11-30, after sample v22): (1) EDIT LOCK: checks and hunting boxes of the current Seoul day stay editable (unchecking within the same day is fine); at 00:00 KST the records of earlier days are locked; (2) the time bar: color = done filling a gray bar of the total; (3) a hunting run = 30 minutes, so a weekly counter of 6 = 180; (4) the `계정` row appears in the chart only in the monthly view (the account only holds the monthly mission Dragon Island); (5) revenue and cube bars: gray = confirmed by the schedule, color inside = earned; (6) the character color gets its own place: a nullable `color` column on `game_character` (additive, idempotent, validated against the ten tones, `dev` first, `production` only with the human's OK, ADR needed); (7) the license reading can wait (human: fine); (8) the phone layout of the sample is 'terrible' (human) and gets its own pass later.
- Edit lock applies to every kind of item (human, 2026-11-30): same Seoul day editable, from 00:00 KST earlier days are locked (hunting boxes, normal tiles, the monthly boss). The font files are the original Tmoney OTF files in `app/fonts/` (unmodified); the images moved to `public/maple/`.
- C2 return notes (2026-11-30): light `--dim` is `#6a6f78` instead of the brief's `#6c717a` because the latter is 4.45:1 on the page color (the contrast test wants 4.5); the home page now reads `data/boss-catalog.csv` and `public/maple/boss-icons/index.csv` on the server (the Orchestrator wrapped the reads in try/catch with empty fallbacks and added `outputFileTracingIncludes` to `next.config.mjs` so Vercel ships the files; to be confirmed after a deploy); the card color is a prop with a pastel default by position until chunk B stores it; `/preview` components keep their old look with the new tokens and font; unchecked: layout shift on click (the `분` chip appears under a done cell), the phone layout, the cumulative boss and hunting box editor still opens on click as before.
- C1 return notes (2026-11-30): the old text `남은 N개 · 시간` is gone (the `남은 것만` pill stays under the panel); the rings animate on first paint only (not when switching period or metric); the revenue and time legend dot uses the weekly lavender; `cutEntryIds` is matched against `todo.entry_id` (same string ids, covered by the logic tests, not yet seen with more than 90 crystals on screen); the duplicate helpers and the file reads of C2 were removed (the page now uses `meso`, `cubes`, `bossImageUrl` from `loadWeek`); unchecked: layout shift on click, 360 px, dark theme, the sticky observer.
- B return notes (2026-11-30): `lib/character-colors.ts` (`CHARACTER_COLORS`, the ten tones), `getCharacter` and `setCharacterColor` in `db/characters.ts`, `setCharacterColorAction` in `app/week/actions.ts`; the color is in the character reads, the week summary and `/export`; the picker UI is still to be built (UI worker, next chunk C3).
- C3 return (2026-11-30, `62cda47` on `feat/week-redesign`): the `남은 것만` pill and the `Aa` names toggle are removed at the human's request; the character color picker (swatch after the name, ten pastel tones, optimistic update, revert with a Korean error on failure) is in; the account card has no swatch. Checked by the Orchestrator: 162 UI tests, the dev server HTML has the swatches and neither removed control.
- Open requests from the human's first look at the new home (2026-11-30), waiting for decisions: (1) deleting or editing a registration leaves this week's todos unchanged (todos are snapshots), the human expected the deletion to show at once; recommended: apply to this period's not-yet-done todos, keep done records; (2) a character cannot be deleted at all (no function exists); recommended: archive (soft delete, needs one additive column), history and export stay; (3) save in batches: collect the changes locally and apply them with a `반영` button instead of one DB call per click, for the home checks, hunting boxes, minutes and for the registration page; conditions: keep the unsaved draft in the browser so a refresh does not lose it, warn before leaving, recompute the summary in the browser (the builder is a pure function), per-change errors from the server (the 00:00 KST lock); (4) redesign `/register` in the new design language with boss images, character cards and a `반영` bar (mockup first); (5) the bottom-left Next.js error badge of the dev server was not reproducible (no console or server error on a fresh load): ask which click raises it; the badge exists only in `npm run dev`.
- Corner radii (human, 2026-11-30): everything was too round next to the round font; cards 14 px, buttons, avatar and boxes 8 px, bars 3 px.
- Colors (human, 2026-11-30: 'too many colors'): the UI uses only gray, weekly purple and monthly gold. Characters have no colors (gray avatars); the per-character hues and the three cube hues are gone; difficulty frames, boss images and item icons keep their own colors because they are content.
- Font (human, 2026-11-30, ADR 0006): Tmoney Round Wind (weights 400 and 800), self-hosted original files with `next/font/local`, screen text only (no logo or service name). The app listed Pretendard but never loaded it. License texts are second-hand until read (see the license check item below). Sample v9 uses it as default.
- License check before going public or earning money (2026-11-30): (1) fonts: the human narrowed the choice to the Nexon MapleStory font and Tmoney RoundWind. Second-hand summaries (Sandoll Cloud pages) say both are free for individuals and companies, commercial use and web embedding allowed, no selling, no modified redistribution; Tmoney also forbids use as company or brand name, logo or slogan and wants the font used as distributed. The official texts were NOT read (Nexon page is script-only, Tmoney's rules PDF has no extractable Korean text). Use the original files from the official source, self-hosted, unmodified; ask Tmoney (contact on its CI page) or read its PDF by eye. (2) The bigger open question: `assets/` holds Nexon game images (boss, crystal, cube icons). Their terms for a public page and for earning money were not read; check Nexon's terms before making the site public beyond the owner or monetizing it.
- `lib/ui/mock.ts` still names the monthly mock item "용의 섬"; the official name is 드래곤 아일랜드 (fix when the UI is restyled).

- Doping table is missing: name, duration, meso price, coin cost (human, around 18:00); not needed before the core is built.
- Boss lists per character as text (names, clear minutes, party size, memo); photos cannot be read by workers.
- Auto clear-time: samples needed (waiting room, in-battle timer, clear screen for a few bosses; game resolution, window mode). OCR library choice needs an ADR.
- Whether a Maple boss routine counts as "game practice" for card 1 is the author's reading; ask the instructor if in doubt.
- The connection check page and `/ping` route are removed; still to remove: `db/ping.*` and the production `ping` table (4 rows, needs the human's OK).
- Character images and boss icons: on hold (the human). Placeholders stay for now.
- UI feedback from the human (2026-11-26); items 1-4 were applied in W2 (boxes, one-line tiles, mission row, minutes chip), kept here as the record:
  1. Cumulative tiles (hunting 6/6; decided: earlier days locked, today editable): today a click only adds one. Wanted: a row of boxes (e.g. six squares) that the user clicks to set the count, several at once, then confirms (확정). Backend fit: `completeTodo` SETS that day's units; boxes filled by earlier days are locked, today's boxes are editable, confirm sends units = clicked total minus units from other days (clamped at 0).
  2. A character's tiles (12 or more bosses) must stay on ONE line unless the screen is narrow: narrower tiles and a wider card on PC (the current max width of 960 px forces a wrap).
  3. Weekly content is not only bosses: 지하수로, 앵글러 컴퍼니 and similar missions also appear per character. They are ordinary weekly registrations (no difficulty word, so no badge); show them as a second tile row (mission) in the character card, mock data to include them; the human will list them with minutes.
  4. Where to enter the time a boss took: the preview has no such input yet; the data side exists (`completeTodo` and `setRunDetails` take minutes, started and ended). Proposal: tapping a single tile completes it at once; a small `분` chip shows the entered minutes and opens an inline number field; cumulative tiles open the box editor with confirm; one small details popover can also hold the miss reason.
- Nexon Open API (MapleStory KR), read from the official pages on 2026-11-27 (https://openapi.nexon.com/game/maplestory/?id=14 and ?id=57, /guide/request-api, /support/terms); nothing built, nothing decided:
  - Key: sign in with a NEXON ID, register an app, send the key in the header `x-nxopen-api-key`. Server `https://open.api.nexon.com`. Which characters a personal key can read is NOT stated on the pages read; test with the real key.
  - `GET /maplestory/v1/character/list`: `account_list` with ocid, character_name, world_name, character_class, character_level. `GET /maplestory/v1/id`: ocid from a character name. `GET /maplestory/v1/character/basic`: includes `character_class` and `character_image` (character look image URL).
  - `GET /maplestory/v1/scheduler/character-state` (per ocid): `boss_contents` (content_name, difficulty, cycle, list_order_no, registration_flag = registered in the in-game scheduler, complete_flag = cleared this period), `weekly_contents` and `daily_contents` (content_name, type, now_count, max_count, quest_state), `weekly_boss_clear_count` and `weekly_boss_clear_limit_count`.
  - NOT provided: crystal prices, clear minutes, party size, doping, boss icons. So reward, minutes, party size, memo and doping stay user input.
  - Terms: attribution text `Data based on NEXON Open API` inside the service; pulled data must be refreshed at least every 30 days; no use in advertising; no scraping outside the API; commercial use needs Nexon's written agreement; call limits may apply without notice (HTTP 429). The real response shapes (difficulty wording, character_image host) are unverified until a real call is made.
  - Complete endpoint map read on 2026-11-27: character (25 endpoints: list, basic, stat, equipment, skill and so on), union (4), guild (2), battle practice (4), personal history of starforce, potential and cubes (via `ouid`), scheduler (1), rankings (overall, union, guild, dojang, theseed, achievement; public), notices (notice, update, event, cashshop; public, event notices might carry event periods, fields unverified). No static game data: no boss list, item, monster, map, crystal price or doping endpoint.
- Doping: the Open API has no doping data. A doping catalog (name, duration, meso price, coin cost) is user input, only needed for net meso and the coin forecast; the human does not need to look the kinds up.

## Blockers and questions for the human

- No blocker. Questions are listed under "Next step".
- Clean-up options: archive the finished Paseo workspaces (`db-ping`, `core-schema-plan`, `review-ui-shell`), stop the dev server when not needed.

## Parked follow-ups

Things noticed but deliberately out of scope.

- `listEntries` and the week view order ties by version id; ordering by `root_id` would keep an entry's place even when sort orders tie (an edit creates a new version id). The append fix removes the common case.

## How to verify this page

```bash
git status
git log -10 --oneline
git worktree list
```
