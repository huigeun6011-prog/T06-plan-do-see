import { DOPING_LEVELS, type DopingLevel } from "./doping";

export type DopingItem = {
  name: string;
  icon: string;
  level: DopingLevel | "안함" | null;
  durationMinutes: number | null;
  note: string;
  row: number;
};

export type DopingItemIssue = {
  row: number;
  name: string;
  field: "level" | "duration_minutes";
};

const HEADER = ["name", "icon", "level", "duration_minutes", "note"];

export function parseDopingItems(text: string): DopingItem[] {
  const csv = text.replace(/^\uFEFF/, "");
  // A quoted field may contain commas, escaped quotes, and line breaks.
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\n|\r|$)/y;
  const items: DopingItem[] = [];
  let values: string[] = [];
  let line = 1;
  let row = 1;

  while (field.lastIndex < csv.length) {
    const match = field.exec(csv);
    if (!match) throw new Error("doping items: malformed CSV at row " + row);
    const [, quoted, plain, separator] = match;
    const value = quoted === undefined ? plain : quoted.replaceAll('""', '"');
    values.push(value.trim());
    line += (match[0].match(/\r\n|\r|\n/g) ?? []).length;
    if (separator === "," && field.lastIndex < csv.length) continue;
    if (separator === ",") values.push("");

    if (row === 1) {
      if (values.length !== HEADER.length || HEADER.some((name, index) => name !== values[index])) {
        throw new Error("doping items: unexpected header");
      }
    } else if (values.length !== 1 || values[0] !== "") {
      if (values.length !== HEADER.length || !values[0] || !values[1]) {
        throw new Error("doping items: bad row at line " + row);
      }
      const [name, icon, rawLevel, rawDuration, note] = values;
      const level = rawLevel === "안함" ? rawLevel : DOPING_LEVELS.find((entry) => entry === rawLevel) ?? null;
      items.push({
        name, icon, level, note, row,
        durationMinutes: rawDuration === "" ? null : /^\d+(?:\.\d+)?$/.test(rawDuration) ? Number(rawDuration) : NaN,
      });
    }
    values = [];
    row = line;
  }
  if (!csv) throw new Error("doping items: unexpected header");
  return items;
}

export function checkDopingItems(items: readonly DopingItem[]): DopingItemIssue[] {
  const issues: DopingItemIssue[] = [];
  for (const { row, name, level, durationMinutes } of items) {
    if (level === null) issues.push({ row, name, field: "level" });
    if (durationMinutes !== null && (!Number.isFinite(durationMinutes) || durationMinutes <= 0)) {
      issues.push({ row, name, field: "duration_minutes" });
    }
  }
  return issues;
}
