import { describe, expect, it } from "vitest";
import type { EntryFields } from "../lib/changes";
import { deleteEntry, editEntry, emptyDraft } from "../lib/ui/draft";
import { draftProblem, entriesOf, ownersOf, ownerProblem } from "../lib/ui/edit-model";
import type { RegistrationData } from "../db/register";

const entry = (root_id: string, title: string, o: object = {}) => ({ root_id, version_id: "v" + root_id, id: "v" + root_id, title, tags: ["boss"], clear_minutes: 10, reward_meso: "1", party_size: 1, doping: "base", memo: "", target_count: 1, period_kind: "weekly", character_id: "c1", ...o });
const reg = { characters: [{ character: { id: "c1", name: "비숍", color: null }, entries: [entry("e1", "하드 스우"), entry("e2", "노멀 윌")] }, { character: { id: "c2", name: "아델", color: "#b5e0c8" }, entries: [] }], account: { character: null, entries: [] } } as unknown as RegistrationData;

describe("owners", () => {
  it("applies rename, color, hide, order and appends new ones", () => {
    const d = { ...emptyDraft(), chars: { added: [{ tempId: "tmp", name: "새", color: null }], rename: { c1: "비숍2" }, color: { c2: null }, hidden: ["c2"], order: ["c2", "c1"] } };
    const o = ownersOf(reg, d);
    expect(o.map((x) => x.id)).toEqual(["c2", "c1", "tmp"]);
    expect(o[0]).toMatchObject({ hidden: true, color: null });
    expect(o[1].name).toBe("비숍2");
    expect(o[2].isNew).toBe(true);
  });
  it("the account is an ordinary last card when it has entries", () => {
    const r = { ...reg, account: { character: null, entries: [entry("a1", "드래곤 아일랜드", { tags: ["mission"], character_id: null })] } } as unknown as RegistrationData;
    expect(ownersOf(r, emptyDraft()).at(-1)!.id).toBe("account");
    expect(entriesOf(r, emptyDraft(), "account")).toHaveLength(1);
  });
});

describe("entries", () => {
  it("merges edits, marks new and deleted, keeps the saved order", () => {
    let d = editEntry(emptyDraft(), "e1", { minutes: 12 });
    d = deleteEntry(d, "e2", true);
    d = { ...d, entries: { ...d.entries, added: [{ tempId: "t1", ownerId: "c1", fields: { ...(entry("x", "하드 윌") as unknown as object), kind: "boss" } as unknown as EntryFields }], order: { c1: ["e2", "e1"] } } };
    const list = entriesOf(reg, d, "c1");
    expect(list.map((e) => e.id)).toEqual(["e2", "e1", "t1"]);
    expect(list[1]).toMatchObject({ edited: true });
    expect(list[1].fields.minutes).toBe(12);
    expect(list[0].deleted).toBe(true);
    expect(list[2].isNew).toBe(true);
  });
});

describe("problems", () => {
  const boss = (i: number) => ({ id: "b" + i, ownerId: "c1", isNew: false, deleted: false, edited: false, fields: { kind: "boss", title: "보스" + i, minutes: 5, partySize: 1, rewardMeso: 1, doping: "base", memo: "", targetCount: 1, cycle: "weekly" } as EntryFields });
  it("13 weekly bosses fail, a deleted draft frees its place at once", () => {
    const list = Array.from({ length: 13 }, (_, i) => boss(i));
    expect(ownerProblem(list, [])).toMatch("12");
    list[0].deleted = true;
    expect(ownerProblem(list, [])).toBeNull();
  });
  it("duplicate names and bad minutes", () => {
    const a = boss(1), b = { ...boss(2), fields: { ...boss(2).fields, title: "보스1" } };
    expect(ownerProblem([a, b], [])).toMatch("이미");
    expect(ownerProblem([{ ...a, fields: { ...a.fields, minutes: 0 } }], [])).toMatch("1분");
  });
  it("draftProblem names the owner", () => {
    const d = editEntry(emptyDraft(), "e1", { minutes: 0 });
    expect(draftProblem(d, reg, [])).toMatch("비숍");
    expect(draftProblem(emptyDraft(), reg, [])).toBeNull();
  });
});
