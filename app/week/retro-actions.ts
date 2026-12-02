"use server";

import { connectDatabase } from "../../db/client";
import { getPendingWeekRetro } from "../../db/weekly-retro";
import { decisionRows, type PendingRetro } from "../../lib/ui/retro";
import { withRegistrationResult } from "../register/action-result";
import type { WeekActionResult } from "./types";

export async function loadPendingRetroAction(): Promise<WeekActionResult<{ retro: PendingRetro | null }>> {
  return withRegistrationResult(async () => {
    const retro = await getPendingWeekRetro(connectDatabase(), new Date());
    return {
      ok: true,
      retro: retro ? { planId: retro.plan.root_id, title: retro.plan.title, rows: decisionRows(retro.rows) } : null,
    };
  });
}
