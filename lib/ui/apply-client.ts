import { applyChangesAction } from "../../app/week/actions";
import type { ApplyResult, Change } from "../changes";

type Outcome = { ok: true; data: ApplyResult } | { ok: false; message: string };

// The one place the screens call the server for `반영`. A throw or a lost response is a failure
// for the whole call: the caller keeps the draft and refreshes instead of resending blindly.
export async function applyChanges(changes: Change[]): Promise<Outcome> {
  try {
    return await applyChangesAction(changes);
  } catch {
    return { ok: false, message: "서버에 연결하지 못했습니다. 새로고침한 뒤 다시 반영하세요." };
  }
}
