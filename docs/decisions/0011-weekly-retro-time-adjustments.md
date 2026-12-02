# 0011 — Weekly retro reasons and boss time adjustments

- **Status:** Accepted on 2026-12-02

## Context

The owner wants the weekly retro to explain what happened and help correct the registered time for a boss. Manual reason entry adds work during a run. A time change must remain a deliberate choice and preserve the completed week's record.

## Decision

- Save `지연 +N분` for a timed weekly run that exceeds its expected time. When an ended week is read, record `미완료` on its incomplete todos with an empty reason. Preserve existing typed reasons.
- Show every saved week in `/retro` and link each total to the rows that support it. Show the expected and actual time for comparable boss runs.
- After the Thursday 00:00 Seoul reset, offer the most recent undecided finished week with a timed difference on the home screen. Keep each registered time by default. The owner can accept the suggested average, adjust it, or skip the question.
- Record one decision on the original weekly plan and version only the selected registrations. Save the decision and the registration changes in the same transaction. Update this week's matching todo only when it has no run record. Display the improvement on the following week's retro.

## Consequences

- The daily execution panel keeps its timer and actual-minutes input. The server still supports reasons stored by older clients and drafts.
- The additive schema adds `plan.retro_decision`, `run_record.miss_reason` and `run_record.miss_reason_auto` and updates the weekly reason trigger and `todo_state` view. The production schema step requires a fresh export and the owner's approval.
