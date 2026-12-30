import { describe, expect, it } from "vitest";
import { CARD_NOTES } from "./notes";
import { CARD_GROUPS, findCards } from "./search";

const ids = (query: string) => findCards(query, "major", CARD_NOTES).map((card) => card.id);

describe("findCards", () => {
  it("lists every card once across the groups while nothing is typed", () => {
    const all = CARD_GROUPS.flatMap(({ value }) => findCards("  ", value, CARD_NOTES).map((card) => card.id));
    expect(all).toHaveLength(78);
    expect(new Set(all).size).toBe(78);
  });

  it("finds a card by its Korean, English or other name, with or without spaces, whichever group is open", () => {
    expect(ids("완드3")).toEqual(["wands-03"]);
    expect(ids("three of wands")).toEqual(["wands-03"]);
    expect(ids("지팡이 3")).toEqual(["wands-03"]);
    expect(ids("광대")).toEqual(["major-00-fool"]);
    expect(ids("XIII")).toEqual(["major-13-death"]);
    expect(ids("없는카드")).toEqual([]);
  });

  it("finds a major card by its number, ahead of the minor cards that hold it", () => {
    expect(ids("17")).toEqual(["major-17-star"]);
    expect(ids("3")[0]).toBe("major-03-empress");
    expect(ids("3")).toContain("cups-03");
  });
});
