import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountSecret } from "@/lib/account/secrets";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { insertReadingStatement, newReadingId, type ReadingLocale, type ServerChapter } from "@/lib/readings/store";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, loginAs, useTestDb } from "@/lib/testing/p4";
import { GET } from "./route";

/**
 * GET /api/readings/en/list (plan 2026-12-07 review B2): the "Your readings" list of /en/me. Mine only, English only (a Korean
 * reading of the same account is never listed, task 6.9), newest first, with the id, kind and date alone: no birth details,
 * question or text. No session: 401.
 */

const T0 = Date.parse("2026-12-12T03:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
  vi.stubEnv("STARLOG_PAYMENTS", "on");
  vi.stubEnv("STARLOG_KAKAO", "mock");
  resetMemoryLimiter();
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

const userIdOf = async (db: D1Binding, nth = 0) => (await db.prepare("SELECT id FROM users ORDER BY created_at, id LIMIT 1 OFFSET ?").bind(nth).first<{ id: string }>())!.id;

const chapterOf = (kind: ServerChapter["kind"], createdAt: number): ServerChapter => ({
  kind,
  birth: { calendar: "solar", year: 1994, month: 3, day: 9, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "sg-singapore" },
  question: "Should I take the smaller team's offer?",
  title: "",
  summary: "",
  reading: { sections: [{ heading: "Your Day Master", body: "Steady." }], followUps: [] },
  chapterToken: "token",
  createdAt,
  turns: [],
  followUpsLeft: 3,
});

async function save(db: D1Binding, userId: string, kind: ServerChapter["kind"], at: number, locale?: ReadingLocale): Promise<string> {
  const id = newReadingId();
  await (await insertReadingStatement(db, accountSecret()!, { id, userId, productId: kind, source: "paid", unlockId: null, chapter: chapterOf(kind, at), now: at, ...(locale ? { locale } : {}) })).run();
  return id;
}

describe("GET /api/readings/en/list", () => {
  it("lists my English readings newest first with id, kind and date only; never a Korean one or someone else's", async () => {
    const db = useTestDb();
    const alice = browser("192.0.2.41");
    await loginAs(alice, "alice");
    vi.setSystemTime(T0 + 1_000);
    const bob = browser("192.0.2.42");
    await loginAs(bob, "bob");
    const aliceId = await userIdOf(db);
    const bobId = await userIdOf(db, 1);
    const saju = await save(db, aliceId, "saju", T0 + 10_000, "en");
    const tarot = await save(db, aliceId, "tarot", T0 + 20_000, "en");
    const match = await save(db, aliceId, "match", T0 + 30_000, "en");
    await save(db, aliceId, "saju", T0 + 40_000);
    await save(db, bobId, "tarot", T0 + 50_000, "en");

    const res = await alice.send(GET, "/api/readings/en/list");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      readings: [
        { id: match, kind: "match", createdAt: T0 + 30_000 },
        { id: tarot, kind: "tarot", createdAt: T0 + 20_000 },
        { id: saju, kind: "saju", createdAt: T0 + 10_000 },
      ],
    });
    // nothing of what the reader gave or read
    expect(JSON.stringify(body)).not.toMatch(/1994|sg-singapore|smaller team|Day Master|token/);

    const other = await bob.send(GET, "/api/readings/en/list");
    expect((await other.json()).readings.map((r: { kind: string }) => r.kind)).toEqual(["tarot"]);
  });

  it("answers an empty list to an account with no English reading", async () => {
    const db = useTestDb();
    const alice = browser("192.0.2.43");
    await loginAs(alice, "alice");
    await save(db, await userIdOf(db), "saju", T0 + 1_000);
    expect(await (await alice.send(GET, "/api/readings/en/list")).json()).toEqual({ readings: [] });
  });

  it("needs a session", async () => {
    useTestDb();
    expect((await browser("192.0.2.44").send(GET, "/api/readings/en/list")).status).toBe(401);
  });
});
