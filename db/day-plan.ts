import type { SqlClient } from "./client";
import { serializePlan, type Plan, type PlanRow } from "./plans";
import { parseDeadlineInput, periodFor, todaySeoul } from "../lib/time";
import { validateDate, validateId, validateMissReason, validateRunDate, ValidationError } from "../lib/validate";

export type DayPlanSource = "recommended" | "own";
export type DayPlan = Plan & {
  period_kind: "daily";
  budget_minutes: number;
  pick_source: DayPlanSource;
};

export type DayPlanPickInput = {
  todoId: string;
  position: number;
  plannedUnits: number;
  blockNo?: number | null;
  blockLevel?: 2 | 3 | null;
};

export type ConfirmDayPlanInput = {
  budgetMinutes: number;
  pickSource: DayPlanSource;
  picks: DayPlanPickInput[];
};

export type ConfirmDayPlanResult = { plan: DayPlan; alreadyConfirmed?: true };

type DayPlanPickRow = {
  id: string;
  plan_id: string;
  todo_id: string;
  position: number;
  block_no: number | null;
  block_level: 2 | 3 | null;
  planned_units: number;
  units_before: number;
  planned_minutes: number;
  doping: string;
  title: string;
  character_id: string | null;
  miss_reason: string | null;
  created_at: Date;
  entry_id: string | null;
  tags: string[];
  done_n: number | null;
  target_count: number | null;
  units_today: number;
};

export type DayPlanPick = Omit<DayPlanPickRow, "created_at"> & { created_at: string };
export type DayPlanDetail = { plan: DayPlan; picks: DayPlanPick[] };

type DayPlanRow = PlanRow & Pick<DayPlan, "period_kind" | "budget_minutes" | "pick_source">;

const MAX_SQL_INT = 2147483647;

function positiveInteger(value: unknown, field: string, max = MAX_SQL_INT): number {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= max) return value;
  throw new ValidationError(field, `Use an integer from 1 to ${max}.`);
}

function serializeDayPlan(row: DayPlanRow): DayPlan {
  return serializePlan(row) as DayPlan;
}

async function readDayPlan(sql: SqlClient, startsAt: Date): Promise<DayPlan | null> {
  const [row] = await sql`
    SELECT * FROM plan WHERE period_kind = 'daily' AND starts_at = ${startsAt} AND use_yn = 'Y'
  ` as DayPlanRow[];
  return row ? serializeDayPlan(row) : null;
}

export async function confirmDayPlan(
  sql: SqlClient, input: ConfirmDayPlanInput, now: Date,
): Promise<ConfirmDayPlanResult> {
  const instant = validateDate(now, "now");
  const { startsAt, endsAt } = periodFor("daily", instant);
  const day = todaySeoul(instant);
  const [, month, date] = day.split("-").map(Number);
  const budget = positiveInteger(input.budgetMinutes, "budget_minutes", 1440);
  const source = input.pickSource;
  if (source !== "own" && source !== "recommended") {
    throw new ValidationError("pick_source", "Choose recommended or own.");
  }
  if (!Array.isArray(input.picks)) throw new ValidationError("picks", "Provide a list of picks.");
  if (input.picks.length === 0) throw new ValidationError("picks", "고른 항목이 없습니다");
  const picks = input.picks.map((pick) => {
    if (!pick || typeof pick !== "object") throw new ValidationError("picks", "Provide valid picks.");
    const level = pick.blockLevel ?? null;
    if (level !== null && level !== 2 && level !== 3) {
      throw new ValidationError("block_level", "Choose block level 2 or 3.");
    }
    return {
      todo_id: validateId(pick.todoId, "todo_id"),
      position: positiveInteger(pick.position, "position"),
      planned_units: positiveInteger(pick.plannedUnits, "planned_units"),
      block_no: pick.blockNo == null ? null : positiveInteger(pick.blockNo, "block_no"),
      block_level: level,
    };
  });
  if (new Set(picks.map((pick) => pick.todo_id)).size !== picks.length ||
      new Set(picks.map((pick) => pick.position)).size !== picks.length) {
    throw new ValidationError("picks", "Use each todo and position only once.");
  }

  const [inserted] = await sql`
    WITH eligible AS (
      SELECT pick.*, t.title, t.character_id, COALESCE(e.doping, 'base') AS doping,
        COALESCE(r.units, 0) AS units_before,
        round(COALESCE(t.expected_minutes, 0)::numeric / t.target_count)::bigint
          * pick.planned_units AS planned_minutes
      FROM jsonb_to_recordset(${JSON.stringify(picks)}::jsonb) AS pick(
        todo_id bigint, position int, planned_units int, block_no int, block_level smallint
      )
      JOIN todo_state t ON t.id = pick.todo_id
      JOIN plan cur ON cur.root_id = t.plan_id AND cur.use_yn = 'Y' AND cur.period_kind IN ('weekly', 'monthly')
      LEFT JOIN entry e ON e.root_id = t.entry_id AND e.use_yn = 'Y'
      LEFT JOIN game_character c ON c.id = t.character_id AND c.use_yn = 'Y'
      LEFT JOIN run_record r ON r.todo_id = t.id AND r.run_date = ${day} AND r.use_yn = 'Y' AND r.done
      WHERE cur.starts_at <= ${instant} AND cur.ends_at > ${instant}
        AND NOT t.is_done AND pick.planned_units <= t.target_count - t.done_n
        AND (t.character_id IS NULL OR c.id IS NOT NULL)
    ), totals AS (
      SELECT count(*) AS pick_count, COALESCE(sum(planned_minutes), 0) AS minutes FROM eligible
    ), n AS (
      SELECT nextval(pg_get_serial_sequence('plan', 'id')) AS id
    ), new_plan AS (
      INSERT INTO plan (id, root_id, period_kind, title, starts_at, ends_at, priority,
        success_criteria, expected_minutes, created_at, budget_minutes, pick_source)
      SELECT n.id, n.id, 'daily', ${`${month}/${date} 일간`}, ${startsAt}, ${endsAt}, 2,
        ${`계획한 ${picks.length}개 완료`}, totals.minutes::int, ${instant}, ${budget}, ${source}
      FROM totals CROSS JOIN n
      WHERE totals.pick_count = ${picks.length} AND totals.minutes <= ${MAX_SQL_INT}
        AND NOT EXISTS (
          SELECT 1 FROM plan WHERE period_kind = 'daily' AND starts_at = ${startsAt} AND use_yn = 'Y'
        )
      ON CONFLICT (period_kind, starts_at) WHERE use_yn = 'Y' AND period_kind <> 'event' DO NOTHING
      RETURNING *
    ), new_picks AS (
      INSERT INTO plan_pick (plan_id, todo_id, position, block_no, block_level, planned_units,
        units_before, planned_minutes, doping, title, character_id, created_at)
      SELECT p.root_id, e.todo_id, e.position, e.block_no, e.block_level, e.planned_units,
        e.units_before, e.planned_minutes::int, e.doping, e.title, e.character_id, p.created_at
      FROM new_plan p CROSS JOIN eligible e
    )
    SELECT * FROM new_plan
  ` as DayPlanRow[];
  if (inserted) return { plan: serializeDayPlan(inserted) };

  // A concurrent winner can be invisible to the insert statement's snapshot.
  const stored = await readDayPlan(sql, startsAt);
  if (stored) return { alreadyConfirmed: true, plan: stored };
  throw new ValidationError("picks", "고른 항목을 확인하세요: 이번 주·달의 끝나지 않은 항목이어야 하고 남은 횟수를 넘을 수 없습니다");
}

export async function getDayPlan(sql: SqlClient, seoulDate: string): Promise<DayPlanDetail | null> {
  const day = validateRunDate(seoulDate);
  const startsAt = parseDeadlineInput({ date: day, time: "00:00" });
  const plan = await readDayPlan(sql, startsAt);
  if (!plan) return null;

  const rows = await sql`
    SELECT pick.*, t.entry_id, t.tags, state.done_n, state.target_count, COALESCE(r.units, 0) AS units_today
    FROM plan_pick pick
    JOIN todo t ON t.id = pick.todo_id
    LEFT JOIN todo_state state ON state.id = pick.todo_id
    LEFT JOIN run_record r ON r.todo_id = pick.todo_id AND r.run_date = ${day} AND r.use_yn = 'Y' AND r.done
    WHERE pick.plan_id = ${plan.root_id}
    ORDER BY pick.position
  ` as DayPlanPickRow[];
  return { plan, picks: rows.map((row) => ({ ...row, created_at: row.created_at.toISOString() })) };
}

export async function setPickMissReason(
  sql: SqlClient, planId: string, todoId: string, reason: string | null,
): Promise<boolean> {
  const planMessage = "해당 날짜의 현재 일일 계획을 확인하세요.";
  const plan = validateId(planId, "plan_id", planMessage);
  const todo = validateId(todoId, "todo_id");
  const clean = validateMissReason(reason);
  const [result] = await sql`
    WITH current_plan AS (
      SELECT root_id FROM plan WHERE id = ${plan} AND period_kind = 'daily' AND use_yn = 'Y'
    ), updated AS (
      UPDATE plan_pick SET miss_reason = ${clean}
      WHERE plan_id = (SELECT root_id FROM current_plan) AND todo_id = ${todo}
        AND miss_reason IS DISTINCT FROM ${clean}::text
      RETURNING id
    )
    SELECT EXISTS (SELECT 1 FROM current_plan) AS current,
      EXISTS (
        SELECT 1 FROM plan_pick WHERE plan_id = (SELECT root_id FROM current_plan) AND todo_id = ${todo}
      ) AS picked,
      EXISTS (SELECT 1 FROM updated) AS changed
  `;
  if (!result.current) throw new ValidationError("plan_id", planMessage);
  if (!result.picked) throw new ValidationError("todo_id", "이 일일 계획에 포함된 할 일이 아닙니다.");
  return result.changed === true;
}
