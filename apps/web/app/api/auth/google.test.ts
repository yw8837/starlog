import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { meStatusMessage } from "@/app/(ko)/me/meStatus";
import { loginMessage } from "@/lib/account/loginMessage";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { grantSignupGift, reserveUnlock } from "@/lib/pay/ledger";
import { mockToss } from "@/lib/pay/tossMock";
import { LIMITS_PER_MINUTE, resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, buy, loginAs, me, startUrl, useTestDb, type Browser } from "@/lib/testing/p4";
import { POST as deleteIntent } from "../account/delete-intent/route";
import { GET as meGet } from "../me/route";
import { POST as ownerPost } from "../owner/route";
import { POST as ordersPost } from "../pay/orders/route";
import { POST as agePost } from "./age/route";
import { GET as callback } from "./google/callback/route";
import { GET as start } from "./google/start/route";
import { GET as kakaoStart } from "./kakao/start/route";
import { POST as logout } from "./logout/route";

const T0 = Date.parse("2026-10-07T03:00:00Z");
const CLIENT_ID = "1234-test.apps.googleusercontent.com";
const KAKAOTALK = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 KAKAOTALK 10.8.0";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  vi.stubEnv("STARLOG_PAYMENTS", "on");
  vi.stubEnv("STARLOG_GOOGLE", "mock");
  vi.stubEnv("STARLOG_KAKAO", "mock");
  vi.stubEnv("STARLOG_PAY", "mock");
  vi.stubEnv("STARLOG_OWNER_CODE", "owner-code-for-tests-0001");
  vi.stubEnv("GOOGLE_CLIENT_ID", "");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
  resetMemoryLimiter();
  mockToss.reset();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The 만 14세 check as /login's Google button does it: Kakao's POST, with provider "google". `mockUser` picks the mock Google account. */
async function googleStartUrl(b: Browser, returnTo = "/tarot/result", mockUser?: string): Promise<string> {
  const res = await b.send(agePost, "/api/auth/age", { body: { ageConfirmed: true, returnTo, provider: "google" }, origin: true });
  if (res.status !== 200) throw new Error(`age check answered ${res.status}`);
  const { url } = (await res.json()) as { url: string };
  return mockUser ? `${url}&mockUser=${encodeURIComponent(mockUser)}` : url;
}

/** Logs in through the mock Google flow (STARLOG_GOOGLE=mock); returns the callback's 303. */
async function googleLoginAs(b: Browser, name = "alice", returnTo = "/tarot/result"): Promise<Response> {
  const started = await b.send(start, await googleStartUrl(b, returnTo, name));
  const location = started.headers.get("location");
  if (!location?.includes("/api/auth/google/callback")) throw new Error(`login did not reach the callback: ${started.status} ${location}`);
  return b.send(callback, location);
}

/** From here the real Google flow (Google's answers are stubbed per test). */
function realGoogle(): void {
  vi.stubEnv("STARLOG_GOOGLE", "");
  vi.stubEnv("GOOGLE_CLIENT_ID", CLIENT_ID);
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "client-secret");
}

const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
const idToken = (claims: Record<string, unknown>) => `${part({ alg: "RS256", typ: "JWT" })}.${part(claims)}.c2ln`;
const claimsFor = (sub: string, nonce: string) => ({ iss: "https://accounts.google.com", aud: CLIENT_ID, sub, nonce, iat: T0 / 1000, exp: T0 / 1000 + 3600 });

/** The same request from KakaoTalk's in-app browser (or another app's: `userAgent`), with this browser's cookies. */
function fromKakaoTalk(b: Browser, url: string, userAgent = KAKAOTALK): Request {
  const cookie = [...b.jar].map(([name, value]) => `${name}=${value}`).join("; ");
  return new Request(new URL(url, "http://localhost"), { headers: { cookie, "cf-connecting-ip": "198.51.100.250", "user-agent": userAgent } });
}

const one = (db: D1Binding, sql: string) => db.prepare(sql).first();

describe("Google login", () => {
  it("asks for the 만 14세 check first, taking it from the same POST as Kakao's with provider google", async () => {
    useTestDb();
    const b = browser();
    expect((await b.send(start, "/api/auth/google/start?returnTo=%2Fme")).headers.get("location")).toBe("http://localhost/login?next=%2Fme");
    const url = await googleStartUrl(b, "/me");
    expect(url).toMatch(/^\/api\/auth\/google\/start\?returnTo=%2Fme&age=[^&]+$/);
    expect((await b.send(agePost, "/api/auth/age", { body: { ageConfirmed: true, returnTo: "/me", provider: "line" }, origin: true })).status).toBe(400);
    expect((await b.send(start, url.replace(/age=[^&]+/, "age=forged"))).headers.get("location")).toBe("http://localhost/login?next=%2Fme");
    expect((await b.send(start, url)).headers.get("location")).toContain("/api/auth/google/callback?code=");
  });

  it("goes to Google with the state, an OpenID nonce and a PKCE S256 challenge, and trades the code with the matching verifier", async () => {
    useTestDb();
    realGoogle();
    const b = browser();
    const google = new URL((await b.send(start, await googleStartUrl(b, "/me"))).headers.get("location")!);
    expect(google.origin + google.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(google.searchParams.get("scope")).toBe("openid");
    expect(google.searchParams.get("code_challenge_method")).toBe("S256");
    expect(google.searchParams.has("prompt")).toBe(false);
    expect(b.jar.has("sl_oauth")).toBe(true);
    const sent: { form?: URLSearchParams } = {};
    vi.stubGlobal("fetch", async (url: string | URL | Request, init?: RequestInit) => {
      if (String(url) !== "https://oauth2.googleapis.com/token") throw new TypeError(`unexpected fetch ${String(url)}`);
      sent.form = new URLSearchParams(init?.body as URLSearchParams);
      return Response.json({ access_token: "at", id_token: idToken(claimsFor("109876543210987654321", google.searchParams.get("nonce")!)) });
    });
    const done = await b.send(callback, `/api/auth/google/callback?code=google-code&state=${google.searchParams.get("state")}`);
    expect(done.headers.get("location")).toBe("http://localhost/me?login=ok");
    expect(b.jar.has("sl_sid")).toBe(true);
    expect(b.jar.has("sl_oauth")).toBe(false);
    const verifier = sent.form!.get("code_verifier")!;
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(createHash("sha256").update(verifier).digest("base64url")).toBe(google.searchParams.get("code_challenge"));
    expect(sent.form!.get("code")).toBe("google-code");
    expect((await me(b)).user).toMatchObject({ nickname: "별손님", gift: null, google: true });
  });

  it("refuses an ID token minted for another sign-in, and logs nobody in", async () => {
    useTestDb();
    realGoogle();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const b = browser();
    const google = new URL((await b.send(start, await googleStartUrl(b, "/me"))).headers.get("location")!);
    vi.stubGlobal("fetch", async () => Response.json({ access_token: "at", id_token: idToken(claimsFor("109876543210987654321", "someone-elses-nonce")) }));
    const done = await b.send(callback, `/api/auth/google/callback?code=google-code&state=${google.searchParams.get("state")}`);
    expect(done.headers.get("location")).toBe("http://localhost/me?login=failed");
    expect(b.jar.has("sl_sid")).toBe(false);
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ evt: "auth.google_failed", step: "id_token", status: 200 }));
  });

  it("logs in to an account of its own (별손님, marked google in /api/me), with no signup gift (removed, owner 2026-10-14 evening)", async () => {
    const db = useTestDb();
    const b = browser();
    expect((await googleLoginAs(b, "alice")).headers.get("location")).toBe("http://localhost/tarot/result?login=ok");
    expect(await me(b)).toEqual({
      payments: true,
      login: true,
      owner: false,
      user: { nickname: "별손님", gift: null, unused: [], opening: [], google: true },
    });
    const { kakao_key: key } = (await db.prepare("SELECT kakao_key FROM users").first<{ kakao_key: string }>())!;
    expect(key).toMatch(/^google:[A-Za-z0-9_-]{43}$/);
    expect(key).not.toContain("alice");
    expect((await b.send(logout, "/api/auth/logout", { method: "POST", origin: true })).status).toBe(200);
    await googleLoginAs(b, "alice");
    expect((await me(b)).user?.gift).toBeNull();
    expect(await one(db, "SELECT COUNT(*) AS n FROM users")).toEqual({ n: 1 });
    expect(await one(db, "SELECT COUNT(*) AS n FROM ledger WHERE kind = 'grant'")).toEqual({ n: 0 });
  });

  it("keeps a Kakao account and a Google account apart: two accounts (no linking), and no gift for either (the double gift is why it went)", async () => {
    const db = useTestDb();
    await loginAs(browser("198.51.100.40"), "alice");
    await googleLoginAs(browser("198.51.100.41"), "alice");
    expect(await one(db, "SELECT COUNT(*) AS n FROM users")).toEqual({ n: 2 });
    expect(await one(db, "SELECT COUNT(*) AS n FROM gift_claims")).toEqual({ n: 0 });
  });

  it("marks a Google account holding any payment record in /api/me (paymentRecords, an opened purchase's too: the English page leaves its deletion to the Korean one), and never a Kakao account", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.42");
    await googleLoginAs(b, "alice");
    expect((await me(b)).user).not.toHaveProperty("paymentRecords");
    await buy(b);
    expect((await me(b)).user).toMatchObject({ paymentRecords: true });
    // Opened: nothing unopened or being opened is left, the payment record still is.
    const { id: userId } = (await db.prepare("SELECT id FROM users").first<{ id: string }>())!;
    const opening = await reserveUnlock(db, { userId, productId: "tarot", currency: "paid", now: T0, payMode: "mock" });
    if (!opening.ok) throw new Error("not reserved");
    await db.prepare("UPDATE unlocks SET status = 'delivered' WHERE id = ?").bind(opening.unlockId).run();
    expect((await me(b)).user).toMatchObject({ unused: [], opening: [], paymentRecords: true });
    const k = browser("198.51.100.43");
    await loginAs(k, "bob");
    await buy(k);
    expect((await me(k)).user).not.toHaveProperty("paymentRecords");
  });

  it("marks a Google account whose checkout was opened and left (an order, no payment) too: that order is kept 5 years after a deletion, which only the Korean sheet says (review round 2)", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.44");
    await googleLoginAs(b, "alice");
    const order = await b.send(ordersPost, "/api/pay/orders", { body: { productId: "tarot", returnTo: "/tarot/result", ack: true }, origin: true });
    expect(order.status).toBe(200);
    expect(await one(db, "SELECT COUNT(*) AS n FROM orders")).toEqual({ n: 1 });
    expect(await one(db, "SELECT COUNT(*) AS n FROM payments")).toEqual({ n: 0 });
    expect((await me(b)).user).toMatchObject({ unused: [], opening: [], paymentRecords: true });
  });

  it("answers /api/me when the order check fails, as if the account held an order: the English page leaves the deletion to the Korean one, nothing else changes", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.45");
    await googleLoginAs(b, "alice");
    const before = await me(b);
    expect(before.user).not.toHaveProperty("paymentRecords");
    const prepare = db.prepare;
    vi.spyOn(db, "prepare").mockImplementation((sql: string) =>
      sql === "SELECT 1 AS x FROM orders WHERE user_id = ? AND locale = ? LIMIT 1" ? ({ bind: () => ({ first: () => Promise.reject(new Error("D1_ERROR")) }) } as unknown as ReturnType<typeof prepare>) : prepare(sql),
    );
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await b.send(meGet, "/api/me");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ...before, user: { ...before.user, paymentRecords: true } });
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ evt: "me.orders_failed", error: "Error" }));
  });

  it("while paused, logs existing Google accounts in and creates none", async () => {
    const db = useTestDb();
    const alice = browser("198.51.100.20");
    await googleLoginAs(alice, "alice");
    expect((await alice.send(logout, "/api/auth/logout", { method: "POST", origin: true })).status).toBe(200);
    vi.stubEnv("STARLOG_PAYMENTS", "paused");
    expect((await googleLoginAs(alice, "alice")).headers.get("location")).toBe("http://localhost/tarot/result?login=ok");
    const bob = browser("198.51.100.21");
    expect((await googleLoginAs(bob, "bob")).headers.get("location")).toBe("http://localhost/tarot/result?login=closed");
    expect(await one(db, "SELECT COUNT(*) AS n FROM users")).toEqual({ n: 1 });
  });

  it("stays closed while payments are off, and opens for the owner pass in owner mode", async () => {
    useTestDb();
    vi.stubEnv("STARLOG_PAYMENTS", "off");
    const visitor = browser("198.51.100.30");
    expect((await visitor.send(start, await googleStartUrl(visitor, "/me"))).headers.get("location")).toBe("http://localhost/me?login=closed");
    vi.stubEnv("STARLOG_PAYMENTS", "owner");
    expect((await visitor.send(start, await googleStartUrl(visitor, "/me"))).headers.get("location")).toBe("http://localhost/me?login=closed");
    const owner = browser("198.51.100.1");
    expect((await owner.send(ownerPost, "/api/owner", { body: { code: "owner-code-for-tests-0001" }, origin: true })).status).toBe(200);
    expect((await googleLoginAs(owner, "owner")).headers.get("location")).toBe("http://localhost/tarot/result?login=ok");
    expect(await me(owner)).toMatchObject({ payments: true, login: true, owner: true, user: { gift: null, google: true } });
  });

  it("refuses a callback whose state belongs to another browser, or was issued for Kakao", async () => {
    useTestDb();
    const first = browser("198.51.100.50");
    const location = (await first.send(start, await googleStartUrl(first, "/me", "bob"))).headers.get("location")!;
    const other = browser("198.51.100.51");
    expect((await other.send(callback, location)).headers.get("location")).toBe("http://localhost/login?login=failed");
    expect(other.jar.has("sl_sid")).toBe(false);
    // Kakao's start keeps no nonce or PKCE verifier with its state.
    const kakao = new URL((await first.send(kakaoStart, await startUrl(first, "/me", "bob"))).headers.get("location")!, "http://localhost");
    expect((await first.send(callback, `/api/auth/google/callback?code=mock%3Abob&state=${kakao.searchParams.get("state")}`)).headers.get("location")).toBe(
      "http://localhost/login?login=failed",
    );
    expect(first.jar.has("sl_sid")).toBe(false);
  });

  it("sends the callback of someone logged in already home, and says unavailable on the login screen while accounts cannot be read (home while payments are off: /login is a 404 then)", async () => {
    useTestDb();
    const b = browser("198.51.100.54");
    const location = (await b.send(start, await googleStartUrl(b, "/me", "bob"))).headers.get("location")!;
    expect((await b.send(callback, location)).headers.get("location")).toBe("http://localhost/me?login=ok");
    expect((await b.send(callback, location)).headers.get("location")).toBe("http://localhost/?login=failed");
    expect((await me(b)).user).not.toBeNull();
    setTestDb(null);
    vi.spyOn(console, "error").mockImplementation(() => {});
    const at = async () => (await browser("198.51.100.55").send(callback, "/api/auth/google/callback?code=c&state=s")).headers.get("location");
    expect(await at()).toBe("http://localhost/login?login=unavailable");
    vi.stubEnv("STARLOG_PAYMENTS", "off");
    expect(await at()).toBe("http://localhost/?login=unavailable");
  });

  it("sends a failure that has no page to return to to the login screen in its returnTo's language: the English one while English is routed, else the Korean one (plan 2026-12-02 Stage 1.6, R6)", async () => {
    useTestDb();
    const b = browser("198.51.100.52");
    // A state Kakao's start issued carries its returnTo but no nonce or PKCE verifier: the Google callback fails it.
    const failed = async (returnTo: string) => {
      const kakao = new URL((await b.send(kakaoStart, await startUrl(b, returnTo, "bob"))).headers.get("location")!, "http://localhost");
      return (await b.send(callback, `/api/auth/google/callback?code=mock%3Abob&state=${kakao.searchParams.get("state")}`)).headers.get("location");
    };
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(await failed("/en")).toBe("http://localhost/en/login?login=failed");
    expect(await failed("/en/login?next=%2Fen")).toBe("http://localhost/en/login?login=failed");
    expect(await failed("/me")).toBe("http://localhost/login?login=failed");
    // a state that is not this browser's has no returnTo to read: the Korean login screen
    const location = (await b.send(start, await googleStartUrl(b, "/en", "bob"))).headers.get("location")!;
    expect((await browser("198.51.100.53").send(callback, location)).headers.get("location")).toBe("http://localhost/login?login=failed");
    // a build that does not route English sends /en to the Korean 404: the Korean login screen
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(await failed("/en")).toBe("http://localhost/login?login=failed");
    expect(b.jar.has("sl_sid")).toBe(false);
  });

  it("keeps a callback that matches no login on the English host: its own /login, the English one", async () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES", "en");
    useTestDb();
    const at = async () => (await callback(new Request("https://starlog.studioyeolmae.com/api/auth/google/callback?code=c&state=s"))).headers.get("location");
    expect(await at()).toBe("https://starlog.studioyeolmae.com/login?login=failed");
    setTestDb(null);
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await at()).toBe("https://starlog.studioyeolmae.com/login?login=unavailable");
  });

  it("comes back with login=cancel when consent was declined at Google", async () => {
    useTestDb();
    const b = browser();
    const location = new URL((await b.send(start, await googleStartUrl(b, "/me"))).headers.get("location")!, "http://localhost");
    const res = await b.send(callback, `/api/auth/google/callback?error=access_denied&state=${location.searchParams.get("state")}`);
    expect(res.headers.get("location")).toBe("http://localhost/me?login=cancel");
  });

  it("keeps the home for someone logged in here who gives up switching accounts from the login screen", async () => {
    useTestDb();
    const b = browser("198.51.100.58");
    await googleLoginAs(b, "bob");
    const location = new URL((await b.send(start, await googleStartUrl(b, "/", "carol"))).headers.get("location")!, "http://localhost");
    expect((await b.send(callback, `/api/auth/google/callback?error=access_denied&state=${location.searchParams.get("state")}`)).headers.get("location")).toBe(
      "http://localhost/?login=cancel",
    );
    expect((await me(b)).user).not.toBeNull();
  });

  it("sends a login that does not start, with only the home to come back to, to the login screen with the reason, as the callback does: the English one from /en while English is routed; the home once logged in, or while payments are off", async () => {
    useTestDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const b = browser("198.51.100.59");
    const at = async (returnTo = "%2F") => (await b.send(start, `/api/auth/google/start?returnTo=${returnTo}`)).headers.get("location");
    vi.stubEnv("STARLOG_PAYMENTS", "owner");
    expect(await at()).toBe("http://localhost/login?login=closed");
    expect(await at("%2Fen")).toBe("http://localhost/en/login?login=closed");
    // a page to come back to is kept
    expect(await at("%2Fme")).toBe("http://localhost/me?login=closed");
    vi.stubEnv("STARLOG_PAYMENTS", "off");
    expect(await at()).toBe("http://localhost/?login=closed");
    vi.stubEnv("STARLOG_PAYMENTS", "on");
    vi.stubEnv("STARLOG_GOOGLE", "");
    expect(await at()).toBe("http://localhost/login?login=unavailable");
    vi.stubEnv("STARLOG_GOOGLE", "mock");
    await googleLoginAs(b, "bob");
    vi.stubEnv("STARLOG_PAYMENTS", "owner");
    expect(await at()).toBe("http://localhost/?login=closed");
    vi.stubEnv("STARLOG_PAYMENTS", "on");
    resetMemoryLimiter();
    for (let i = 0; i < LIMITS_PER_MINUTE.AUTH_LIMITER; i++) await at("%2Fme");
    expect(await at()).toBe("http://localhost/login?login=busy");
    setTestDb(null);
    expect(await browser("198.51.100.60").send(start, "/api/auth/google/start?returnTo=%2F").then((res) => res.headers.get("location"))).toBe(
      "http://localhost/login?login=unavailable",
    );
  });

  it("says busy, not unavailable, when this network asked too often", async () => {
    useTestDb();
    const b = browser("198.51.100.56");
    const at = async () => (await b.send(callback, "/api/auth/google/callback?code=c&state=s")).headers.get("location");
    for (let i = 0; i < LIMITS_PER_MINUTE.AUTH_LIMITER; i++) await at();
    expect(await at()).toBe("http://localhost/login?login=busy");
  });

  it("keeps a login with only the home to come back to on the login screen, with the reason, every time it fails: the English one from /en while English is routed", async () => {
    useTestDb();
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const b = browser("198.51.100.57");
    const back = async (returnTo: string, query: string) => {
      const location = new URL((await b.send(start, await googleStartUrl(b, returnTo, "bob"))).headers.get("location")!, "http://localhost");
      return (await b.send(callback, `/api/auth/google/callback?${query}state=${location.searchParams.get("state")}`)).headers.get("location");
    };
    for (let i = 0; i < 2; i++) expect(await back("/", "")).toBe("http://localhost/login?login=failed");
    expect(await back("/", "error=access_denied&")).toBe("http://localhost/login?login=cancel");
    expect(await back("/en", "error=access_denied&")).toBe("http://localhost/en/login?login=cancel");
    // a page to come back to is kept
    expect(await back("/today", "error=access_denied&")).toBe("http://localhost/today?login=cancel");
    expect((await googleLoginAs(b, "bob", "/en")).headers.get("location")).toBe("http://localhost/en?login=ok");
  });

  it("answers login=unavailable while Google is not set up, and leaves Kakao working", async () => {
    useTestDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubEnv("STARLOG_GOOGLE", "");
    const b = browser();
    expect((await b.send(start, await googleStartUrl(b, "/me"))).headers.get("location")).toBe("http://localhost/me?login=unavailable");
    expect(console.error).toHaveBeenCalledWith(JSON.stringify({ evt: "config.google_invalid", problems: ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"] }));
    expect((await loginAs(b, "alice")).headers.get("location")).toBe("http://localhost/tarot/result?login=ok");
  });

  it("checks the Google settings again in the callback", async () => {
    useTestDb();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const b = browser();
    const location = (await b.send(start, await googleStartUrl(b, "/me", "erin"))).headers.get("location")!;
    vi.stubEnv("STARLOG_GOOGLE", "google");
    expect((await b.send(callback, location)).headers.get("location")).toBe("http://localhost/me?login=unavailable");
    expect(b.jar.has("sl_sid")).toBe(false);
  });

  it("sends KakaoTalk's in-app browser back to /login with a note: Google refuses to sign in inside it", async () => {
    useTestDb();
    const b = browser();
    const res = await start(fromKakaoTalk(b, await googleStartUrl(b, "/me")));
    expect(res.headers.get("location")).toBe("http://localhost/login?next=%2Fme&login=in-app");
    expect(res.headers.getSetCookie()).toEqual([]);
    expect(loginMessage("in-app")).toBe("Google 로그인은 앱 안 브라우저에서는 안 돼요. Safari·Chrome에서 열어 주세요. 카카오 로그인은 여기서도 돼요.");
  });

  it("sends Instagram's and Threads' in-app browsers back too (where the promotion's visitors come from: Google refuses those as well)", async () => {
    useTestDb();
    const apps = [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0",
      "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36 Barcelona 350.0.0.0",
    ];
    for (const userAgent of apps) {
      const b = browser();
      const res = await start(fromKakaoTalk(b, await googleStartUrl(b, "/me"), userAgent));
      expect(res.headers.get("location")).toBe("http://localhost/login?next=%2Fme&login=in-app");
    }
  });

  it("sends a failed age check and an app's browser to the English sign-in when the returnTo is English and English is routed, else to /login as before (review M2)", async () => {
    useTestDb();
    const b = browser();
    const unchecked = (returnTo: string) => b.send(start, `/api/auth/google/start?returnTo=${encodeURIComponent(returnTo)}`).then((res) => res.headers.get("location"));
    const forged = async (returnTo: string) => (await b.send(start, (await googleStartUrl(b, returnTo)).replace(/age=[^&]+/, "age=forged"))).headers.get("location");
    const inApp = async (returnTo: string) => (await start(fromKakaoTalk(b, await googleStartUrl(b, returnTo)))).headers.get("location");
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    expect(await unchecked("/en")).toBe("http://localhost/en/login?next=%2Fen");
    expect(await forged("/en")).toBe("http://localhost/en/login?next=%2Fen");
    expect(await inApp("/en")).toBe("http://localhost/en/login?next=%2Fen&login=in-app");
    // a Korean returnTo: /login, as before
    expect(await unchecked("/me")).toBe("http://localhost/login?next=%2Fme");
    expect(await inApp("/tarot/result")).toBe("http://localhost/login?next=%2Ftarot%2Fresult&login=in-app");
    // a build that does not route English sends /en to the Korean 404: /login
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    expect(await unchecked("/en")).toBe("http://localhost/login?next=%2Fen");
    expect(await inApp("/en")).toBe("http://localhost/login?next=%2Fen&login=in-app");
    expect(b.jar.has("sl_sid")).toBe(false);
  });
});

/** The whole deletion as 내 정보 drives it for a Google account; `googleUser` is who re-checks at Google. Returns the final redirect. */
async function googleDeleteAs(b: Browser, googleUser: string): Promise<string> {
  const { url } = (await (await b.send(deleteIntent, "/api/account/delete-intent", { method: "POST", origin: true })).json()) as { url: string };
  expect(url).toMatch(/^\/api\/auth\/google\/start\?purpose=delete&intent=[^&]+$/);
  const location = (await b.send(start, `${url}&mockUser=${googleUser}`)).headers.get("location")!;
  if (!location.includes("/api/auth/google/callback")) return location;
  return (await b.send(callback, location)).headers.get("location")!;
}

describe("deleting a Google account", () => {
  it("re-checks with Google, refunds unopened purchases, erases the account and keeps the gift claim", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.60");
    await googleLoginAs(b, "alice");
    // A gift granted before the removal: its claim outlives the account.
    const held = (await db.prepare("SELECT id, kakao_key FROM users").first<{ id: string; kakao_key: string }>())!;
    expect(await grantSignupGift(db, { userId: held.id, kakaoKey: held.kakao_key, now: T0 })).toBe(true);
    const orderId = await buy(b);
    expect(await googleDeleteAs(b, "alice")).toBe("http://localhost/me?account=deleted");
    expect(b.jar.has("sl_sid")).toBe(false);
    expect(await one(db, "SELECT kakao_key, nickname, deleted_at, erased_at FROM users")).toEqual({ kakao_key: null, nickname: null, deleted_at: T0, erased_at: T0 });
    expect(await db.prepare("SELECT status FROM orders WHERE id = ?").bind(orderId).first()).toEqual({ status: "refunded" });
    expect(await one(db, "SELECT account_deleted_at FROM gift_claims")).toEqual({ account_deleted_at: T0 });
    // Joining again with the same Google account makes a new account, without a second gift.
    await googleLoginAs(b, "alice");
    expect((await me(b)).user?.gift).toBeNull();
  });

  it("stops when another Google account answers, and a Google answer never deletes a Kakao account", async () => {
    useTestDb();
    const b = browser("198.51.100.61");
    await googleLoginAs(b, "alice");
    expect(await googleDeleteAs(b, "mallory")).toBe("http://localhost/me?delete=mismatch");
    expect(meStatusMessage({ delete: "mismatch" })).toBe("로그인한 계정과 달라요. 같은 계정으로 다시 시도해 주세요.");
    expect((await me(b)).user).not.toBeNull();
    const k = browser("198.51.100.62");
    await loginAs(k, "alice");
    const { url } = (await (await k.send(deleteIntent, "/api/account/delete-intent", { method: "POST", origin: true })).json()) as { url: string };
    expect(url).toMatch(/^\/api\/auth\/kakao\/start\?purpose=delete&intent=/);
    const location = (await k.send(start, `${url}&mockUser=alice`)).headers.get("location")!;
    expect((await k.send(callback, location)).headers.get("location")).toBe("http://localhost/me?delete=mismatch");
    expect((await me(k)).user).not.toBeNull();
  });

  it("shows Google's account chooser for the re-check, then revokes the app's access; a revoke Google refuses is logged, not an error", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.63");
    await googleLoginAs(b, "alice");
    realGoogle();
    const { url } = (await (await b.send(deleteIntent, "/api/account/delete-intent", { method: "POST", origin: true })).json()) as { url: string };
    const google = new URL((await b.send(start, url)).headers.get("location")!);
    expect(google.origin + google.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(google.searchParams.get("prompt")).toBe("select_account");
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (target: string | URL | Request) => {
      calls.push(String(target));
      if (String(target) === "https://oauth2.googleapis.com/token") {
        return Response.json({ access_token: "at", id_token: idToken(claimsFor("mock-alice", google.searchParams.get("nonce")!)) });
      }
      return Response.json({ error: "invalid_token" }, { status: 400 });
    });
    const done = await b.send(callback, `/api/auth/google/callback?code=google-code&state=${google.searchParams.get("state")}`);
    expect(done.headers.get("location")).toBe("http://localhost/me?account=deleted");
    expect(calls).toEqual(["https://oauth2.googleapis.com/token", "https://oauth2.googleapis.com/revoke"]);
    expect(console.warn).toHaveBeenCalledWith(JSON.stringify({ evt: "auth.google_revoke_failed" }));
    expect(b.jar.has("sl_sid")).toBe(false);
    expect(await one(db, "SELECT erased_at FROM users")).toEqual({ erased_at: T0 });
  });

  /** The deletion as the English account page drives it: the delete-intent URL with returnTo=/en/me. Returns the final redirect. */
  async function englishDeleteAs(b: Browser, googleUser: string, { userAgent, cancel = false }: { userAgent?: string; cancel?: boolean } = {}): Promise<string> {
    const { url } = (await (await b.send(deleteIntent, "/api/account/delete-intent", { method: "POST", origin: true })).json()) as { url: string };
    const english = `${url}&returnTo=%2Fen%2Fme&mockUser=${googleUser}`;
    const location = (userAgent ? await start(fromKakaoTalk(b, english, userAgent)) : await b.send(start, english)).headers.get("location")!;
    if (!location.includes("/api/auth/google/callback")) return location;
    return (await b.send(callback, cancel ? `${location}&error=access_denied` : location)).headers.get("location")!;
  }

  it("comes back to the English account page, /en/me, from a deletion it started, while English is routed (plan 2026-12-02 Stage 1.6)", async () => {
    const db = useTestDb();
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const b = browser("198.51.100.65");
    expect((await googleLoginAs(b, "alice", "/en/me")).headers.get("location")).toBe("http://localhost/en/me?login=ok");
    expect(await englishDeleteAs(b, "alice", { userAgent: KAKAOTALK })).toBe("http://localhost/en/me?delete=in-app");
    expect((await b.send(start, "/api/auth/google/start?purpose=delete&intent=forged&returnTo=%2Fen%2Fme")).headers.get("location")).toBe("http://localhost/en/me?delete=failed");
    expect(await englishDeleteAs(b, "alice", { cancel: true })).toBe("http://localhost/en/me?delete=cancel");
    expect(await englishDeleteAs(b, "mallory")).toBe("http://localhost/en/me?delete=mismatch");
    expect(await one(db, "SELECT deleted_at FROM users")).toEqual({ deleted_at: null });
    expect(await englishDeleteAs(b, "alice")).toBe("http://localhost/en/me?account=deleted");
    expect(b.jar.has("sl_sid")).toBe(false);
    expect(await one(db, "SELECT erased_at FROM users")).toEqual({ erased_at: T0 });
  });

  it("keeps a deletion on the Korean /me when it names no English returnTo, or in a build that does not route English", async () => {
    useTestDb();
    vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    const korean = browser("198.51.100.66");
    await googleLoginAs(korean, "alice");
    expect(await googleDeleteAs(korean, "mallory")).toBe("http://localhost/me?delete=mismatch");
    expect(await googleDeleteAs(korean, "alice")).toBe("http://localhost/me?account=deleted");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    const closed = browser("198.51.100.67");
    await googleLoginAs(closed, "bob");
    expect(await englishDeleteAs(closed, "bob", { userAgent: KAKAOTALK })).toBe("http://localhost/me?delete=in-app");
    expect(await englishDeleteAs(closed, "mallory")).toBe("http://localhost/me?delete=mismatch");
    expect(await englishDeleteAs(closed, "bob")).toBe("http://localhost/me?account=deleted");
  });

  it("sends KakaoTalk's in-app browser elsewhere for the re-check too", async () => {
    const db = useTestDb();
    const b = browser("198.51.100.64");
    await googleLoginAs(b, "alice");
    const { url } = (await (await b.send(deleteIntent, "/api/account/delete-intent", { method: "POST", origin: true })).json()) as { url: string };
    expect((await start(fromKakaoTalk(b, `${url}&mockUser=alice`))).headers.get("location")).toBe("http://localhost/me?delete=in-app");
    // Instagram's too: Google refuses it as well
    const instagram = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 350.0.0.0";
    expect((await start(fromKakaoTalk(b, `${url}&mockUser=alice`, instagram))).headers.get("location")).toBe("http://localhost/me?delete=in-app");
    expect(await one(db, "SELECT deleted_at FROM users")).toEqual({ deleted_at: null });
  });
});
