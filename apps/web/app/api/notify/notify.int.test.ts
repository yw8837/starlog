import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setTestDb } from "@/lib/db";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import type { TestD1 } from "@/lib/db/testing/sqliteD1";
import { OWNER_COOKIE } from "@/lib/security/owner";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { POST as notify } from "./route";
import { POST as unsubscribe } from "./unsubscribe/route";

/** POST /api/notify and /api/notify/unsubscribe (plan 2026-12-07 task 1.3, design 4.6). */

const T0 = Date.parse("2026-12-07T03:00:00Z");
const MIN = 60_000;
const EMAIL = "Reader.Notify@Example.com";
const STORED = "reader.notify@example.com";
const SIGNUP = { email: EMAIL, productId: "tarot", locale: "en", sourcePath: "/en/pricing", consent: true };

let ipSeq = 0;
const nextIp = () => `198.51.100.${++ipSeq}`;

type Handler = (request: Request) => Promise<Response>;

/** A JSON POST from our own pages (unless `origin: false`), from one network. */
const send = (handler: Handler, path: string, body: unknown, init: { ip?: string; origin?: boolean; headers?: Record<string, string> } = {}) =>
  handler(
    new Request(`http://localhost${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cf-connecting-ip": init.ip ?? nextIp(),
        ...(init.origin === false ? {} : { origin: "http://localhost" }),
        ...init.headers,
      },
      body: JSON.stringify(body),
    }),
  );

const signup = (body: unknown = SIGNUP, init?: Parameters<typeof send>[3]) => send(notify, "/api/notify", body, init);
const unsub = (token: unknown, init?: Parameters<typeof send>[3]) => send(unsubscribe, "/api/notify/unsubscribe", { token }, init);

const rows = async (db: TestD1) => (await db.prepare("SELECT * FROM launch_notify ORDER BY product_id").all<Record<string, unknown>>()).results;

let db: TestD1;
const logged: unknown[][] = [];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "1");
  vi.stubEnv("TURNSTILE_SITE_KEY", "");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  resetMemoryLimiter();
  db = migratedTestD1();
  setTestDb(db);
  logged.length = 0;
  // Every method the console has (log, info, warn, error, debug, dir, table, trace, …), not a list that can miss one.
  const methods = console as unknown as Record<string, unknown>;
  for (const name of Object.getOwnPropertyNames(console)) {
    if (typeof methods[name] === "function") vi.spyOn(methods as Record<string, (...args: unknown[]) => unknown>, name).mockImplementation((...args: unknown[]) => void logged.push(args));
  }
});

afterEach(() => {
  // The email reaches no log line, whatever the test did: as typed, stored, or URL-encoded.
  const text = JSON.stringify(logged).toLowerCase();
  for (const form of [STORED, encodeURIComponent(STORED)]) expect(text).not.toContain(form);
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the log check of these tests", () => {
  it("catches every console method, the rarer ones too, and the URL-encoded form of the email", () => {
    console.dir({ seen: "dir" });
    console.table([{ seen: "table" }]);
    console.trace("trace");
    const text = JSON.stringify(logged);
    for (const seen of ["dir", "table", "trace"]) expect(text, seen).toContain(seen);
    expect(encodeURIComponent(STORED)).toBe("reader.notify%40example.com");
    logged.length = 0;
  });
});

describe("POST /api/notify", () => {
  it("is 404 and writes nothing while NEXT_PUBLIC_EN_NOTIFY is off", async () => {
    vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "");
    const res = await signup();
    expect(res.status).toBe(404);
    expect(await rows(db)).toEqual([]);
  });

  it("stores one row (email trimmed and in lower case, a random unsubscribe token) and answers without the email", async () => {
    const res = await signup({ ...SIGNUP, email: `  ${EMAIL} ` });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ ok: true });
    expect(text.toLowerCase()).not.toContain(STORED);
    const [row, ...rest] = await rows(db);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({
      email: STORED, locale: "en", product_id: "tarot", source_path: "/en/pricing", consent_at: T0, created_at: T0, unsubscribed_at: null, notified_at: null,
    });
    expect(row!.unsubscribe_token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("answers a duplicate (same email and product) the same 200 and writes nothing; another product is a row of its own", async () => {
    const first = await signup();
    const before = await rows(db);
    vi.setSystemTime(T0 + MIN);
    const again = await signup({ ...SIGNUP, email: STORED, sourcePath: "/en/now" });
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual(await first.json());
    expect(await rows(db)).toEqual(before);
    expect((await signup({ ...SIGNUP, productId: "saju" })).status).toBe(200);
    expect((await rows(db)).map((r) => r.product_id)).toEqual(["saju", "tarot"]);
  });

  it("takes a new consent after an unsubscribe: the same email and product again clears unsubscribed_at and stamps the consent anew, with the same 200", async () => {
    await signup();
    const token = String((await rows(db))[0]!.unsubscribe_token);
    vi.setSystemTime(T0 + MIN);
    await unsub(token);
    expect((await rows(db))[0]).toMatchObject({ unsubscribed_at: T0 + MIN, consent_at: T0 });
    vi.setSystemTime(T0 + 2 * MIN);
    const again = await signup({ ...SIGNUP, sourcePath: "/en/now" });
    expect([again.status, await again.json()]).toEqual([200, { ok: true }]);
    const [row, ...rest] = await rows(db);
    expect(rest).toEqual([]);
    expect(row).toMatchObject({ unsubscribed_at: null, consent_at: T0 + 2 * MIN, created_at: T0, unsubscribe_token: token, source_path: "/en/pricing" });
  });

  it("refuses a body without consent, a malformed email, an unknown product, any locale but English, and a source that is not a path (400)", async () => {
    for (const body of [
      { email: SIGNUP.email, productId: SIGNUP.productId, locale: SIGNUP.locale, sourcePath: SIGNUP.sourcePath },
      { ...SIGNUP, consent: false },
      { ...SIGNUP, email: "not-an-email" },
      { ...SIGNUP, email: "reader@" },
      { ...SIGNUP, email: `${"a".repeat(250)}@example.com` },
      // The form's own check lets these through (components/notify/NotifyForm.en.tsx); the server is the one that refuses.
      ...["a@b.c", "a..b@example.com", "josé@example.com", "first.last.@example.com", "a@b_c.com"].map((email) => ({ ...SIGNUP, email })),
      { ...SIGNUP, productId: "grade-why" },
      { ...SIGNUP, locale: "fr" },
      // The form is on English pages only (design 4.6): no other locale of the site signs up.
      { ...SIGNUP, locale: "ko" },
      { ...SIGNUP, locale: "ja" },
      { ...SIGNUP, locale: "zh-hant" },
      { ...SIGNUP, sourcePath: "https://elsewhere.example/" },
      { ...SIGNUP, sourcePath: "/en/pricing?email=x" },
    ]) {
      const res = await signup(body);
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect((await res.text()).toLowerCase()).not.toContain(STORED);
    }
    expect(await rows(db)).toEqual([]);
  });

  it("refuses other sites (403) and, with Turnstile on, a request without its token (403 BOT_CHECK)", async () => {
    expect((await signup(SIGNUP, { origin: false })).status).toBe(403);
    vi.stubEnv("TURNSTILE_SITE_KEY", "site-key-for-tests");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key-for-tests");
    const res = await signup();
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: "BOT_CHECK", siteKey: "site-key-for-tests" });
    expect(await rows(db)).toEqual([]);
  });

  it("allows 5 a minute per network, then 429 RATE_LIMIT until the minute is over", async () => {
    const ip = "203.0.113.77";
    for (const productId of ["tarot", "saju", "tarot-deep", "match", "newyear-2027"]) expect((await signup({ ...SIGNUP, productId }, { ip })).status).toBe(200);
    const limited = await signup({ ...SIGNUP, productId: "set-2027" }, { ip });
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ code: "RATE_LIMIT" });
    expect((await signup({ ...SIGNUP, productId: "set-2027" })).status).toBe(200);
    vi.setSystemTime(T0 + MIN);
    expect((await signup({ ...SIGNUP, email: "other@example.com" }, { ip })).status).toBe(200);
  });

  it("with Turnstile on, asks a request without a token for the challenge before the limiter (no Siteverify, nothing written): that round spends no slot, and the 5 a minute holds for requests with one", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "site-key-for-tests");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key-for-tests");
    const siteverify = vi.fn(async () => new Response(JSON.stringify({ success: true, hostname: "localhost" }), { headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", siteverify);
    const ip = "203.0.113.88";
    for (let i = 0; i < 8; i++) {
      const asked = await signup(SIGNUP, { ip });
      expect(asked.status, String(i)).toBe(403);
      expect(await asked.json(), String(i)).toMatchObject({ code: "BOT_CHECK", siteKey: "site-key-for-tests" });
    }
    expect(siteverify).not.toHaveBeenCalled();
    const token = { "x-turnstile-token": "token-for-tests" };
    for (const productId of ["tarot", "saju", "tarot-deep", "match", "newyear-2027"]) expect((await signup({ ...SIGNUP, productId }, { ip, headers: token })).status, productId).toBe(200);
    const limited = await signup({ ...SIGNUP, productId: "set-2027" }, { ip, headers: token });
    expect(limited.status).toBe(429);
    expect(siteverify).toHaveBeenCalledTimes(5);
    expect(await rows(db)).toHaveLength(5);
  });

  it("with Turnstile on, still counts every other request without a token: another site's, or one with a cookie that may be the owner pass", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "site-key-for-tests");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret-key-for-tests");
    const away = "203.0.113.91";
    for (let i = 0; i < 5; i++) expect(await (await signup(SIGNUP, { ip: away, origin: false })).json(), String(i)).toMatchObject({ code: "FORBIDDEN" });
    expect((await signup(SIGNUP, { ip: away, origin: false })).status).toBe(429);
    const cookied = "203.0.113.92";
    const cookie = { cookie: `${OWNER_COOKIE}=not-a-real-pass` };
    for (let i = 0; i < 5; i++) expect(await (await signup(SIGNUP, { ip: cookied, headers: cookie })).json(), String(i)).toMatchObject({ code: "BOT_CHECK" });
    expect((await signup(SIGNUP, { ip: cookied, headers: cookie })).status).toBe(429);
    expect(await rows(db)).toEqual([]);
  });
});

describe("POST /api/notify/unsubscribe", () => {
  const tokenOf = async (productId: string) =>
    (await db.prepare("SELECT unsubscribe_token AS t FROM launch_notify WHERE product_id = ?").bind(productId).first<{ t: string }>())!.t;

  it("stamps unsubscribed_at once, on every row of that email, and leaves other emails alone", async () => {
    await signup();
    await signup({ ...SIGNUP, productId: "saju" });
    await signup({ ...SIGNUP, email: "other@example.com", productId: "match" });
    vi.setSystemTime(T0 + MIN);
    const res = await unsub(await tokenOf("tarot"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    vi.setSystemTime(T0 + 2 * MIN);
    expect((await unsub(await tokenOf("saju"))).status).toBe(200);
    expect((await rows(db)).map((r) => [r.product_id, r.unsubscribed_at])).toEqual([["match", null], ["saju", T0 + MIN], ["tarot", T0 + MIN]]);
  });

  it("answers an unknown token exactly as a known one, and still works with the form switched off", async () => {
    await signup();
    const known = await unsub(await tokenOf("tarot"));
    const unknown = await unsub("A".repeat(43));
    expect([unknown.status, await unknown.text()]).toEqual([known.status, await known.text()]);
    vi.stubEnv("NEXT_PUBLIC_EN_NOTIFY", "");
    expect((await unsub("B".repeat(43))).status).toBe(200);
  });

  it("refuses a missing or odd token (400) and other sites (403)", async () => {
    for (const token of [undefined, 42, "", "../etc", "x".repeat(200)]) expect((await unsub(token)).status, String(token)).toBe(400);
    expect((await unsub("A".repeat(43), { origin: false })).status).toBe(403);
  });
});
