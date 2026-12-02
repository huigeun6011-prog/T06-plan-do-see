# Roadmap

Priorities, not tasks. Detailed work lives in `docs/plans/`. Chunk numbers refer to section 8 of `docs/plans/0001-core-schema.md`; W-numbers are the screen steps. Current state and the suggested order: `docs/STATUS.md`.

## Now

Nothing is in flight (2026-12-02). The human picks the next item from "Next".

## Next (in this order, the human may reorder)

**Task 6 completion order (agreed with the human 2026-12-02; real production data already meets C78-C80: 3 plans, 58 todos, 52 run records, 4 characters; actual minutes are still empty).** Do it one chunk at a time, each after the human's OK, then freeze the no-login version at its own URL before task 7 (login would break T06-C01 for the task 6 submission):
1. Plan header on the home (`period`, success criterion, priority, expected minutes; the DB columns exist), editing of success criterion and priority in the edit mode, and `이전 버전 보기` for plan and registration history (C04-C08). The calendar is NOT the plan history: it shows completion records.
2. Cube chips as filter (who gives which cube) plus a search box (C18, C19); sort choice `보스 순` / `내 순서` with the active rule shown and a tie-breaker (game order, then registration order) (C20).
3. Actual minutes and block reason when completing (optionally a small `시작` timer that stores start, end and actual minutes) (C23-C26). No separate boss-timer program is needed.
4. Retro screen: counts, delays, blocks, expected vs actual minutes, click a number to reach its evidence records (the month calendar can be that evidence view), one improvement line that becomes a todo of the next plan (C28-C33, C83).
5. Final sweep (script string input, secrets, private window, refresh keeps data, double click), submission texts (C59, C60), final Reviewer run.
6. Freeze task 6 at a login-free URL, then start task 7.
Open design question (human, 2026-12-02): daily plans instead of or on top of the weekly plan (`오늘 뭐 해야지` -> `오늘 뭐 했다` -> next day...). See STATUS "Parked / undecided"; it changes chunks 1, 3 and 4 and needs a Planner design first.

Screens are wired to the real data one at a time: the UI profile builds the screen, the Implementer adds the server code, a Reviewer of the other provider reviews big screen diffs.

- [ ] Apply the 24-color CHECK to `production` (the human's OK and a fresh `/export` first; needs a production `.env.local` in the main folder)
- [ ] W3 minutes input, miss reason (200 characters) on a todo (task card 3: C23-C26)
- [ ] W4 retro screen: numbers with drill-down, history, per-character and per-tag view, improvement line, note for ended plans without a retro on the home page (server side exists: `db/retro.ts`, `db/improvement.ts`; cards 4: C28-C33, C83)
- [ ] Search, filter and sort of todos with the sort rule shown (C18-C20); plan view and edit with history (C04-C08)
- [ ] Month calendar of completions (agreed, waiting for the go; one query per month, additive index on `run_record(run_date)`)
- [ ] W5 event plans: create, missions, own retro
- [ ] Doping catalog (on hold, human decision 2026-12-01: the free-text field stays for now; the Planner's design is kept in STATUS; the human gives rules and the item table), then net meso, "today" suggestion and the monthly coin forecast
- [ ] Phone layout pass: the desktop screens are finished, so make the edit mode, the floating editor, drag and drop (long press) and the import usable on a phone
- [ ] Tell completed and not completed apart more clearly (human, 2026-12-01; the details are to be decided with the human, for example the look of done cells or a done/open grouping)
- [ ] Chunk 11 AI recap (ADR 0005): needs the API key in the server environment; built with a fake model first

## Finish

- [ ] The human enters real plans (T06-C78 to C81)
- [ ] Final sweep: XSS and secrets (T06-C57, C58), private-window check (T06-C01), refresh keeps data, double-click complete leaves one record
- [ ] Final Reviewer run (`AGENTS.md` section 4, Done); no open high or medium findings
- [ ] Submission text: four-line check method (T06-C59), AI-and-my-judgment lines (T06-C60)
- [ ] Remove `db/ping.*` and drop the production `ping` table (the human's OK first); archive the finished Paseo workspaces

## Later

- [ ] Open question (human, 2026-12-01): track a weekly 30-minute hunting block (`사냥`) as its own thing? Decide with the human before building
- [ ] Automatic clear-time measurement from a browser screen share (about one week; samples first, then a spike, then a full build; OCR choice gets an ADR)
- [ ] Optional: apply a registration edit to this week's todos too (today an edit affects only todos generated afterwards)

## Done

- [x] One screen with view and edit modes, browser draft with one `반영`, floating one-line editor, drag and drop reorder, leave-edit dialog, specific server messages (2026-11-30 to 2026-12-01, deployed)
- [x] Project bootstrapped from template; loop mode (ADR 0002); ROLES.md aligned
- [x] Task text saved as `docs/TASK.md`
- [x] Stack settled and deployed: Next.js on Vercel with GitHub auto-deploy, Neon Postgres (ADR 0003)
- [x] Data model and AI recap decided (ADR 0004, ADR 0005, plan 0001)
- [x] Chunks 1-9: schema, time helpers, characters and versioned registrations, plans and idempotent generation, todos, run records, retro numbers, improvement todo, export and schema contract
- [x] UI shell on `/preview` with mock data (two review rounds)
- [x] Schema applied to `production` (empty)
- [x] W1 registrations screen on real data (`/register`), W1c limits (12 weekly bosses per character, account level missions only), W1d boss catalog picker
- [x] W2 this-week screen on real data as the home page, with the no-login notice
- [x] Scheduler screenshot import (QHD only), edit mode, client-side mode switch, 24 character colors, cheap week load, crawler hints (2026-12-01)
