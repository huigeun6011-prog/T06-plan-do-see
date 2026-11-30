import type { ApplyResult, Change } from "../changes";

type Outcome = { ok: true; data: ApplyResult } | { ok: false; message: string };

// The one place the screens call the server for `반영`.
// TODO(Orchestrator): replace this stub by `import { applyChangesAction } from "../../app/week/actions"` and return it as is.
export async function applyChanges(changes: Change[]): Promise<Outcome> {
  return { ok: true, data: { results: changes.map((c, index) => ({ index, ok: true as const, ...("tempId" in c ? { id: `stub-${c.tempId}` } : {}) })) } };
}
