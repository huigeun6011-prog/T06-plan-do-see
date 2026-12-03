import type { Change } from "../lib/changes";
import { validateClearMinutes, validateDate, validateId, ValidationError } from "../lib/validate";
import type { SqlClient } from "./client";
import { CURRENT_WEEKLY_BOSS_SQL } from "./entry-limits";
import { getRetro, refreshWeeklyReasons, type Retro } from "./retro";
import { RETRO_TEXT } from "../lib/ui/retro-text";

type DecisionChange = Extract<Change, { op: "retro.decide" }>["changes"][number];
export type WeekRetroDecision = {
  decidedAt: string;
  changes: (DecisionChange & { previousMinutes: number | null; title: string })[];
};

export type WeekRetroStatus = "late" | "early" | "on-time" | "untimed" | "undone";
export type PreviousBossResult = {
  status: WeekRetroStatus;
  actualMinutes: number | null;
  diffMinutes: number | null;
};

export type WeekRetroTodo = {
  todoId: string;
  entryId: string | null;
  characterId: string | null;
  characterName: string | null;
  characterColor: string | null;
  title: string;
  isBoss: boolean;
  targetCount: number;
  expectedMinutes: number | null;
  actualMinutes: number | null;
  diffMinutes: number | null;
  status: WeekRetroStatus;
  registeredMinutes: number | null;
  actualMinutesPerUnit: number | null;
  registrationDiffMinutes: number | null;
  missReason: string | null;
  runReasons: string[];
  canUpdateRegistration: boolean;
  done: boolean;
  late: boolean;
  blocked: boolean;
  previous: PreviousBossResult | null;
};

// The old home card reads this field until the overlay replaces it.
export type WeekRetroCandidate = WeekRetroTodo & { entryId: string; characterId: string };
export type WeekRetroRow = WeekRetroCandidate & { suggestedMinutes: number | null };
export type WeekRetroChips = { all: number; done: number; late: number; blocked: number; time: number };
export type WeeklyRetro = Retro & {
  rows: WeekRetroRow[];
  allRows: WeekRetroTodo[];
  chips: WeekRetroChips;
  previous: { planId: string; chips: WeekRetroChips } | null;
  decision: WeekRetroDecision | null;
};
export type LatestClosedWeekRetro = { planId: string; undecided: boolean };

// Shared by detail, pending lookup and decision validation. Times belong to completed runs in this Seoul week.
const BOSS_SQL = `t.entry_id IS NOT NULL AND t.character_id IS NOT NULL AND
  ('boss' = ANY(t.tags) OR NOT ('mission' = ANY(t.tags)))`;
const RUN_SUMMARY_SQL = `JOIN LATERAL (
  SELECT sum(r.actual_minutes) AS actual, COALESCE(sum(r.units), 0) AS done_units,
    COALESCE(sum(r.units) FILTER (WHERE r.actual_minutes IS NOT NULL), 0) AS timed_units,
    COALESCE(array_agg(DISTINCT r.miss_reason ORDER BY r.miss_reason)
      FILTER (WHERE r.miss_reason IS NOT NULL), ARRAY[]::text[]) AS reasons
  FROM run_record r
  WHERE r.todo_id = t.id AND r.use_yn = 'Y' AND r.done
    AND r.run_date >= (p.starts_at AT TIME ZONE 'Asia/Seoul')::date
    AND r.run_date < (p.ends_at AT TIME ZONE 'Asia/Seoul')::date
) r ON true`;
const TIMED_CLEAR_SQL = "r.done_units >= t.target_count AND r.timed_units = r.done_units";
const COMPARABLE_SQL = `(${TIMED_CLEAR_SQL} AND t.expected_minutes IS NOT NULL)`;
const ACTUAL_PER_UNIT_SQL = "round(r.actual::numeric / NULLIF(r.timed_units, 0))::int";
// Judge a past run against its snapshot, but offer changes against the active registration.
// For a retired boss, keep its snapshot comparison available to the legacy pending card.
const REGISTERED_PER_UNIT_SQL = "CASE WHEN e.id IS NOT NULL THEN e.clear_minutes ELSE round(t.expected_minutes::numeric / t.target_count)::int END";
const REGISTRATION_DIFF_SQL = `(${ACTUAL_PER_UNIT_SQL} - (${REGISTERED_PER_UNIT_SQL}))`;
const HAS_DIFF_SQL = `(${TIMED_CLEAR_SQL} AND abs(${REGISTRATION_DIFF_SQL}) >= 1)`;
const CURRENT_BOSS_MATCH_SQL = `e.root_id = t.entry_id AND e.title = t.title AND e.character_id = t.character_id
  AND ${CURRENT_WEEKLY_BOSS_SQL}`;

type RetroTodoRecord = Omit<WeekRetroTodo, "actualMinutes" | "diffMinutes" | "status" | "previous"> & {
  planId: string;
  actualMinutes: string | null;
  diffMinutes: string | null;
  completed: boolean;
  totalActualMinutes: number;
};

function presentTodo(record: RetroTodoRecord): WeekRetroTodo {
  const { planId: _planId, completed, totalActualMinutes: _total, actualMinutes, diffMinutes, ...row } = record;
  const diff = diffMinutes === null ? null : Number(diffMinutes);
  return {
    ...row, actualMinutes: actualMinutes === null ? null : Number(actualMinutes), diffMinutes: diff,
    status: !completed ? "undone" : diff === null ? "untimed" : diff > 0 ? "late" : diff < 0 ? "early" : "on-time",
    previous: null,
  };
}

function countChips(rows: readonly RetroTodoRecord[]): WeekRetroChips {
  const chips = { all: rows.length, done: 0, late: 0, blocked: 0, time: 0 };
  for (const row of rows) {
    chips.done += Number(row.done);
    chips.late += Number(row.late);
    chips.blocked += Number(row.blocked);
    chips.time += row.totalActualMinutes - (row.expectedMinutes ?? 0);
  }
  return chips;
}

// Match an exact historical title (including difficulty) for the same character ID.
// An entry can be re-registered under a new ID without becoming a different boss.
const bossKey = (row: WeekRetroTodo) => JSON.stringify([row.characterId, row.title]);

export async function getWeeklyRetro(sql: SqlClient, planId: string, now: Date): Promise<WeeklyRetro | null> {
  const retro = await getRetro(sql, planId, now);
  if (!retro || retro.plan.period_kind !== "weekly") return null;
  const [header] = await sql`
    SELECT original.retro_decision, previous.root_id AS previous_id
    FROM plan p JOIN plan original ON original.id = p.root_id
    LEFT JOIN LATERAL (
      SELECT root_id FROM plan
      WHERE use_yn = 'Y' AND period_kind = 'weekly' AND starts_at < p.starts_at
      ORDER BY starts_at DESC, id DESC LIMIT 1
    ) previous ON true
    WHERE p.root_id = ${planId} AND p.use_yn = 'Y' AND p.period_kind = 'weekly'
  `;
  if (!header) return null;
  const previousId = header.previous_id as string | null;
  if (previousId !== null) await refreshWeeklyReasons(sql, previousId, now);
  // The overlay marks delayed clears as late and unfinished rows with a reason as blocked.
  // Keep the generic retro counters for the existing standalone page.
  const records = await sql.query(`
    SELECT p.root_id AS "planId", t.id AS "todoId", t.entry_id AS "entryId",
      t.character_id AS "characterId", c.name AS "characterName", c.color AS "characterColor",
      (${BOSS_SQL}) AS "isBoss", t.title, t.target_count AS "targetCount",
      t.expected_minutes AS "expectedMinutes", r.actual AS "actualMinutes",
      CASE WHEN ${COMPARABLE_SQL} THEN r.actual - t.expected_minutes END AS "diffMinutes",
      r.done_units >= t.target_count AS completed,
      ${REGISTERED_PER_UNIT_SQL} AS "registeredMinutes",
      ${ACTUAL_PER_UNIT_SQL} AS "actualMinutesPerUnit",
      CASE WHEN ${TIMED_CLEAR_SQL} THEN ${REGISTRATION_DIFF_SQL} END AS "registrationDiffMinutes",
      t.miss_reason AS "missReason", r.reasons AS "runReasons",
      (e.id IS NOT NULL AND active_owner.id IS NOT NULL AND COALESCE(${HAS_DIFF_SQL}, false))
        AS "canUpdateRegistration",
      t.is_done AS done, COALESCE(${COMPARABLE_SQL} AND r.actual > t.expected_minutes, false) AS late,
      (NOT t.is_done AND t.blocked) AS blocked, t.actual_minutes AS "totalActualMinutes"
    FROM plan p JOIN todo_state t ON t.plan_id = p.root_id
    LEFT JOIN game_character c ON c.id = t.character_id
    LEFT JOIN entry e ON ${CURRENT_BOSS_MATCH_SQL} AND ${BOSS_SQL}
    LEFT JOIN game_character active_owner ON active_owner.id = e.character_id AND active_owner.use_yn = 'Y'
    ${RUN_SUMMARY_SQL}
    WHERE p.root_id IN ($1, $2) AND p.use_yn = 'Y' AND p.period_kind = 'weekly'
    ORDER BY c.sort_order, t.character_id, t.id
  `, [planId, previousId]) as RetroTodoRecord[];

  const current = records.filter((row) => row.planId === planId);
  const prior = records.filter((row) => row.planId === previousId);
  const priorBosses = new Map<string, PreviousBossResult>();
  for (const record of prior) {
    if (!record.isBoss) continue;
    const row = presentTodo(record);
    const key = bossKey(row);
    if (!priorBosses.has(key)) {
      const { status, actualMinutes, diffMinutes } = row;
      priorBosses.set(key, { status, actualMinutes, diffMinutes });
    }
  }
  const allRows = current.map((record) => {
    const row = presentTodo(record);
    return row.isBoss ? { ...row, previous: priorBosses.get(bossKey(row)) ?? null } : row;
  });
  const rows = allRows.flatMap((row): WeekRetroRow[] =>
    row.isBoss && row.entryId !== null && row.characterId !== null
      ? [{ ...row, entryId: row.entryId, characterId: row.characterId, suggestedMinutes: row.actualMinutesPerUnit }]
      : []);
  return {
    ...retro, rows, allRows, chips: countChips(current),
    previous: previousId === null ? null : { planId: previousId, chips: countChips(prior) },
    decision: header.retro_decision as WeekRetroDecision | null,
  };
}

async function findClosedWeekRetro(
  sql: SqlClient, now: Date, onlyPendingWithDifference: boolean,
): Promise<LatestClosedWeekRetro | null> {
  const instant = validateDate(now, "now");
  const pendingFilter = onlyPendingWithDifference ? `
    AND original.retro_decision IS NULL AND EXISTS (
      SELECT 1 FROM todo t
      LEFT JOIN entry e ON ${CURRENT_BOSS_MATCH_SQL}
      ${RUN_SUMMARY_SQL}
      WHERE t.plan_id = p.root_id AND t.use_yn = 'Y' AND ${BOSS_SQL} AND ${HAS_DIFF_SQL}
    )
  ` : "";
  const [row] = await sql.query(`
    SELECT p.root_id AS "planId", original.retro_decision IS NULL AS undecided
    FROM plan p JOIN plan original ON original.id = p.root_id
    WHERE p.use_yn = 'Y' AND p.period_kind = 'weekly' AND p.ends_at <= $1
    ${pendingFilter}
    ORDER BY p.ends_at DESC, p.id DESC
    LIMIT 1
  `, [instant]);
  return (row ?? null) as LatestClosedWeekRetro | null;
}

export function getLatestClosedWeekRetro(sql: SqlClient, now: Date): Promise<LatestClosedWeekRetro | null> {
  return findClosedWeekRetro(sql, now, false);
}

export async function getPendingWeekRetro(sql: SqlClient, now: Date): Promise<WeeklyRetro | null> {
  const pending = await findClosedWeekRetro(sql, now, true);
  const retro = pending ? await getWeeklyRetro(sql, pending.planId, now) : null;
  return retro && !retro.decision && retro.rows.some((todo) => todo.registrationDiffMinutes !== null && Math.abs(todo.registrationDiffMinutes) >= 1)
    ? retro : null;
}

// Decisions are stored on the source root and can be shown on its immediately following weekly plan.
export async function getWeekRetroImprovement(sql: SqlClient, nextPlanId: string): Promise<WeekRetroDecision | null> {
  const root = validateId(nextPlanId, "plan_id");
  const [row] = await sql`
    SELECT original.retro_decision FROM plan next
    JOIN plan source ON source.ends_at = next.starts_at AND source.period_kind = 'weekly' AND source.use_yn = 'Y'
    JOIN plan original ON original.id = source.root_id
    WHERE next.root_id = ${root} AND next.use_yn = 'Y' AND next.period_kind = 'weekly'
  `;
  return (row?.retro_decision ?? null) as WeekRetroDecision | null;
}

export async function decideWeekRetro(sql: SqlClient, planId: string, changes: DecisionChange[], now: Date): Promise<boolean> {
  const root = validateId(planId, "plan_id", RETRO_TEXT.closedPlan);
  const instant = validateDate(now, "now");
  if (!Array.isArray(changes)) throw new ValidationError("changes", RETRO_TEXT.invalidChanges);
  const seen = new Set<string>();
  const requested = changes.map((change) => {
    const entryId = validateId(change?.entryId, "entry_id", RETRO_TEXT.invalidEntry);
    if (seen.has(entryId)) throw new ValidationError("entry_id", RETRO_TEXT.duplicateEntry);
    seen.add(entryId);
    return { entryId, minutes: validateClearMinutes(change?.minutes) };
  });

  // Lock the original plan row first. The next statement observes the winning decision after a concurrent click.
  const [, [result]] = await sql.transaction((tx) => [
    tx`SELECT id FROM plan WHERE id = ${root} FOR UPDATE`,
    tx`
      WITH source AS (
        SELECT p.*, original.retro_decision AS saved_decision
        FROM plan p JOIN plan original ON original.id = p.root_id
        WHERE p.root_id = ${root} AND p.use_yn = 'Y' AND p.period_kind = 'weekly' AND p.ends_at <= ${instant}
      ), selected AS MATERIALIZED (
        SELECT e.id, e.root_id, e.clear_minutes, t.title, wanted.minutes
        FROM source p JOIN todo t ON t.plan_id = p.root_id AND t.use_yn = 'Y'
        JOIN jsonb_to_recordset(${JSON.stringify(requested)}::jsonb) AS wanted("entryId" bigint, minutes int)
          ON wanted."entryId" = t.entry_id
        JOIN entry e ON ${tx.unsafe(CURRENT_BOSS_MATCH_SQL)}
        JOIN game_character c ON c.id = e.character_id AND c.use_yn = 'Y'
        ${tx.unsafe(RUN_SUMMARY_SQL)}
        WHERE p.saved_decision IS NULL AND ${tx.unsafe(BOSS_SQL)} AND ${tx.unsafe(HAS_DIFF_SQL)}
        ORDER BY e.id FOR UPDATE OF e
      ), marked AS (
        UPDATE plan p SET retro_decision = jsonb_build_object(
          'decidedAt', ${instant.toISOString()}::text,
          'changes', COALESCE((SELECT jsonb_agg(jsonb_build_object(
            'entryId', root_id::text, 'title', title, 'previousMinutes', clear_minutes, 'minutes', minutes
          ) ORDER BY root_id) FROM selected), '[]'::jsonb)
        )
        WHERE p.id = ${root} AND p.retro_decision IS NULL AND EXISTS (SELECT 1 FROM source)
          AND (SELECT count(*) FROM selected) = ${requested.length}
        RETURNING id
      ), retired AS (
        UPDATE entry e SET use_yn = 'N'
        FROM selected s, marked WHERE e.id = s.id AND s.clear_minutes IS DISTINCT FROM s.minutes
        RETURNING e.id, s.minutes
      )
      SELECT EXISTS (SELECT 1 FROM source) AS eligible,
        EXISTS (SELECT 1 FROM source WHERE saved_decision IS NOT NULL) AS decided,
        EXISTS (SELECT 1 FROM marked) AS changed,
        set_config('pds.retro_entries', COALESCE((SELECT jsonb_agg(retired)::text FROM retired), '[]'), true)
    `,
    tx`
      INSERT INTO entry (root_id, character_id, title, period_kind, clear_minutes,
                         reward_meso, party_size, doping, memo, target_count, tags, sort_order)
      SELECT e.root_id, e.character_id, e.title, e.period_kind, picked.minutes,
        e.reward_meso, e.party_size, e.doping, e.memo, e.target_count, e.tags, e.sort_order
      FROM jsonb_to_recordset(current_setting('pds.retro_entries')::jsonb) AS picked(id bigint, minutes int)
      JOIN entry e ON e.id = picked.id
    `,
    tx`
      SELECT t.id FROM todo t
      JOIN plan p ON p.root_id = t.plan_id AND p.use_yn = 'Y' AND p.period_kind = 'weekly'
      JOIN entry old ON old.root_id = t.entry_id
      JOIN jsonb_to_recordset(current_setting('pds.retro_entries')::jsonb) AS picked(id bigint, minutes int)
        ON picked.id = old.id
      WHERE p.starts_at <= ${instant} AND p.ends_at > ${instant} AND t.use_yn = 'Y'
      ORDER BY t.id FOR UPDATE OF t
    `,
    tx`
      UPDATE todo t SET expected_minutes = e.clear_minutes * t.target_count, entry_version_id = e.id
      FROM plan p, entry e JOIN entry old ON old.root_id = e.root_id
      JOIN jsonb_to_recordset(current_setting('pds.retro_entries')::jsonb) AS picked(id bigint, minutes int)
        ON picked.id = old.id
      WHERE t.plan_id = p.root_id AND p.use_yn = 'Y' AND p.period_kind = 'weekly'
        AND p.starts_at <= ${instant} AND p.ends_at > ${instant}
        AND t.entry_id = e.root_id AND e.use_yn = 'Y' AND t.use_yn = 'Y'
        AND NOT EXISTS (SELECT 1 FROM run_record r WHERE r.todo_id = t.id AND r.use_yn = 'Y')
    `,
  ], { isolationLevel: "ReadCommitted" });

  if (!result.eligible) throw new ValidationError("plan_id", RETRO_TEXT.closedPlan);
  if (!result.changed && !result.decided) {
    throw new ValidationError("entry_id", RETRO_TEXT.ineligibleEntry);
  }
  return result.changed === true;
}
