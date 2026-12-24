import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setTestDb } from "@/lib/db";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import type { TestD1 } from "@/lib/db/testing/sqliteD1";
import { DECK_NEWS_FORM } from "@/lib/deckNews/shared";
import { DECK_NEWS_KEEP_MS, runMaintenance } from "@/lib/pay/maintenance";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { POST as cancel } from "./cancel/route";
import { POST } from "./route";

/** 덱 소식 신청 (owner 2026-12-25): POST /api/deck-news and /api/deck-news/cancel. */

const OPENS = Date.parse("2027-01-15T00:00:00+09:00");
const STORED = "deck.reader@example.com";
const BODY = { email: "Deck.Reader@Example.com", age: true, privacy: true, ads: true };
let ip = 0;
let db: TestD1;
const logged: unknown[][] = [];

const send = (handler: (request: Request) => Promise<Response>, path: string, body: unknown, headers: Record<string, string> = { origin: "http://localhost" }) =>
  handler(new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json", "cf-connecting-ip": `203.0.113.${++ip}`, ...headers }, body: JSON.stringify(body) }));
const signup = (body: unknown = BODY, headers?: Record<string, string>) => send(POST, "/api/deck-news", body, headers);
const leave = (email: unknown) => send(cancel, "/api/deck-news/cancel", { email });
const rows = async () => (await db.prepare("SELECT * FROM deck_news").all<Record<string, unknown>>()).results;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OPENS);
  vi.stubEnv("TURNSTILE_SITE_KEY", "");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "");
  resetMemoryLimiter();
  db = migratedTestD1();
  setTestDb(db);
  logged.length = 0;
  for (const name of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, name).mockImplementation((...args: unknown[]) => void logged.push(args));
});

afterEach(() => {
  // The address reaches no log line, whatever the test did.
  expect(JSON.stringify(logged).toLowerCase()).not.toContain(STORED);
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("POST /api/deck-news", () => {
  it("keeps one row an address, with the time and the wording of the latest consent, and always the same answer", async () => {
    const first = await signup();
    expect(await first.text()).toBe('{"ok":true}');
    const [row] = await rows();
    expect(row).toEqual({ id: expect.stringMatching(/^[A-Za-z0-9_-]{43}$/), email: STORED, form_version: DECK_NEWS_FORM, consent_at: OPENS });
    vi.setSystemTime(OPENS + 60_000);
    expect(await (await signup({ ...BODY, email: ` ${STORED} ` })).text()).toBe('{"ok":true}');
    expect(await rows()).toEqual([{ ...row, consent_at: OPENS + 60_000 }]);
  });

  it("needs a real address and each of the three boxes, on our own page", async () => {
    for (const body of [{ ...BODY, email: "not-an-address" }, { ...BODY, age: false }, { ...BODY, privacy: undefined }, { ...BODY, ads: false }, { email: STORED }]) {
      expect((await signup(body)).status, JSON.stringify(body)).toBe(400);
    }
    expect((await signup(BODY, {})).status).toBe(403);
    expect(await rows()).toEqual([]);
  });

  it("is 404 before 2027-01-15 00:00 KST", async () => {
    vi.setSystemTime(OPENS - 1);
    expect((await signup()).status).toBe(404);
    expect(await rows()).toEqual([]);
  });

  it("asks for the bot check first, and a round without a token spends none of the 5 tries a minute", async () => {
    vi.stubEnv("TURNSTILE_SITE_KEY", "site-key");
    vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
    const same = { origin: "http://localhost", "cf-connecting-ip": "203.0.113.250" };
    for (let i = 0; i < 7; i++) {
      const res = await signup(BODY, same);
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ code: "BOT_CHECK", siteKey: "site-key" });
    }
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ success: true, hostname: "localhost" })));
    expect((await signup(BODY, { ...same, "x-turnstile-token": "token" })).status).toBe(200);
    expect(await rows()).toHaveLength(1);
  });
});

describe("POST /api/deck-news/cancel", () => {
  it("deletes the address at once, whatever the date, and answers the same for one that is not there", async () => {
    await signup();
    await signup({ ...BODY, email: "other@example.com" });
    vi.setSystemTime(OPENS - 1);
    expect(await (await leave(` ${BODY.email} `)).text()).toBe('{"ok":true}');
    expect((await rows()).map((row) => row.email)).toEqual(["other@example.com"]);
    expect(await (await leave(BODY.email)).text()).toBe('{"ok":true}');
    expect((await leave("nobody")).status).toBe(400);
  });
});

it("a sign-up goes a year after its consent", async () => {
  await signup();
  expect(await runMaintenance(db, null, OPENS + DECK_NEWS_KEEP_MS)).toMatchObject({ deckNews: 0, failed: 0 });
  expect(await runMaintenance(db, null, OPENS + DECK_NEWS_KEEP_MS + 1)).toMatchObject({ deckNews: 1, failed: 0 });
  expect(await rows()).toEqual([]);
});
