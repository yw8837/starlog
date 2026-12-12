import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setTestDb } from "@/lib/db";
import { paidSale } from "@/lib/testing/sales";
import { mockToss } from "@/lib/pay/tossMock";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, buy, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { GET as ordersGet } from "./orders/route";

/**
 * GET /api/pay/orders (결제 내역) by locale (plan 2026-12-07 task 2.13, design 5.11): no query and `ko` list the Korean orders
 * exactly as before; `en` lists the English ones only, each with its currency.
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  for (const [name, value] of Object.entries({ STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock" })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  mockToss.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

type Listed = { orders: Array<Record<string, unknown> & { orderId: string }> };
const history = async (b: Browser, query = "") => {
  const res = await b.send(ordersGet, `/api/pay/orders${query}`);
  return { status: res.status, body: (await res.json()) as Listed };
};

describe("GET /api/pay/orders?locale=", () => {
  it("an account with both: no query and `ko` list only the Korean order, as before; `en` only the English one", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.130");
    await loginAs(b, "history-both");
    const { id: userId } = (await db.prepare("SELECT id FROM users LIMIT 1").first<{ id: string }>())!;
    const koOrder = await buy(b);
    const en = await paidSale(db, { productId: "tarot", locale: "en", mode: "dodo_live", now: T0 + 1, userId });

    const plain = await history(b);
    expect(plain.status).toBe(200);
    expect(plain.body.orders.map((row) => row.orderId)).toEqual([koOrder]);
    expect(Object.keys(plain.body.orders[0]!).sort()).toEqual(
      ["amount", "createdAt", "method", "opened", "openedProducts", "orderId", "productId", "provider", "receiptUrl", "refundable", "refunded", "status", "unfinished"].sort(),
    );
    expect((await history(b, "?locale=ko")).body).toEqual(plain.body);
    expect(plain.body.orders[0]).toMatchObject({ provider: "toss" });

    const english = await history(b, "?locale=en");
    expect(english.body.orders).toHaveLength(1);
    expect(english.body.orders[0]).toMatchObject({ orderId: en.id, amount: 399, currencyCode: "USD", status: "paid", provider: "dodo" });
  });

  it("an English-only account asked as `ko` lists nothing", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.131");
    await loginAs(b, "history-english");
    const { id: userId } = (await db.prepare("SELECT id FROM users LIMIT 1").first<{ id: string }>())!;
    await paidSale(db, { productId: "tarot", locale: "en", mode: "dodo_live", now: T0, userId });
    expect((await history(b)).body.orders).toEqual([]);
    expect((await history(b, "?locale=en")).body.orders).toHaveLength(1);
  });

  it("an English row says whether it is held (an open dispute or a dashboard refund under review, task 7.4); a Korean row keeps its keys", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.133");
    await loginAs(b, "history-held");
    const { id: userId } = (await db.prepare("SELECT id FROM users LIMIT 1").first<{ id: string }>())!;
    const koOrder = await buy(b);
    const plain = await paidSale(db, { productId: "tarot", locale: "en", mode: "dodo_live", now: T0 + 1, userId });
    const disputed = await paidSale(db, { productId: "saju", locale: "en", mode: "dodo_live", now: T0 + 2, userId });
    const reviewed = await paidSale(db, { productId: "match", locale: "en", mode: "dodo_live", now: T0 + 3, userId });
    const won = await paidSale(db, { productId: "tarot-deep", locale: "en", mode: "dodo_live", now: T0 + 4, userId });
    const dispute = db.prepare("INSERT INTO disputes (id, provider, order_id, payment_ref, status, opened_at) VALUES (?, 'dodo', ?, 'pay_x', ?, ?)");
    await dispute.bind("dsp_open", disputed.id, "opened", T0).run();
    await dispute.bind("dsp_won", won.id, "won", T0).run();
    await db
      .prepare(
        `INSERT INTO provider_refunds (id, refund_ref, provider, order_id, payment_ref, amount, currency_code, basis, status, origin, needs_review, created_at, updated_at)
         VALUES ('pr_1', 'ref_1', 'dodo', ?, 'pay_y', 100, 'USD', 'payment', 'succeeded', 'provider', 1, ?, ?)`,
      )
      .bind(reviewed.id, T0, T0)
      .run();

    const english = (await history(b, "?locale=en")).body.orders;
    expect(english.map((row) => [row.orderId, row.held])).toEqual([
      [won.id, false],
      [reviewed.id, true],
      [disputed.id, true],
      [plain.id, false],
    ]);
    const korean = (await history(b)).body.orders;
    expect(korean.map((row) => row.orderId)).toEqual([koOrder]);
    expect(Object.keys(korean[0]!)).not.toContain("held");
  });

  it("refuses a locale it does not serve", async () => {
    useTestDb();
    const b = browser("198.51.100.132");
    await loginAs(b, "history-fr");
    expect((await history(b, "?locale=fr")).status).toBe(400);
  });
});
