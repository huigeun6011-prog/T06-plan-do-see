import { describe, expect, it } from "vitest";
import { koMessage } from "../lib/ui/messages";

describe("koMessage", () => {
  it("maps known fields to Korean hints", () => {
    for (const f of ["boss_limit", "title", "clear_minutes", "party_size", "reward_meso", "doping", "memo", "target_count", "tags", "name", "line", "text", "character_id", "root_id"]) {
      const m = koMessage(f, "Use an integer from 1 to 10.");
      expect(m).toMatch(/[가-힣]/);
      expect(m).not.toMatch(/[A-Za-z]/);
    }
  });
  it("keeps a Korean server message", () => {
    expect(koMessage("text", "등록할 줄을 입력하세요.")).toBe("등록할 줄을 입력하세요.");
  });
  it("recognizes duplicate titles", () => {
    expect(koMessage("title", "This title already exists for the selected character.")).toBe("이미 있는 제목입니다");
    expect(koMessage("title", "This title appears on an earlier line.")).toBe("이미 있는 제목입니다");
  });
  it("distinguishes different rules for the same field", () => {
    expect(koMessage("name", "This name already exists.")).toBe("이미 있는 캐릭터 이름입니다");
    expect(koMessage("tags", "Use each tag once.")).toBe("같은 태그는 한 번만 입력하세요");
    expect(koMessage("id", "Include each ID once.")).toBe("캐릭터 순서 목록에 중복이 있습니다");
    expect(koMessage("units", "Use one unit for this todo.")).toBe("이 할 일의 완료 횟수는 1이어야 합니다");
  });
  it("keeps the existing boss-limit and stale-version messages", () => {
    const bossLimit = "보스는 캐릭터당 최대 12개입니다.";
    const stale = "등록이 바뀌었습니다. 새로고침 후 다시 시도하세요.";
    expect(koMessage("boss_limit", bossLimit)).toBe(bossLimit);
    expect(koMessage("entry", stale)).toBe(stale);
  });
  it("falls back to one generic sentence, never raw English", () => {
    for (const f of [undefined, "", "unknown", "constructor", "toString"]) {
      expect(koMessage(f, "Something broke")).toBe("입력을 확인하세요");
    }
    expect(koMessage("unknown", "Something broke", "입력값을 확인하세요.")).toBe("입력값을 확인하세요.");
  });
});

it("day plan errors map to Korean hints, and a Korean server message is shown as it is", () => {
  expect(koMessage("picks", "Use each todo and position only once.")).toBe("고른 항목을 확인하세요");
  expect(koMessage("budget_minutes", "Use an integer from 1 to 1440.")).toBe("분은 1~1440 사이 숫자입니다");
  expect(koMessage("picks", "고른 항목이 없습니다")).toBe("고른 항목이 없습니다");
});
