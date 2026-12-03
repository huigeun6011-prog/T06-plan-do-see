// Job alias lookups that run in the browser. The data comes from data/job-aliases.csv (server page -> props); the file reader lives in lib/job-aliases.ts.
export type JobRow = { jobKey: string; name: string; aliases: string[] };

export const SUGGESTION_LIMIT = 8;

// The name a character is typed as -> its job (exact job name or alias), for the portrait.
export function jobKeyFor(jobs: readonly JobRow[], name: string): string | null {
  const text = name.trim();
  if (!text) return null;
  return jobs.find((j) => j.name === text || j.aliases.includes(text))?.jobKey ?? null;
}

// What choosing a job types into the name field: the first alias, else the full job name.
export const jobInputValue = (job: JobRow): string => job.aliases[0] ?? job.name;
// What a suggestion shows next to the face: `윈브 · 윈드브레이커` (just the name when there is no alias).
export const jobLabel = (job: JobRow): string => (job.aliases[0] ? `${job.aliases[0]} · ${job.name}` : job.name);

// Rows whose job name or any alias contains the text; prefix matches first, then the file order.
export function suggestJobs(jobs: readonly JobRow[], text: string, limit = SUGGESTION_LIMIT): JobRow[] {
  const t = text.trim().toLowerCase();
  if (!t) return [];
  const rank = (j: JobRow): number => {
    const labels = [j.name, ...j.aliases].map((l) => l.toLowerCase());
    return labels.some((l) => l.startsWith(t)) ? 0 : labels.some((l) => l.includes(t)) ? 1 : 2;
  };
  return jobs
    .map((j, i) => ({ j, i, r: rank(j) }))
    .filter((x) => x.r < 2)
    .sort((a, b) => a.r - b.r || a.i - b.i)
    .slice(0, limit)
    .map((x) => x.j);
}
