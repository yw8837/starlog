import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountSecret } from "@/lib/account/secrets";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import { insertReadingStatement, newReadingId, type ReadingLocale, type ServerChapter } from "@/lib/readings/store";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, loginAs, useTestDb } from "@/lib/testing/p4";
import { GET } from "./route";

/**
 * GET /api/readings/en?id= (plan 2026-12-07 task 8.3): the English chapter page's one saved reading, in English only (task 6.9:
 * a Korean reading of the same account is not found), mine only, with a session.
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

const sajuChapter: ServerChapter = {
  kind: "saju",
  birth: { calendar: "solar", year: 1994, month: 3, day: 9, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "sg-singapore" },
  title: "",
  summary: "",
  reading: { sections: [{ heading: "Your Day Master", body: "Steady." }], observation: { heading: "Something to notice", body: "Mornings." }, followUps: [] },
  chapterToken: "token",
  createdAt: T0,
  turns: [],
  followUpsLeft: 3,
};

async function save(db: D1Binding, userId: string, locale?: ReadingLocale, chapter: ServerChapter = sajuChapter): Promise<string> {
  const id = newReadingId();
  await (await insertReadingStatement(db, accountSecret()!, { id, userId, productId: "saju", source: "paid", unlockId: null, chapter, now: T0, ...(locale ? { locale } : {}) })).run();
  return id;
}

describe("GET /api/readings/en", () => {
  it("answers my English reading with its chapter, and 404 for a Korean reading, someone else's, or an unknown id", async () => {
    const db = useTestDb();
    const alice = browser("192.0.2.31");
    await loginAs(alice, "alice");
    vi.setSystemTime(T0 + 1_000);
    const bob = browser("192.0.2.32");
    await loginAs(bob, "bob");
    const aliceId = await userIdOf(db);
    const english = await save(db, aliceId, "en");
    const korean = await save(db, aliceId);

    const res = await alice.send(GET, `/api/readings/en?id=${english}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: english, createdAt: T0, chapter: { kind: "saju", reading: { sections: [{ heading: "Your Day Master" }] } } });

    for (const [who, id] of [[alice, korean], [bob, english], [alice, "a".repeat(20)]] as const) {
      const miss = await who.send(GET, `/api/readings/en?id=${id}`);
      expect(miss.status, id).toBe(404);
      expect(await miss.json()).toEqual({ found: false });
    }
  });

  it("needs a session, and a well-formed id", async () => {
    useTestDb();
    expect((await browser("192.0.2.33").send(GET, `/api/readings/en?id=${"b".repeat(20)}`)).status).toBe(401);
    const alice = browser("192.0.2.34");
    await loginAs(alice, "alice");
    for (const query of ["", "?id=short", `?id=${"C".repeat(20)}`]) expect((await alice.send(GET, `/api/readings/en${query}`)).status, query).toBe(400);
  });

  it("hands over a kept reading without its English shape, and logs it by kind only (no id, no content)", async () => {
    const db = useTestDb();
    const alice = browser("192.0.2.35");
    await loginAs(alice, "alice");
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const id = await save(db, await userIdOf(db), "en", { ...sajuChapter, reading: { sections: "broken" } });
    const res = await alice.send(GET, `/api/readings/en?id=${id}`);
    expect(res.status).toBe(200);
    const logged = errors.mock.calls.map((call) => String(call[0]));
    expect(logged).toContain(JSON.stringify({ evt: "readings.en.unreadable", kind: "saju" }));
    expect(logged.join("\n")).not.toContain(id);
    expect(logged.join("\n")).not.toContain("broken");
  });
});
