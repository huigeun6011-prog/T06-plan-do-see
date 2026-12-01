import type { SchedulerResult } from "./types";

// Placeholder: the real recognizer replaces this body (same signature). Until then every image is reported as unsupported.
export async function recognizeScheduler(_image: File): Promise<SchedulerResult> {
  return { kind: "scheduler", status: "error", reason: "unsupported-layout" };
}
