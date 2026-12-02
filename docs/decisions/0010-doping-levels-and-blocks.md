# 0010 — Doping levels, 30-minute blocks and the day planner's rules

- **Status:** accepted for the first version (human decisions of 2026-12-02; the assumptions A2-A4 of plan 0003 run on their defaults and are tunable constants)
- **Date:** 2026-12-02

## Context

The owner wants to know which bosses to do first when only N minutes are available today, without wasting doping, and to keep track of which bosses use 챔피언의 가호 (a monthly coin budget). Doping is many items with different durations; in practice he works with three nested levels: 쌀먹 (little or no doping, the default), 콜렉터 (adds 챔피언의 가호 and 콜렉터의 영약, called 진심도핑) and 풀도핑 (everything, expensive, not used for every boss). Prices are ignored.

## Decision

1. Every boss entry has a doping level: 쌀먹, 콜렉터 or 풀도핑. It is stored in the existing `entry.doping` text column (no schema change); the old value `base` and any legacy text MEAN 쌀먹; there is no 'none' level. The human maps the doping items to levels and durations in `data/doping-items.csv` (name, icon, level, duration_minutes, note; `안함` marks items he does not use; duplicates such as the blue/red variants are folded into one item).
2. 풀도핑 and 콜렉터 work as 30-minute blocks (long items last 30, longer ones are treated as 30); short items inside a level (콜렉터의 영약 8 minutes, 세이람의 영약 15) are re-drunk and are NOT counted as waste. A block belongs to one character. A block hosts bosses of its level and of all lower levels. 쌀먹 bosses need nothing and are done with whatever is still active, so they are best placed in gaps (fewer re-drinks).
3. The recommendation maximises meso within N minutes over all characters, then prefers fewer minutes, fewer 풀도핑 blocks and fewer blocks; a started block must be filled to at least 80 percent (24 of 30 minutes), a boss run must fit inside one block, a block holds at least one run of its own top level; counter missions only fill leftover time. Exact search per character (about 13 undone bosses at most), then a knapsack over characters. The numbers live in ONE named constant object (`DAY_PLAN` in `lib/limits.ts`).
4. The result is a timeline (segments with the doping state, the bosses and the drink steps derived from the item table); the human may pick his own set, which is arranged the same way and shows a warning when a block is under-filled.
5. Only 챔피언의 가호 costs the champion coin (about 1,200 per 30-minute block); the coin forecast is recorded but NOT built (human, 2026-12-02).

## Alternatives considered

- A doping catalog with prices and a price-minimising optimiser: the human does not want prices.
- Free-text doping names: cannot drive a planner.
- Item-level windows (each item its own timer) as the scoring unit: more data entry for no gain; items only drive the drink steps.
- Greedy by meso per minute: leaves blocks half filled, the exact search is cheap at this size.

## Consequences

- A 쌀먹/콜렉터/풀도핑 chip replaces the free-text doping input; the cell shows the 챔피언의 가호 icon (콜렉터) or that plus the MVP icon (풀도핑).
- The planner needs the item table at run time (read on the server like the boss catalog; `next.config.mjs` `outputFileTracingIncludes` must ship the CSV).
- Wrong rule choices make a plan look wrong; the constants and the own-pick path contain that. Revisit A2-A4 after the human has used the recommendation for a while.

## Amendment 2026-12-02 (transition time)

Between bosses of one sequence a transition of `DAY_PLAN.TRANSITION_MINUTES` (1) is added: n bosses give n-1 transition minutes, none after the last. The fit into a 30-minute block uses the registered minutes only (10+20 and 13+17 still fit one block); the plan shows minutes plus transition (31). The transition minutes are slack the retro accepts for the whole sequence (four bosses planned in 30 minutes may take 33). A boss measured by start/stop excludes the transition, so a boss that differs from its registration by one whole minute or more is a retro item when slower and a registration-update suggestion when faster.
