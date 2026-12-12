import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { setTestDb } from "@/lib/db";
import { mockDodo } from "@/lib/pay/providers/dodoMock";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { OWNER_COOKIE, ownerCookie } from "@/lib/security/owner";
import { browser, loginAs, useTestDb, type Browser } from "@/lib/testing/p4";
import { POST as review } from "../../auth/review/route";
import { GET as status } from "./status/route";

/**
 * GET /api/pay/intl/status (plan 2026-12-07 task 7.1, design 10): whether this caller may buy an English reading now, by
 * intlSalesOpen with the caller's owner pass or review account, the expression the order route uses. The English checkout asks
 * it because no English page may import lib/pay; the orders API stays the real gate (NOT_AVAILABLE).
 */

const T0 = Date.parse("2026-12-09T03:00:00Z");
const SIGNING = "signing-secret-for-intl-status-0123456789";
const OWNER_CODE = "owner-code-for-intl-status-0123456789";
const REVIEW_ID = "card-review";
const REVIEW_PASSWORD = "correct-horse-battery-staple-78";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  for (const [name, value] of Object.entries({
    STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_SIGNING_SECRET: SIGNING, STARLOG_OWNER_CODE: OWNER_CODE,
    NEXT_PUBLIC_LOCALES_PREVIEW: "en", STARLOG_INTL_PROVIDER: "dodo", STARLOG_INTL_PAY: "", REVIEW_LOGIN_ID: REVIEW_ID, REVIEW_LOGIN_PASSWORD: REVIEW_PASSWORD,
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
const visitor = () => browser(`198.51.100.${++ipSeq % 250}`);
async function member(name = "alice"): Promise<Browser> {
  const b = visitor();
  await loginAs(b, name);
  return b;
}
async function withOwnerPass(b: Browser): Promise<Browser> {
  b.jar.set(OWNER_COOKIE, await ownerCookie(SIGNING, T0, OWNER_CODE));
  return b;
}
async function reviewer(): Promise<Browser> {
  const b = visitor();
  expect((await b.send(review, "/api/auth/review", { body: { id: REVIEW_ID, password: REVIEW_PASSWORD }, origin: true })).status).toBe(200);
  return b;
}

async function asked(b: Browser): Promise<{ status: number; body: unknown; cache: string | null }> {
  const res = await b.send(status, "/api/pay/intl/status");
  return { status: res.status, body: await res.json(), cache: res.headers.get("cache-control") };
}

describe("GET /api/pay/intl/status", () => {
  it("STARLOG_INTL_PAY unset (or off, or any other value): closed for everyone, the owner pass and the review account too, never stored", async () => {
    useTestDb();
    const callers = [visitor(), await member(), await withOwnerPass(await member("owner-member")), await reviewer()];
    for (const value of ["", "off", "yes"]) {
      vi.stubEnv("STARLOG_INTL_PAY", value);
      for (const b of callers) {
        const answer = await asked(b);
        expect(answer, value).toMatchObject({ status: 200, body: { open: false } });
        expect(answer.cache, value).toMatch(/no-store/);
      }
    }
  });

  it("`owner`: open only with the owner pass or as the review account; an ordinary member and a visitor see it closed", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    useTestDb();
    expect((await asked(visitor())).body).toEqual({ open: false });
    expect((await asked(await member())).body).toEqual({ open: false });
    expect((await asked(await withOwnerPass(await member("owner-member")))).body).toEqual({ open: true });
    expect((await asked(await withOwnerPass(visitor()))).body).toEqual({ open: true });
    expect((await asked(await reviewer())).body).toEqual({ open: true });
  });

  it("`on` with live Dodo keys on a production deploy: open for an ordinary member; with test keys only for the owner pass", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "on");
    vi.stubEnv("STARLOG_ACCOUNT_SECRET", "account-secret-for-intl-status-0123456789");
    useTestDb();
    const b = await member();
    const owner = await withOwnerPass(await member("owner-member"));
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("STARLOG_PAY", "");
    vi.stubEnv("DODO_PAYMENTS_API_KEY", "dodo-key-for-intl-status");
    for (const browserOf of [b, owner]) browserOf.jar.set("__Host-sl_sid", browserOf.jar.get("sl_sid")!);
    vi.stubEnv("DODO_ENV", "live_mode");
    expect((await asked(b)).body).toEqual({ open: true });
    vi.stubEnv("DODO_ENV", "test_mode");
    expect((await asked(b)).body).toEqual({ open: false });
    expect((await asked(owner)).body).toEqual({ open: true });
  });

  it("the Korean rollback (STARLOG_PAYMENTS paused) closes it, owner pass included", async () => {
    vi.stubEnv("STARLOG_INTL_PAY", "owner");
    vi.stubEnv("STARLOG_PAYMENTS", "paused");
    useTestDb();
    expect((await asked(await withOwnerPass(visitor()))).body).toEqual({ open: false });
  });
});
