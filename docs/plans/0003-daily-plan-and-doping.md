# 0003 — Daily plan, `오늘 N분`, doping timeline

- **Status:** Accepted as the design (2026-12-02): route chosen, A1 answered, A2-A5 on their defaults, A6 done in the table; ADR 0009 and 0010 record the decisions. Chunks D0 and D2 are done; D1 (`feat/day-planner`) and D3 (`feat/day-plan-server`) are in flight.
- **Date:** 2026-12-02
- **Author:** Planner, saved by the Orchestrator
- **Related decisions:** STATUS decision log 2026-12-02 (daily plan), `data/doping-items.csv`

# Daily plan (`오늘 N분`) — design

I did not write a plan file; the plan is this message, as asked. Everything here is read from the repo. Nothing was run or built.

**Assumptions to confirm** are marked **A1–A6** and collected in section 8.

## 1. Domain model

**In plain terms:**
- A daily plan is a plan row of kind `daily` for one Seoul day. It stores N, whether the pick was `recommended` or `own`, and the confirm time (the row's `created_at`, taken from the server clock).
- It owns *picks*. A pick is (weekly todo, planned checks), plus a few snapshots: title, minutes, doping level, order, block, and `units_before`.
- `units_before` is how many units of that todo were already done today at confirm. Without it a counter (hunting) cannot be split into "before the plan" and "after the plan".
- Completion stays only on the weekly todo and its run record. So rings, `todo_state` and `buildWeekSummary` never double count.

**Option comparison:**

| | (a) plan kind `daily` + `plan_pick` | (b) separate `day_plan` tables | (c) copy todos per day |
|---|---|---|---|
| New objects | 1 table, 3 nullable plan columns, wider CHECK | 2 tables | none, but todo copies |
| `plan_one_per_period` | covers `daily` with no index change, giving exactly one plan per Seoul day | untouched, needs its own unique index | breaks "one plan" meaning |
| `todo_state`, `week-summary` | unchanged | unchanged | double counts, **rejected** |
| Retro | `getRetro` and `listRetroHistory` need `<> 'daily'` guards; new `getDayRetro` | only new functions | – |
| Export, contract | add `plan_pick`, 3 plan columns, enum `daily`; filter the retro array | add 2 tables | – |
| C04–C07 and C33 | work as they are: `plan.priority`, `success_criteria` and `expected_minutes` exist, and `todo.source_plan_id → plan(id)` works for the improvement line | the improvement FK would need a new column | – |

**Recommendation: (a).** Its deciding advantage is that the C33 improvement mechanism (`saveImprovement`, `todo_one_improvement`, `getImprovement`, `listPlansNeedingRetro`) works unchanged. The cost is four one-line guards.

**Daily plan header values (C04–C07):**
- `title` is `12/3 일간`.
- `priority` is 2.
- `success_criteria` is generated: `계획한 k개 완료`.
- `expected_minutes` is the sum of the picks' planned minutes.
- The period is the Seoul midnight to the next midnight.

**Immutability:**
- No update function exists for picks, and `editPlan` rejects `daily` (tested).
- The only mutable column is `plan_pick.miss_reason`. It is a retro annotation, not plan content.
- I recommend no DB trigger for now.

**C08, said honestly:**
- A daily plan is not editable by design, so C08 is met on the weekly plan.
- The weekly plan header (title, priority, success criterion, expected minutes) is editable through the existing `editPlan`. The old version is kept and shown with `getPlanHistory`. That screen is the separate agreed chunk P.
- Registrations are versioned too.
- A strict reading of C08 for the daily plan itself fails on purpose.

**Doping on the entry (decision 4):**
- `entry.doping` holds one of `base | 쌀먹 | 콜렉터 | 풀도핑`. This needs no schema change.
- Legacy free text stays in production untouched. Read as a level it counts as `base`, and the editor shows no chip selected.
- **Pitfall:** `inputFields` and `entry.edit` merge saved fields. A new "must be one of 4 values" check must accept an unchanged legacy text, or an unrelated edit of such an entry will fail.
- Planning treats `base` and `쌀먹` the same (**A1**).

## 2. SQL and production migration

**Additive and idempotent.** Add to `db/schema.sql`:

```sql
ALTER TABLE plan DROP CONSTRAINT IF EXISTS plan_period_kind_check;   -- auto name; Implementer verifies on dev via pg_constraint
ALTER TABLE plan ADD CONSTRAINT plan_period_kind_check CHECK (period_kind IN ('weekly','monthly','event','daily'));
ALTER TABLE plan ADD COLUMN IF NOT EXISTS budget_minutes int CHECK (budget_minutes BETWEEN 1 AND 1440);
ALTER TABLE plan ADD COLUMN IF NOT EXISTS pick_source text CHECK (pick_source IN ('recommended','own'));
ALTER TABLE plan DROP CONSTRAINT IF EXISTS plan_daily_fields;
ALTER TABLE plan ADD CONSTRAINT plan_daily_fields
  CHECK (period_kind <> 'daily' OR (budget_minutes IS NOT NULL AND pick_source IS NOT NULL));

CREATE TABLE IF NOT EXISTS plan_pick (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  plan_id        bigint NOT NULL REFERENCES plan(id),         -- ROOT id, same convention as todo.plan_id
  todo_id        bigint NOT NULL REFERENCES todo(id),
  position       int  NOT NULL CHECK (position >= 1),
  block_no       int,                                         -- NULL = free run (no doping block)
  block_level    smallint CHECK (block_level IN (2,3)),       -- 2 = 콜렉터, 3 = 풀도핑
  planned_units  int  NOT NULL CHECK (planned_units >= 1),
  units_before   int  NOT NULL DEFAULT 0 CHECK (units_before >= 0),
  planned_minutes int NOT NULL CHECK (planned_minutes >= 0),  -- snapshot: units x minutes per unit
  doping         text NOT NULL DEFAULT 'base',
  title          text NOT NULL CHECK (title <> ''),
  character_id   bigint REFERENCES game_character(id),
  miss_reason    text CHECK (miss_reason IS NULL OR (miss_reason <> '' AND char_length(miss_reason) <= 200)),
  created_at     timestamptz NOT NULL DEFAULT now(),
  UNIQUE (plan_id, todo_id), UNIQUE (plan_id, position)
);
CREATE INDEX IF NOT EXISTS plan_pick_todo_idx ON plan_pick (todo_id);
```

I did not add a `timeline` jsonb column. The timeline is derived on read from picks, position, `block_no`, the doping table and the rule constants, like all other derived data in this repo. The drink steps are guidance and may change if the table is edited. The picks and N do not.

**Confirm exactly once (double click):**
- One statement, like `ensurePeriodPlan`:
  - `INSERT INTO plan (kind 'daily', starts_at = Seoul midnight, …) … WHERE NOT EXISTS … ON CONFLICT (period_kind, starts_at) WHERE use_yn='Y' AND period_kind<>'event' DO NOTHING RETURNING *`.
  - The picks come from `jsonb_to_recordset($picks)` joined to `todo_state`, inside the same statement and reading from `new_plan`. A losing racer inserts nothing.
- It returns `{ plan }` for the first call and `{ alreadyConfirmed: true, plan }` for the second, with the stored values. The screen then shows the stored plan, not the clicked one.
- The server checks each pick: the todo is current, active, undone, `planned_units ≤ remaining`, and the character is active.
- The server takes `planned_minutes`, `doping` and `title` from the todo and entry, not from the client.
- It writes `units_before` from today's run record.
- Test: two parallel `confirmDayPlan` calls leave one plan row and k pick rows.

**Production steps, in order:**
1. The human gives the OK and downloads a fresh `/export`.
2. Apply to `dev` and `test`, then run the full suite. This includes the contract test and the CHECK name verification.
3. The Orchestrator reads production read-only (as on 12-02) and confirms 3 plans, that the new columns don't exist yet, and that the 3 existing rows satisfy the wider CHECK. It is a superset, so they do.
4. From the main folder, with `NEON_BRANCH=production` in `.env.local`, run `npm run db:apply:production`. No data is written.
5. Re-read: columns exist, plan count still 3.
6. Only then merge and push (the human's OK), which deploys.

Rollback while `plan_pick` is empty is `DROP TABLE plan_pick`. The old code ignores the new columns.

**Client-only:**
- N, and the recommendation itself (pure function in the browser from already loaded week data plus the doping table).
- The pre-confirm selection.
- Running timers and typed minutes (in the draft, in `localStorage`).
- Rendering and simulating the timeline.
- Nothing about the doping table is in the DB: `data/doping-items.csv` is read on the server like the boss catalog. `next.config.mjs` `outputFileTracingIncludes` must include it, or Vercel will not ship it.

**Tunable numbers: one named place.** Add `DAY_PLAN` to `lib/limits.ts`, next to the 12-boss and 90-crystal limits:

```ts
export const DAY_PLAN = {
  BLOCK_MINUTES: 30,        // length of a 콜렉터 / 풀도핑 block
  MIN_BLOCK_FILL: 0.8,      // a started block must hold at least this share of runs (A2)
  UNKNOWN_ITEM_MINUTES: 30, // item with a blank duration (not 안함)
  SWITCH_MINUTES: 0,        // time to change character
  MAX_RECOMMEND_RUNS: 13,   // per character; above this the planner falls back to greedy
};
```

Short re-drink lengths (8 and 15) are not constants; they come from the table's `duration_minutes`.

## 3. Recommendation algorithm

**Inputs** (pure `lib/day-planner.ts`):
- Per undone todo, a run `{todoId, characterId, unitMinutes, units, mesoPerUnit, level}`.
  - `level` is 0 to 3: base/쌀먹 = 0 or 1, 콜렉터 = 2, 풀도핑 = 3.
  - Meso is `bossRewards` price / party. Entries cut by the 90-crystal limit count 0.
  - Missions are `level 0`, meso 0, `units = target − done_n`.
- The doping items and N.

**Rules assumed:**
- A boss run must fit entirely inside one block, so no straddling (**A3**).
- A block has at most 30 minutes of runs and one character.
- A block contains at least one run of its own top level (otherwise a lower block would do), and can host runs of its level and below.
- A block is valid only if its runs add up to at least 24 of 30 minutes (`MIN_BLOCK_FILL` 0.8, **A2**).
- Runs of level ≤ 1 need no block. They are free, or fill block slack.
- Block time counts only run minutes (no idle).
- One unit boss ⇒ units = 1. A boss with `target_count > 1` expands into separate runs of the same todo, up to 3 (assumption).

> Superseded for the recommendation on 2026-12-03 (ADR 0010, amendment 'fills doping blocks first'): blocks are opened by doping level and filled with the most minutes first; meso is a late tie-break. The list below is the old objective.

**Objective, in order:**
1. Maximise total meso with Σ minutes ≤ N.
2. Fewer minutes.
3. Fewer 풀도핑 blocks, then fewer blocks.
4. Stable order by character order and todo id.

Re-drinks are free and never scored. Zero-meso runs (missions, cut bosses) are not in the optimisation. They fill leftover minutes after it (see edge cases).

**Search: exact and cheap.**
1. **Per character** (n ≤ 13 bosses): over bitmasks, precompute minutes `M`, meso `V` and `feasibleBlock[mask]`. Then `g[mask]` says whether the mask can be partitioned into feasible blocks plus free low runs. This is submask DP on the lowest set bit, about 3^13 / 2 ≈ 0.8M steps per character, about 4M for 5 characters.
   - Keep the best `(minutes → meso, mask)` frontier per character.
   - For the chosen mask, recover the partition (tie: fewest 풀도핑 blocks, then fewest blocks).
2. **Across characters:** grouped knapsack on minutes 0..N (N ≤ 1440). About 5 × 1440 × 600 ≈ 4M steps. This is milliseconds to well under a second in the browser. A character with more than 13 runs falls back to greedy by meso per minute.

**Re-drink derivation from the table:**
- An item is used only if its level is set and not `안함`. The `안함` rows are 아기 용의 이유식 and 북극 친구들.
- A run of level ℓ ≥ 2 requires every item with level index ≤ ℓ (쌀먹 = 1, 콜렉터 = 2, 풀도핑 = 3). So a 콜렉터 block also needs 세이람 and the other 쌀먹 items.
- A run of level ≤ 1 requires nothing and uses whatever is still active.
- Effective duration:
  - Items at 콜렉터 or 풀도핑 with a duration ≥ 30 are treated as exactly 30, which covers 40-minute items.
  - 쌀먹 items keep their durations (120 for 전설의 영웅 비약).
  - A blank duration on an item that is not `안함` means `UNKNOWN_ITEM_MINUTES`.
  - 영웅의 메아리 is "very long": the human should enter 1440 there. If it is blank it falls back to 30 and is re-drunk every block.
- **Simulation per character stretch**, start with nothing active, for each run `[s,e)` in order and each required item with expiry τ and duration d:
  - If τ < s, drink at s.
  - While the coverage point is < e, drink again at the coverage point.
  - Record the minute of each drink.
- **Order inside a block:** brute force over permutations for ≤ 7 runs. Pick the order with the fewest drink events. Ties: the first run is a top-level run, then the 쌀먹 runs, then the remaining high runs by level.
  - Here is a case where the gap helps. Runs H10, L8, H12 with a short item of 8 minutes: H, L, H needs 4 drinks, but H, H, L needs 3.
  - A bigger block (12+) falls back to level-descending order.
- **Segment order:** characters by their highest block level, then by meso. Within a character: blocks by level, then free runs. This avoids needless character switches.

**Worked example 1 — the 60-minute day.** Fake numbers, meso in 억, θ = 0.8 (a block must hold ≥ 24 minutes), N = 60.

| id | char | level | min | meso |
|---|---|---|---|---|
| 가1 | 가 | 풀도핑 | 15 | 4.9 |
| 가2 | 가 | 풀도핑 | 10 | 6.0 |
| 가3 | 가 | 콜렉터 | 5 | 1.3 |
| 가4 | 가 | 풀도핑 | 20 | 3.0 |
| 나1 | 나 | 콜렉터 | 10 | 2.0 |
| 나2 | 나 | 쌀먹 | 5 | 0.4 |
| 나3 | 나 | 콜렉터 | 15 | 3.2 |

- **Result: 17.8억 in 60 minutes.**
  - Block 가 is {가1, 가2, 가3}: 30/30 minutes, 12.2억.
  - Block 나 is {나1, 나2, 나3}: 30/30 minutes, 5.6억.
- **Rejected alternatives:**
  - {가2, 가4} + 나: 14.6억.
  - {가4, 가3}: 25 minutes, 4.3억, and it wastes 가3.
  - Single runs: 가1 alone is 15/30 and invalid.
- **Timeline:**

| min | segment | doping steps |
|---|---|---|
| 0–30 | 가 풀도핑: 가1 (0–15), 가2 (15–25), 가3 (25–30) | at 0 all items; 콜렉터의 영약 at 8, 16, 24; 세이람의 영약 at 15 |
| 30–60 | 나 콜렉터: 나1 (30–40), 나2 (40–45, nothing), 나3 (45–60) | at 30 가호 + 영약 + 세이람 + the 쌀먹 30-minute items; 영약 at 38; **40–45 no drinking**; at 45 세이람; 영약 at 46 and 54; 가호 stays on |

This reproduces the human's example. Block fill is shown as `30/30`.

**Worked example 2 — same data, other N:**

| N | best plan | note |
|---|---|---|
| 25 | {가1, 가2}, 풀도핑 block, 25/30 (83%) | 10.9억 |
| 20 | no block can reach 24 minutes; 나2 only (5 minutes, 0.4억) plus 15 minutes of leftover hunting | the screen can say `25분부터 풀도핑 가능` |
| 3 | empty | message `가장 짧은 보스 5분` |

**Edge cases:**

| Case | Behaviour |
|---|---|
| N too small | empty plan with the shortest run named |
| Nothing needs doping | plain knapsack by meso, one free segment per character, no drink steps |
| Boss longer than 30 minutes (level ≥ 2) | its own chain of k = ceil(m/30) blocks; capacity 30k; fill m/30k ≥ θ, or fillers placed after it; only one such boss per group; items re-drunk at each 30 |
| Items without duration | `UNKNOWN_ITEM_MINUTES`; items without a level are skipped and flagged in the data check |
| Counter missions (hunting) | leftover filler only: after the optimum, spend remaining minutes `floor(R/unit)` units, fewest remaining first; never inside blocks (only bosses carry doping) |
| Plan made mid-day | only undone todos with remaining units; today's earlier completions are untouched and become "not planned" in the retro |
| Own pick | `arrange()` runs the same simulation. Per character: sort highs by level then minutes, first-fit into 30-minute bins, lows fill slack. No fill constraint; the block fill shows under 80% as a warning |
| Mage and red duplicates, 무기 제련 vs 대영웅의 비약 | all rows are shown. The human marks the unused variant `안함` (A6) |

**Not modelled:** buffs still on at the time of planning, buffs that carry across characters (none by rule), and switch time (the constant is 0).

## 4. Confirm and execution flow

**Confirm is an immediate server action, not a draft `Change`.**
- It is a one-shot immutable event. A stale draft restored from `localStorage` must not be able to replay it.
- The confirm button is disabled while the draft has unapplied changes, so `units_before` and "done before the confirm" are real.

**New ops in `lib/changes.ts`:**

```ts
| { op: "run.times"; todoId: string; runDate: string; startedAt: string | null; endedAt: string | null }
| { op: "pick.miss"; planId: string; todoId: string; reason: string | null }   // plan_pick.miss_reason, <= 200 chars
| { op: "todo.miss"; todoId: string; reason: string | null }                    // weekly C31 (W3), uses setMissReason
```

Existing ops are reused: `todo.done`, `todo.units`, `todo.minutes`.

**Timers (manual first version):**
- `▶` stores `startedAt = new Date().toISOString()` in the draft only. A run record does not exist before the done check.
- `■` stores `endedAt` and marks done in the draft. Minutes can be typed instead.
- `toChanges` emits `todo.done`, then `run.times`, then `todo.minutes` for the same todo.
- Server `run.times`:
  - requires `runDate` = today (existing `runDate()` lock);
  - needs a run record to exist, otherwise "완료와 함께 기록하세요";
  - rejects `ended < started` (the DB CHECK `run_record_check` already guards this, plus an app message);
  - rejects `endedAt` more than 2 minutes after the server's `now`, or `startedAt` more than 24 hours before it. The message names a clock problem.
  - If `actual_minutes IS NULL` it derives `max(0, round((ended − started) / 60000))`. A typed value always wins.
- `dropStaleTodos` should also drop stale timers of earlier days.
- Block reasons: `pick.miss` for the day (not-done picks only in the UI). `todo.miss` is the weekly input from W3. They are independent. The day retro shows the reason next to the run record as evidence for C26.
- Today's picks are shown by the same `반영` bar, so there is one apply path.

## 5. Daily retro

**Pick done** means the todo has a done run record on the plan's Seoul day with `units − units_before ≥ planned_units`. A partly done counter shows `2/3` and counts as not done.

**Three groups:**
1. **Planned and done.**
2. **Planned and not done.**
3. **Done but not planned.** Done run records of that day for todos that are not picks (this includes everything done before the confirm), plus any excess over planned units.

**Totals** (`getDayRetro`, shape of `RetroTotals`):

| C | Definition for a day |
|---|---|
| C28 | `count(picks)` |
| C29 | picks done (above) |
| C30 | not done and `plan.ends_at <= as_of`. Done picks are never counted twice. During the day this is 0 |
| C31 | picks with `miss_reason` |
| C32 | expected = Σ `planned_minutes`; actual = Σ `actual_minutes` of the day's run records of those picks; diff = actual − expected; no picks ⇒ all 0 |
| extra | group 3 count and minutes, shown separately |

- The existing `getRetro` and `listRetroHistory` must exclude or reject daily plans. Otherwise they report all zeros (a bug).
- **Drill-down (C83):** every tile is a link to an evidence list, `?show=all|done|late|blocked|extra`. Rows show the boss image, planned vs actual minutes, start–end, the block reason and a link to the weekly cell. `DRILL` can be reused.
- **Improvement line (C33):**
  - `saveImprovement` gets a `daily` branch whose target is `ensurePeriodPlan(sql, 'weekly', new Date(source.ends_at), 'current')`. That is the weekly plan that contains tomorrow, so it is correct on Wednesday night too.
  - It becomes an ordinary todo (character NULL, minutes 0, `source_plan_id` = the day's root; `todo_one_improvement` keeps exactly one per day).
  - Day mode shows the newest undone improvement todo pinned and pre-selected as a pick (zero minutes, no doping). The human can untick it. Its completion check lives on the day screen, because a todo without a character has no home cell.
  - The next day's retro then shows whether the improvement was done.
- **Limit:** a counter's `actual_minutes` for the day includes any time before the confirm. The retro states it.

## 6. UI proposal

**Entry points**
- The `보기 | 수정` switch gets a third mode `day` (icon only), which is a third value of `Mode` in `lib/ui/mode.ts`. It uses the same `HomeScreen`, draft and apply bar and has no server render.
- The `회고` page is `/retro`, reached from an icon next to the switch.

**Day mode, no plan yet**
- Top row: a clock icon, a minute stepper, chips `30 60 90 120`, and an icon button `추천`.
- Under it is the timeline, a vertical list of segments. The left gutter shows minute marks. Each segment is a card with:
  - the character's color band;
  - doping-icon chips for the start drinks (reuse `public/maple/doping-icons/`);
  - the boss images (50 px) with their minutes;
  - a thin rail with small re-drink icons at their minutes;
  - the fill as `30/30`.
- Below it is the normal character cards grid in `pickMode`:
  - A tap toggles a pick instead of done. Picked cells get a ring in the character color and a number badge (top-left, because top-right belongs to the done badge and edit marks).
  - A counter increments its planned units by tap.
  - The recommendation is just a pre-selection. Any change recomputes the timeline with `arrange()` and switches the source to `own`. The same screen serves both flows.
  - The `확정` button (black primary) is a single click. It disables itself and then shows the stored plan, including `alreadyConfirmed`.

**After the confirm**
- The timeline stays on top as the execution list. Each row has `▶ ■`, a minutes field, a check and (if not done) a reason field.
- The cells keep their number badges in the home view as well.

**Home with no plan**
- Unchanged except the quiet clock chip that leads to day mode.
- With a plan the chip reads `오늘 90분 · 5/7`.

**Retro `/retro`**
- A `일 | 주` segmented control. Rows show date, `5/7`, and `예상 90 → 실제 104`.
- The detail shows the three groups (✓, ○, +) with boss rows, the totals tiles as links, and the one-line input `내일 계획에 넣기`.

**Entry editor:** the free-text `도핑` field becomes three small chips `쌀먹 · 콜렉터 · 풀도핑`. Tapping the selected chip clears it to `base`. A legacy text shows no chip selected.

**Text rules:** minimal visible text. Item and boss names are rendered as text only (XSS C57).

## 7. Slicing — confirm one by one

| # | Chunk | Worker | Tests | Useful alone |
|---|---|---|---|---|
| D0 | Docs: ADR 0009 (daily plan: kind `daily` + `plan_pick`, immutability, retro groups, execution capture) and ADR 0010 (doping levels, block rules, planner objective, constants). `PROJECT.md` non-goal line "choosing doping, simulating doping timers" becomes "the plan lists the drinks; no live buff timers". Convert `data/doping-items.csv` from cp949 to UTF-8 | Orchestrator | – | yes |
| D2 | Doping level chips in the editor; validation of 4 values with legacy tolerance; `loadWeek` passes the level; no schema change | Implementer + UI | validate, draft normalization, legacy text edit | **yes** (records the levels now) |
| D1 | `lib/doping.ts` (parse, levels, durations) + `DAY_PLAN` + `lib/day-planner.ts` (`recommend`, `arrange`, `simulate`) | Implementer | the two worked examples, nothing needs doping, long boss, blank durations, ties, 13-run speed, plan made mid-day | infrastructure only |
| D3 | Schema, `periodFor('daily')`, `confirmDayPlan`, `getDayPlan`, daily guards in `editPlan`, `getRetro`, `listRetroHistory`, export, contract, test updates; production step afterwards | Implementer (parallel to D1) | DB: double confirm, immutability, kind guards, contract | infrastructure |
| D4 | Day mode: N, recommendation, pick mode, confirm, badges, timeline | UI | pure helpers for badges and order | **yes**: the plan can be made |
| D5 | Execution: `run.times`, `pick.miss`, timers, typed minutes (this is the agreed W3 minutes and block-reason input) | Implementer + UI | times validation, clock skew, derive minutes | yes |
| D6 | `getDayRetro`, groups, drill-down, `/retro` day tab, improvement flow | Implementer + UI | three groups, counters with `units_before`, C28–C32, improvement link | yes |
| W4 | Weekly retro screen with drill-down and improvement (server side exists). The daily tab shares its components | UI | – | yes |
| P | Plan header edit with history for the weekly plan (C04–C08) | UI | existing `editPlan` tests | yes |
| F | Cube-chip filter, search, `보스 순 / 내 순서` sort with tie-breaker (C18–C20), as a pure function the pick grid can reuse | UI + Implementer | sort ties | yes |
| Z | Final sweep: C01 in a private window, refresh keeps data, double-click complete leaves one record, double-click confirm leaves one plan, XSS strings in titles, reasons and the improvement line, secrets. Then the final Reviewer run | Orchestrator, Reviewer | – | – |

**Suggested order:** D0, D2, then D1 and D3 in parallel (separate worktrees), D4, D5, D6. W4, P and F are independent and can go at any time. The weekly retro (W4) is a quick win for C28–C33 if the human wants it early.

**Risks:**
- The CHECK constraint name must be verified on dev first.
- The immutability is only app-level.
- Wrong model assumptions (fill, straddling) make a plan look wrong. The constants and the own-pick path contain that.
- A CSV encoding or Vercel tracing mistake on `doping-items.csv`.
- `PlanKind` widening will break type checks in several places, which `npm run build` will show.
- Forgetting a contract or export update fails the contract test.
- One more parallel read in `loadWeek` (the home must not get a third round trip).
- The recommendation runs on the browser's main thread, which is fine at 13 runs.

**ADRs:** 0009 and 0010 as above.

**Reviewer focus:**
- Data loss or duplication: confirm double click, immutability.
- Wrong aggregates: `units_before` and the three groups.
- XSS in timeline text.
- The core flow plan → todo → run → retro staying unblocked.

## 8. Open questions (defaults in brackets)

- **A1.** (ANSWERED by the human, 2026-12-02) Every boss has a doping level and the default is 쌀먹; `base` MEANS 쌀먹; there is no level 'none'. A 쌀먹 boss still needs nothing in the planner (it uses whatever is active).
- **A2.** How full must a started block be (θ)? *[80%, 24 of 30 minutes; a lower value gives more block plans, 100% almost never fits]*
- **A3.** Must a boss run fit entirely inside one block, with no straddling? *[yes]*
- **A4.** The recommendation includes hunting missions only as leftover filler. *[yes]*
- **A5.** The improvement line lands as a pinned, pre-selected, removable pick in the next day's plan, not forced. *[yes]*
- **A6.** For duplicate rows (블루/레드, 무기 제련 vs 대영웅의 비약), does the human mark the unused one `안함`? Also enter 1440 for 영웅의 메아리. *[yes]*

**Not done or not checked:** `lib/catalog.ts` was not read to see whether its parser handles quoted CSV fields. The notes contain commas, so reuse it or write a small reader (a decision for D1). I did not read `app/week/WeekView.tsx`, `lib/ui/draft.ts`, `lib/ui/mode.ts` or the contract's `aggregates` section, so the exact touch points in D2 and D4 are assumed, not verified. I did not run the algorithm: the examples were hand-computed, and the two re-drink timelines (the shifted 영약 and 세이람 minutes) deserve a unit test before anyone trusts them. **Main risk:** the block-fill threshold and the no-straddling rule come from my reading of your description, and a wrong guess there makes the recommendation look wrong while the code stays correct.