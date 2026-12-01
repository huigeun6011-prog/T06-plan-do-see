import type { NeonQueryFunctionInTransaction } from "@neondatabase/serverless";

type Transaction = NeonQueryFunctionInTransaction<false, false>;

export function lockRegistrationTodos(tx: Transaction, root: string, now: Date) {
  // The next statement gets a fresh snapshot after any concurrent run write.
  return tx`
    SELECT t.id FROM todo t JOIN plan p ON p.root_id = t.plan_id AND p.use_yn = 'Y'
    WHERE t.entry_id = ${root} AND p.period_kind IN ('weekly','monthly')
      AND p.starts_at <= ${now} AND p.ends_at > ${now}
      AND current_setting('pds.entry_retired', true) = '1'
    ORDER BY t.id FOR UPDATE OF t
  `;
}

export function syncRecurringTodos(tx: Transaction, root: string, now: Date) {
  return tx`
    WITH targets AS (
      SELECT p.root_id AS plan_id, p.ends_at, e.id AS version_id, e.title, e.memo,
        e.character_id, e.tags, e.clear_minutes, e.clear_minutes * e.target_count AS minutes, e.target_count
      FROM plan p
      LEFT JOIN entry e ON e.root_id = ${root} AND e.use_yn = 'Y' AND e.period_kind = p.period_kind
      WHERE p.use_yn = 'Y' AND p.period_kind IN ('weekly','monthly')
        AND p.starts_at <= ${now} AND p.ends_at > ${now}
        AND current_setting('pds.entry_retired', true) = '1'
    ), synced AS (
      UPDATE todo t SET use_yn = CASE WHEN s.version_id IS NULL THEN 'N' ELSE 'Y' END,
        title = COALESCE(s.title, t.title), note = COALESCE(s.memo, t.note),
        character_id = CASE WHEN s.version_id IS NULL THEN t.character_id ELSE s.character_id END,
        due_at = CASE WHEN s.version_id IS NULL THEN t.due_at ELSE s.ends_at END,
        tags = COALESCE(s.tags, t.tags),
        expected_minutes = CASE WHEN s.version_id IS NULL THEN t.expected_minutes ELSE s.minutes END,
        target_count = COALESCE(s.target_count, t.target_count),
        entry_version_id = COALESCE(s.version_id, t.entry_version_id)
      FROM targets s WHERE t.plan_id = s.plan_id AND t.entry_id = ${root}
        AND NOT EXISTS (SELECT 1 FROM run_record r WHERE r.todo_id = t.id AND r.use_yn = 'Y' AND r.done)
    ), synced_minutes AS (
      UPDATE todo t SET expected_minutes = s.clear_minutes * t.target_count
      FROM targets s WHERE t.plan_id = s.plan_id AND t.entry_id = ${root}
        AND s.version_id IS NOT NULL
        AND t.expected_minutes IS DISTINCT FROM s.clear_minutes * t.target_count
        AND EXISTS (SELECT 1 FROM run_record r WHERE r.todo_id = t.id AND r.use_yn = 'Y' AND r.done)
    )
    INSERT INTO todo (plan_id, entry_id, entry_version_id, title, note, character_id, due_at, tags, expected_minutes, target_count)
    SELECT plan_id, ${root}, version_id, title, memo, character_id, ends_at, tags, minutes, target_count
    FROM targets WHERE version_id IS NOT NULL
    ON CONFLICT (plan_id, entry_id) DO NOTHING
  `;
}
