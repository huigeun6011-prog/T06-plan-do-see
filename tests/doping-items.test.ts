import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { arrange, simulate, type Run } from "../lib/day-planner";
import { checkDopingItems, parseDopingItems } from "../lib/doping-items";

const header = "name,icon,level,duration_minutes,note";

it("reads BOM, quoted commas, escaped quotes, multiline notes, and an empty last field", () => {
  const items = parseDopingItems(
    '\uFEFF' + header + '\r\nFirst,first.png,쌀먹,,"note, ""quoted""\r\ncontinued"\r\nSecond,second.png,안함,,',
  );
  expect(items).toEqual([
    { name: "First", icon: "first.png", level: "쌀먹", durationMinutes: null, note: 'note, "quoted"\r\ncontinued', row: 2 },
    { name: "Second", icon: "second.png", level: "안함", durationMinutes: null, note: "", row: 4 },
  ]);
});

it("reports missing and unknown levels and invalid durations by physical row", () => {
  const items = parseDopingItems(header + "\nFirst,first.png,,later,\nSecond,second.png,unknown,0,\nThird,third.png,쌀먹,,");
  expect(checkDopingItems(items)).toEqual([
    { row: 2, name: "First", field: "level" },
    { row: 2, name: "First", field: "duration_minutes" },
    { row: 3, name: "Second", field: "level" },
    { row: 3, name: "Second", field: "duration_minutes" },
  ]);
});

it("rejects an unexpected header and malformed CSV", () => {
  expect(() => parseDopingItems("wrong,header")).toThrow("unexpected header");
  expect(() => parseDopingItems(header + '\nFirst,first.png,쌀먹,,"unterminated')).toThrow("row 2");
});

it("parses the real item table and schedules 30-minute blocks only for the two higher levels", () => {
  const csv = readFileSync(new URL("../data/doping-items.csv", import.meta.url), "utf8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  const items = parseDopingItems(csv);
  expect(items).toHaveLength(20);
  expect(checkDopingItems(items)).toEqual([]);
  expect(items.find((item) => item.name === "콜렉터의 영약")?.note).toContain("나았고, 그 보스도");
  expect(items.find((item) => item.name === "영웅의 메아리")?.durationMinutes).toBe(1440);
  const levels: Run["level"][] = ["쌀먹", "콜렉터", "풀도핑"];
  const segments = levels.map((level) => arrange([
    { todoId: "boss", characterId: "character", units: 1, unitMinutes: 30, mesoPerUnit: 1, level },
  ], items).segments[0]);
  expect(segments.map((segment) => segment.blocks.map((block) => block.capacityMinutes))).toEqual([[], [30], [30]]);
  expect(simulate(segments[0], items)).toEqual([]);
  expect(simulate(segments[1], items).some((step) => step.item.level === "풀도핑")).toBe(false);
  expect(simulate(segments[2], items).some((step) => step.item.level === "풀도핑")).toBe(true);
});
