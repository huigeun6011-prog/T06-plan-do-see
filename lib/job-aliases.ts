import { readFileSync } from "node:fs";
import { join } from "node:path";

export type JobAlias = { jobKey: string; name: string; aliases: string[] };

export function parseJobAliases(csv: string): JobAlias[] {
  const [header, ...lines] = csv.replace(/^\uFEFF/, "").trimEnd().split(/\r?\n/);
  if (header !== "job_key,name,aliases") throw new Error("Unexpected job alias CSV header.");
  return lines.map((line, index) => {
    // Job names can contain commas, so the CSV may quote the name.
    const fields = /^(\d+),(?:"([^"]+)"|([^",]+)),([^",]*)$/.exec(line);
    if (!fields) throw new Error(`Invalid job alias CSV row ${index + 2}.`);
    const [, jobKey, quotedName, name, aliases] = fields;
    return { jobKey, name: quotedName ?? name, aliases: aliases ? aliases.split("|") : [] };
  });
}

const names = new Map<string, string>();
for (const { jobKey, name, aliases } of parseJobAliases(readFileSync(join(process.cwd(), "data/job-aliases.csv"), "utf8"))) {
  for (const label of [name, ...aliases]) names.set(label, jobKey);
}

export function jobKeyForName(name: string): string | null {
  return names.get(name.trim()) ?? null;
}
