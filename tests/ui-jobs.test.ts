import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { jobKeyForName, parseJobAliases } from "../lib/job-aliases";
import { jobInputValue, jobKeyFor, jobLabel, suggestJobs, type JobRow } from "../lib/ui/jobs";

const jobs: JobRow[] = [
  { jobKey: "1", name: "윈드브레이커", aliases: ["윈브"] },
  { jobKey: "2", name: "와일드헌터", aliases: [] },
  { jobKey: "3", name: "배틀메이지", aliases: ["배메", "배틀"] },
  { jobKey: "4", name: "브레이커", aliases: [] },
];

describe("job lookups", () => {
  it("finds the job by exact name or alias, trimmed", () => {
    expect([jobKeyFor(jobs, " 윈브 "), jobKeyFor(jobs, "배틀메이지"), jobKeyFor(jobs, "윈"), jobKeyFor(jobs, "")]).toEqual(["1", "3", null, null]);
  });
  it("suggests by contains, prefix matches first, then file order, at most the limit", () => {
    expect(suggestJobs(jobs, "브레이커").map((j) => j.jobKey)).toEqual(["4", "1"]); // prefix of 4, contained in 1
    expect(suggestJobs(jobs, "와").map((j) => j.jobKey)).toEqual(["2"]);
    expect(suggestJobs(jobs, "배").map((j) => j.jobKey)).toEqual(["3"]);
    expect(suggestJobs(jobs, "zzz")).toEqual([]);
    expect(suggestJobs(jobs, "  ")).toEqual([]);
    expect(suggestJobs(jobs, "이", 1).length).toBeLessThanOrEqual(1);
  });
  it("choosing types the first alias, else the full name; the label shows both", () => {
    expect([jobInputValue(jobs[0]), jobInputValue(jobs[1])]).toEqual(["윈브", "와일드헌터"]);
    expect([jobLabel(jobs[0]), jobLabel(jobs[1])]).toEqual(["윈브 · 윈드브레이커", "와일드헌터"]);
  });
});

describe("the real alias table", () => {
  const rows = parseJobAliases(readFileSync("data/job-aliases.csv", "utf8"));
  it("the browser lookup agrees with the server lookup for every name and alias", () => {
    for (const r of rows) for (const label of [r.name, ...r.aliases]) expect(jobKeyFor(rows, label)).toBe(jobKeyForName(label));
  });
  it("every job has a face file", () => {
    for (const r of rows) expect(() => readFileSync(`public/maple/job-faces/${r.jobKey}.webp`)).not.toThrow();
  });
});
