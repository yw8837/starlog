import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as matchReading } from "@/app/api/premium/match/reading/route";
import { POST as newYearReading } from "@/app/api/premium/newyear-2027/reading/route";
import {
  MATCH_BODY_EN, NEWYEAR_BODY_EN, SEOUL_BIRTH, buy, chapterOf, finishPremium, json, lotsOf, member, noBudget, onTossLiveWithDodoTest, reservedCount,
  setUpIntlRoutes, tearDownIntlRoutes,
} from "@/lib/testing/intlRoutes";

/**
 * Plan 2026-12-07 task 6.12c: tasks 2.9 (lots by language), 2.10 (the paid verdict by the lot's payment) and 6.12b together, on
 * the 2027 set (one order, a lot of each of its two readings). No production code of its own.
 */

beforeEach(setUpIntlRoutes);
afterEach(tearDownIntlRoutes);

const EN_MATCH = { locale: "en", ...MATCH_BODY_EN, unlock: { method: "paid" } };
const EN_YEAR = { locale: "en", ...NEWYEAR_BODY_EN, unlock: { method: "paid" } };
const KO_MATCH = {
  me: { birth: SEOUL_BIRTH }, partner: { birth: { ...SEOUL_BIRTH, gender: "male", year: 1990 }, label: "민수" }, relation: "lover", ack: true, unlock: { method: "paid" },
};
const KO_YEAR = { birth: SEOUL_BIRTH, workStatus: "employee", unlock: { method: "paid" } };

describe("the English 2027 set", () => {
  it("its two lots open both English readings, each once", async () => {
    const m = await member();
    const orderId = await buy(m, "set-2027", "en", "dodo_test");
    expect((await finishPremium(m.b, matchReading, EN_MATCH)).body.status).toBe("done");
    expect((await finishPremium(m.b, newYearReading, EN_YEAR)).body.status).toBe("done");
    expect(await lotsOf(m.db, orderId)).toEqual([
      { product_id: "match", status: "active", units_left: 0 },
      { product_id: "newyear-2027", status: "active", units_left: 0 },
    ]);
    const again = await m.b.send(newYearReading, "/r", { body: EN_YEAR });
    expect(again.status).toBe(402);
    expect(await json(again)).toMatchObject({ code: "NO_CREDIT" });
  });

  it("never opens a Korean reading, and a Korean set never opens an English one", async () => {
    const m = await member();
    const en = await buy(m, "set-2027", "en", "dodo_test");
    for (const [handler, body] of [[matchReading, KO_MATCH], [newYearReading, KO_YEAR]] as const) {
      const res = await m.b.send(handler, "/r", { body });
      expect(res.status).toBe(402);
      expect(await json(res)).toMatchObject({ code: "NO_CREDIT" });
    }
    const ko = await buy(m, "set-2027", "ko", "mock");
    for (const [handler, body] of [[matchReading, EN_MATCH], [newYearReading, EN_YEAR]] as const) {
      // The English lots are still there: spend them first, so only the Korean set is left.
      expect((await finishPremium(m.b, handler, body)).body.status).toBe("done");
      const res = await m.b.send(handler, "/r", { body });
      expect(res.status).toBe(402);
      expect(await json(res)).toMatchObject({ code: "NO_CREDIT" });
    }
    expect((await lotsOf(m.db, ko)).map((lot) => lot.units_left)).toEqual([1, 1]);
    expect((await lotsOf(m.db, en)).map((lot) => lot.units_left)).toEqual([0, 0]);
  });

  it("a Dodo test-mode set under Toss live keys is counted as free for both readings: signed unpaid", async () => {
    const m = await member();
    await buy(m, "set-2027", "en", "dodo_test");
    onTossLiveWithDodoTest(m.b);
    for (const [handler, body] of [[matchReading, EN_MATCH], [newYearReading, EN_YEAR]] as const) {
      const done = await finishPremium(m.b, handler, body);
      expect(done.body.status).toBe("done");
      expect((await chapterOf(done.body))?.paid).toBe(false);
    }
  });

  it("when the free limits refuse it, both lots are left unspent and nothing is held", async () => {
    const m = await member();
    const orderId = await buy(m, "set-2027", "en", "dodo_test");
    onTossLiveWithDodoTest(m.b);
    noBudget();
    for (const [handler, body] of [[matchReading, EN_MATCH], [newYearReading, EN_YEAR]] as const) {
      const res = await m.b.send(handler, "/r", { body });
      expect(res.status).toBe(503);
      expect(await json(res)).toMatchObject({ reason: "budget" });
    }
    expect(await lotsOf(m.db, orderId)).toEqual([
      { product_id: "match", status: "active", units_left: 1 },
      { product_id: "newyear-2027", status: "active", units_left: 1 },
    ]);
    expect(await reservedCount(m.db)).toBe(0);
  });
});
