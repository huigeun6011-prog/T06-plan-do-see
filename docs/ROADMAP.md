# Roadmap

Priorities, not tasks. Detailed work lives in `docs/plans/`. Chunk numbers refer to section 8 of `docs/plans/0001-core-schema.md`; W-numbers are the screen steps. Current state and the suggested order: `docs/STATUS.md`.

## Now

The weekly retro UI is ready on `feat/weekly-retro-ui`. Integration and production schema application require the owner's approval. The daily retro (D6) is the next daily-plan chunk.

## Next (in this order, the human may reorder)

**Task 6 completion order (agreed with the human 2026-12-02; real production data already meets C78-C80: 3 plans, 58 todos, 52 run records, 4 characters; actual minutes are still empty).** Do it one chunk at a time, each after the human's OK, then freeze the no-login version at its own URL before task 7 (login would break T06-C01 for the task 6 submission):
1. Show C08 in the daily planner: revise a confirmed minute budget and show the original plan from the same panel (ADR 0012).
2. Use the daily planner for finding and ordering work: narrow remaining bosses by character and pin required picks (C18), recommend a combination within the time budget (C19), and display the execution order including first or last pins (C20). The character picker demonstrates narrowing and selection without text entry. Acceptance as search depends on the assessment.
3. The local daily plan records actual minutes through the timer or the minutes field. The weekly retro supplies the automatic block reasons (C23-C26).
4. Integrate the weekly retro (C28-C33, C83). It shows counts, time and their evidence. The chosen improvement is an adjustment to a boss's registered time that appears with the following week (ADR 0011).
5. Final sweep (script string input, secrets, private window, refresh keeps data, double click), submission texts (C59, C60), final Reviewer run.
6. Freeze task 6 at a login-free URL, then start task 7.
The owner confirmed that the daily plan runs alongside the weekly plan before task 6 is frozen. See `docs/plans/0003-daily-plan-and-doping.md`.

Screens are wired to the real data one at a time: the UI profile builds the screen, the Implementer adds the server code, a Reviewer of the other provider reviews big screen diffs.

- [x] Apply the 24-color CHECK to `production` (2026-12-02).
- [x] W3 timer and minutes input in the daily execution panel on local `main` (C23-C25). R1 supplies automatic reasons (C26).
- [ ] Integrate W4 weekly retro UI from `feat/weekly-retro-ui`: counts with evidence, week navigation and the time adjustment question. Per-character and per-tag grouped summaries remain available on the server.
- [x] Daily planner boss lookup, execution order and revised plan history (C18, C20, C08, ADR 0012) implemented and verified on `feat/today-plan-replanning`. Release awaits approval.
- [ ] Month calendar of completions (agreed, waiting for the go; one query per month, additive index on `run_record(run_date)`)
- [ ] W5 event plans: create, missions, own retro
- [ ] Doping catalog (on hold, human decision 2026-12-01: the free-text field stays for now; the Planner's design is kept in STATUS; the human gives rules and the item table), then net meso, "today" suggestion and the monthly coin forecast
- [ ] Phone layout pass: the desktop screens are finished, so make the edit mode, the floating editor, drag and drop (long press) and the import usable on a phone
- [ ] Chunk 11 AI recap (ADR 0005): needs the API key in the server environment; built with a fake model first

## Finish

- [ ] The human enters real plans (T06-C78 to C81)
- [ ] Final sweep: XSS and secrets (T06-C57, C58), private-window check (T06-C01), refresh keeps data, double-click complete leaves one record
- [ ] Final Reviewer run (`AGENTS.md` section 4, Done); no open high or medium findings
- [ ] Submission text: four-line check method (T06-C59), AI-and-my-judgment lines (T06-C60)
- [ ] Remove `db/ping.*` and drop the production `ping` table (the human's OK first); archive the finished Paseo workspaces

## Later

- [x] (closed 2026-12-02) weekly 30-minute hunting tracking: the human just turns the timer off for it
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
