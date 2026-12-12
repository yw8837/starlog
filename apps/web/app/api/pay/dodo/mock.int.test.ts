import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { setTestDb } from "@/lib/db";
import { mockDodo } from "@/lib/pay/providers/dodoMock";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { OWNER_COOKIE, ownerCookie } from "@/lib/security/owner";
import { browser, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { POST as ordersPost } from "../orders/route";
import { POST as confirmPost } from "./confirm/route";
import { POST as mockPost } from "./mock/route";

/**
 * The local test payment page's buttons (plan 2026-12-07 task 7.3): POST /api/pay/dodo/mock over the in-memory Dodo.
 * Only under STARLOG_PAY=mock outside production; only the buyer's own session.
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");
const SIGNING = "signing-secret-for-dodo-mock-0123456789";
const OWNER_CODE = "owner-code-for-dodo-mock-0123456789";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  for (const [name, value] of Object.entries({
    STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_SIGNING_SECRET: SIGNING, STARLOG_OWNER_CODE: OWNER_CODE,
    NEXT_PUBLIC_LOCALES_PREVIEW: "en", STARLOG_INTL_PROVIDER: "dodo", STARLOG_INTL_PAY: "owner",
  })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  resetDailyStore();
  mockDodo.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

let ipSeq = 0;
async function buyer(name = "alice"): Promise<Browser> {
  const b = browser(`198.51.100.${++ipSeq % 250}`);
  await loginAs(b, name);
  b.jar.set(OWNER_COOKIE, await ownerCookie(SIGNING, T0, OWNER_CODE));
  return b;
}
async function placeOrder(b: Browser): Promise<{ orderId: string; sessionId: string }> {
  const res = await b.send(ordersPost, "/api/pay/orders", { body: { productId: "tarot", returnTo: "/en/now", ack: true, locale: "en" }, origin: true });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { orderId: string; redirectUrl: string };
  expect(new URL(body.redirectUrl).pathname).toBe("/en/pay/mock");
  return { orderId: body.orderId, sessionId: new URL(body.redirectUrl).searchParams.get("session")! };
}
const press = (b: Browser, session: string, action: string) => b.send(mockPost, "/api/pay/dodo/mock", { body: { session, action }, origin: true });

describe("POST /api/pay/dodo/mock", () => {
  it("pay: the mock's checkout is paid, the buyer goes to /en/pay/success?order=, and the confirm route finds it paid", async () => {
    useTestDb();
    const b = await buyer();
    const { orderId, sessionId } = await placeOrder(b);
    const res = await press(b, sessionId, "pay");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ redirectUrl: `/en/pay/success?order=${orderId}` });
    const confirmed = await b.send(confirmPost, "/api/pay/dodo/confirm", { body: { orderId }, origin: true });
    expect(await confirmed.json()).toMatchObject({ status: "paid", orderId });
  });

  it("cancel: back to /en/pay/fail?order= and nothing is paid", async () => {
    const db = useTestDb();
    const b = await buyer();
    const { orderId, sessionId } = await placeOrder(b);
    expect(await (await press(b, sessionId, "cancel")).json()).toEqual({ redirectUrl: `/en/pay/fail?order=${orderId}` });
    expect(await db.prepare("SELECT status FROM orders WHERE id = ?").bind(orderId).first()).toEqual({ status: "created" });
  });

  it("another member's session is refused, and so is a malformed one or no sign-in", async () => {
    useTestDb();
    const { sessionId } = await placeOrder(await buyer());
    const other = await buyer("bob");
    expect((await press(other, sessionId, "pay")).status).toBe(403);
    expect((await press(other, "cks_live_1", "pay")).status).toBe(400);
    expect((await press(other, sessionId, "refund")).status).toBe(400);
    expect((await press(browser("198.51.100.251"), sessionId, "pay")).status).toBe(401);
  });

  it("is a bare 404 without the mock provider or on a production deploy", async () => {
    useTestDb();
    const b = await buyer();
    const { sessionId } = await placeOrder(b);
    vi.stubEnv("NODE_ENV", "production");
    expect((await press(b, sessionId, "pay")).status).toBe(404);
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("STARLOG_PAY", "");
    expect((await press(b, sessionId, "pay")).status).toBe(404);
  });
});
