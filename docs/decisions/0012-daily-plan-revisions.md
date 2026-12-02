# 0012 — Revise today's plan and retain its history

- **Status:** Accepted 2026-12-02
- **Amends:** [0009 — Daily plan](0009-daily-plan.md)

## Decision

The owner can revise a confirmed daily plan when the available time changes. A revision plans work that remains and keeps the original and later saved plans available from the daily panel. Each saved version retains its budget, picks and execution order. Completion and timing still belong to the underlying weekly or monthly todo, so revising the daily plan leaves its run records intact.

The existing minute-only recommendation remains available. To find a specific remaining boss, the owner can narrow candidates by character and pin a boss as required. A pin can reserve the beginning or end of the execution order. The plan shows its order with numbered cards. Use existing cards, icons and numbers for these controls.

## Consequences

Daily planning now provides the evidence for C08. The first saved plan remains visible even after the owner changes the available time. The requirement to keep the original expected and actual values separate still applies to each version.

The plan's stable root identifies the day across revisions. Each version has its own pick rows. Existing daily picks retain their original relationship because the first version's ID is its root ID. The server compares the expected version before replacing the active plan in one transaction. The schema change adds nullable fields for segment order, pin position and item kind. Remaining items shared by both revisions retain their pick reasons.

When a pin is present, automatic recommendation treats the remaining units of a multi-count boss as a group so the stored sequence can retain one position per todo. Manual selection can still schedule part of an optional boss's remaining units. Transition time remains visible as slack under the existing budget rule.

## 2026-12-03 amendment

A new plan visits each selected character once. Keep that character's work together even when a different order could yield more reward. First and last pins remain in force where their order fits a single visit for every character. When manually selected work makes the order impossible, show the conflict and keep the previous plan. Recommendations may exclude optional work to preserve a compatible order. The server checks character continuity using the stored todo's character, and earlier revisions retain their recorded order.
