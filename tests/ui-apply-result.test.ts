import { describe, expect, it } from "vitest";
import type { EntryFields } from "../lib/changes";
import { describeFailure } from "../lib/ui/apply-result";
import { newCharProblem } from "../lib/ui/edit-model";

const f: EntryFields = { kind: "boss", title: "하드 스우", minutes: 10, partySize: 1, rewardMeso: 1, doping: "base", memo: "", targetCount: 1, cycle: "weekly" };
const ctx = { charName: () => "아델", entry: () => ({ owner: "아델", fields: f }) };

describe("describeFailure", () => {
  it("keeps a specific server reason", () => {
    const r = describeFailure("k", { op: "entry.delete", rootId: "a" }, "등록이 바뀌었습니다. 새로고침 후 다시 시도하세요.", ctx);
    expect(r.label).toBe("아델 · 하드 스우 (삭제)");
    expect(r.reason).toContain("등록이 바뀌었습니다");
  });
  it("replaces the generic sentence with the real reason", () => {
    const r = describeFailure("k", { op: "entry.edit", rootId: "a", expectedVersion: "v", fields: { memo: "가".repeat(501) } }, "입력값을 확인하세요.", ctx);
    expect(r.reason).toBe("메모는 500자 이하");
  });
  it("falls back to the server text when nothing is found", () => {
    expect(describeFailure("k", { op: "character.hide", characterId: "c" }, "입력값을 확인하세요.", ctx).reason).toBe("입력값을 확인하세요.");
  });
});

it("newCharProblem", () => {
  expect(newCharProblem(" ", [])).toBe("직업명을 입력하세요");
  expect(newCharProblem("a", ["a"])).toBe("이미 있는 이름");
  expect(newCharProblem("b", ["a"])).toBeNull();
});
