import { TEMPLATES } from "@starlog/core";
import { describe, expect, it } from "vitest";
import { OWN_TEMPLATES, issueDraw, issueOwnDraw, openDraw, type OwnCard } from "./drawToken";
import { signToken } from "./sign";

/**
 * 내 카드로 보기 on the server: the cards a visitor drew from their own deck, one per position in the spread's order,
 * carried in a `v: 3` token. The `v: 1` and `v: 2` tokens are security.test.ts's and drawKeep.test.ts's, unchanged.
 */

const SECRET = "test-secret-0123456789-0123456789-abcdef";
const NOW = Date.parse("2026-12-24T03:00:00Z");
const THREE: OwnCard[] = [
  { cardId: "major-06-lovers", orientation: "reversed" },
  { cardId: "cups-02", orientation: "upright" },
  { cardId: "swords-13", orientation: "upright" },
];
const TEN: OwnCard[] = Array.from({ length: 10 }, (_, i) => ({ cardId: `wands-${String(i + 1).padStart(2, "0")}`, orientation: i % 2 ? "reversed" : "upright" }));

const payloadOf = (token: string) => JSON.parse(Buffer.from(token.split(".")[0]!, "base64url").toString("utf8")) as Record<string, unknown>;

describe("a draw from the visitor's own deck", () => {
  it("takes the three-card spreads and 켈틱 크로스 10장", () => {
    expect([...OWN_TEMPLATES].sort()).toEqual(["choice", "deep-tarot", "group", "relationship", "relationship-contact", "self-flow", "work"]);
  });

  it.each([...OWN_TEMPLATES])("%s: the cards as said, in the spread's order, and the v3 token opens the same", async (templateId) => {
    const own = templateId === "deep-tarot" ? TEN : THREE;
    const { cards, drawToken } = await issueOwnDraw(templateId, own, SECRET, NOW);
    expect(cards).toEqual(own.map((card, slot) => ({ ...card, position: TEMPLATES[templateId].positions[slot], slot })));
    expect(payloadOf(drawToken)).toMatchObject({ k: "draw", v: 3, templateId });
    expect(await openDraw(drawToken, SECRET, NOW + 1000)).toEqual({ templateId, cards });
  });

  it("refuses the wrong count, the same card twice, an unknown card, a wrong side and a spread it does not take", async () => {
    await expect(issueOwnDraw("self-flow", THREE.slice(0, 2), SECRET, NOW)).rejects.toThrow(RangeError);
    await expect(issueOwnDraw("self-flow", [...THREE, TEN[0]!], SECRET, NOW)).rejects.toThrow(RangeError);
    await expect(issueOwnDraw("self-flow", [THREE[0]!, THREE[1]!, { ...THREE[0]!, orientation: "upright" }], SECRET, NOW)).rejects.toThrow(RangeError);
    await expect(issueOwnDraw("self-flow", [THREE[0]!, THREE[1]!, { cardId: "major-99", orientation: "upright" }], SECRET, NOW)).rejects.toThrow(RangeError);
    await expect(issueOwnDraw("self-flow", [THREE[0]!, THREE[1]!, { cardId: "cups-03", orientation: "sideways" as never }], SECRET, NOW)).rejects.toThrow(RangeError);
    await expect(issueOwnDraw("daily", [THREE[0]!], SECRET, NOW)).rejects.toThrow(RangeError);
    await expect(issueOwnDraw("match", TEN.slice(0, 5), SECRET, NOW)).rejects.toThrow(RangeError);
  });

  it("opens no forged, expired or malformed v3 token, and none passed off as another version", async () => {
    const { drawToken } = await issueOwnDraw("self-flow", THREE, SECRET, NOW);
    const payload = payloadOf(drawToken);
    const resign = (change: Record<string, unknown>) => signToken({ ...payload, ...change } as never, SECRET);
    expect(await openDraw(drawToken, "another-secret-0123456789-0123456789", NOW)).toBeNull();
    expect(await openDraw(drawToken, SECRET, (payload.exp as number) + 1)).toBeNull();
    for (const change of [{ cards: undefined }, { cards: [["major-06-lovers", "upright"]] }, { cards: [1, 2, 3] }, { cards: [null, null, null] }, { templateId: "daily" }, { v: 1 }, { v: 2 }, { v: 4 }])
      expect(await openDraw(await resign(change), SECRET, NOW), JSON.stringify(change)).toBeNull();
    expect(await openDraw(await resign({}), SECRET, NOW)).not.toBeNull();
    // A dealt token is not an own one either.
    const dealt = await issueDraw("self-flow", [1, 2, 3], SECRET, NOW);
    expect(await openDraw(await signToken({ ...payloadOf(dealt.drawToken), v: 3, cards: [] } as never, SECRET), SECRET, NOW)).toBeNull();
  });
});
