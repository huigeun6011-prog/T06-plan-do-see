import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { jobKeyForName, parseJobAliases } from "../lib/job-aliases";

const csv = readFileSync("data/job-aliases.csv", "utf8");
const jobs = parseJobAliases(csv);
const imageIndex = process.env.JOB_IMAGE_INDEX_PATH ?? resolve(
  process.env.USERPROFILE ?? process.cwd(), "Desktop", "T06-plan-do-see", "raw-assets", "index.csv",
);

it("has a BOM and maps every unique job name and alias exactly", () => {
  const labels = jobs.flatMap(({ name, aliases }) => [name, ...aliases]);
  expect(csv.charCodeAt(0)).toBe(0xFEFF);
  expect(jobs).toHaveLength(48);
  expect(new Set(jobs.map(({ jobKey }) => jobKey)).size).toBe(jobs.length);
  expect(new Set(labels).size).toBe(labels.length);
  for (const { jobKey, name, aliases } of jobs) {
    for (const label of [name, ...aliases]) expect(jobKeyForName(label)).toBe(jobKey);
  }
  expect(jobKeyForName("  윈브 ")).toBe("1312");
  expect(jobKeyForName("엔버")).toBe("6512");
  expect(jobKeyForName("렌")).toBe("16112");
  expect(jobKeyForName("레테")).toBe("19212");
  expect(jobKeyForName("아크메이지(불,독)")).toBe("212");
  expect(jobKeyForName("하드 윈브")).toBeNull();
  expect(jobKeyForName(" ")).toBeNull();
});

it.skipIf(!process.env.JOB_IMAGE_INDEX_PATH && !existsSync(imageIndex))("matches every private image-index key", () => {
  const [, ...lines] = readFileSync(imageIndex, "utf8").trim().split(/\r?\n/);
  const imageKeys = lines.map((line) => line.split(",", 1)[0]);
  const aliasKeys = jobs.map(({ jobKey }) => jobKey);
  expect(new Set(imageKeys).size).toBe(imageKeys.length);
  expect(aliasKeys.sort()).toEqual(imageKeys.sort());
});
