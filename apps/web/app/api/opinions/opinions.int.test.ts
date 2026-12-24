import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setTestDb } from "@/lib/db";
import type { TestD1 } from "@/lib/db/testing/sqliteD1";
import type { OwnerOpinions } from "@/lib/opinions/shared";
import { OPINION_KEEP_MS, runMaintenance } from "@/lib/pay/maintenance";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, loginAs, useTestDb } from "@/lib/testing/p4";
import { POST as ownerPost } from "../owner/route";
import { GET as deskGet, POST as deskPost } from "../owner/opinions/route";
import { POST as seen } from "../seen/route";
import { POST } from "./route";

/** 의견 칸 (owner 2026-12-25): POST /api/opinions, POST /api/seen and the operator's /api/owner/opinions. */

const OWNER_CODE = "owner-code-for-tests-0001";
const OPENS = Date.parse("2027-01-02T00:00:00+09:00");
const NOTE = "사주 풀이가 너무 길어요";
let n = 0;
let db: TestD1;
const logged: unknown[][] = [];

const visitor = () => browser(`198.51.100.${(++n % 200) + 1}`);
const say = (body: unknown, b = visitor()) => b.send(POST, "/api/opinions", { body, origin: true });
const rows = async () => (await db.prepare("SELECT * FROM opinions").all<Record<string, unknown>>()).results;
const counts = async () => (await db.prepare("SELECT day, name, n FROM seen_counts ORDER BY name").all<Record<string, unknown>>()).results;
const pick = async () => ((await (await say({ place: "tarot", reason: "price" })).json()) as { id: string }).id;

async function ownerBrowser() {
  const b = visitor();
  expect((await b.send(ownerPost, "/api/owner", { body: { code: OWNER_CODE }, origin: true })).status).toBe(200);
  return b;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(OPENS);
  vi.stubEnv("STARLOG_PAYMENTS", "on");
  vi.stubEnv("STARLOG_KAKAO", "mock");
  vi.stubEnv("STARLOG_OWNER_CODE", OWNER_CODE);
  resetMemoryLimiter();
  db = useTestDb();
  logged.length = 0;
  for (const name of ["log", "info", "warn", "error", "debug"] as const) vi.spyOn(console, name).mockImplementation((...args: unknown[]) => void logged.push(args));
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("POST /api/opinions", () => {
  it("keeps the preview, the reason and the KST day, then one line once: nothing about the login that came with it", async () => {
    const member = visitor();
    await loginAs(member, "opinion-member");
    const res = await say({ place: "tarot", reason: "price" }, member);
    expect(res.status).toBe(200);
    const { id } = (await res.json()) as { id: string };
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(await rows()).toEqual([{ id, place: "tarot", reason: "price", note: null, day: "2027-01-02" }]);
    expect((await say({ id, note: `  ${NOTE} ` }, member)).status).toBe(200);
    expect((await say({ id, note: "다시 적은 글이에요" }, member)).status).toBe(200);
    expect(await rows()).toEqual([{ id, place: "tarot", reason: "price", note: NOTE, day: "2027-01-02" }]);
    expect(JSON.stringify(logged)).not.toContain(NOTE);
  });

  it("is 404 before 2027-01-02 00:00 KST except on the owner's device, 403 from another site, 400 for anything unknown", async () => {
    expect((await visitor().send(POST, "/api/opinions", { body: { place: "tarot", reason: "price" } })).status).toBe(403);
    for (const body of [{ place: "home", reason: "price" }, { place: "tarot", reason: "cheap" }, { id: "short", note: "글" }, { id: "a".repeat(22), note: " " }, { id: "a".repeat(22), note: "가".repeat(201) }, null]) {
      expect((await say(body)).status, JSON.stringify(body)).toBe(400);
    }
    vi.setSystemTime(OPENS - 1);
    expect((await say({ place: "tarot", reason: "price" })).status).toBe(404);
    expect(await rows()).toEqual([]);
  });

  it("lets the owner's device try it, before the date too, and keeps nothing of it", async () => {
    vi.setSystemTime(OPENS - 1);
    const owner = await ownerBrowser();
    const picked = await say({ place: "tarot", reason: "price" }, owner);
    expect(picked.status).toBe(200);
    const { id } = (await picked.json()) as { id: string };
    expect((await say({ id, note: "답은 010-1234-5678로 주세요" }, owner)).status).toBe(400);
    expect(await (await say({ id, note: NOTE }, owner)).json()).toEqual({ ok: true });
    expect(await rows()).toEqual([]);
  });

  it("turns away a line with a contact in it, saying why, and lets the reader write it again", async () => {
    const id = await pick();
    const res = await say({ id, note: "답은 010-1234-5678로 주세요" });
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ reason: "contact", message: "전화번호는 쓸 수 없어요." });
    expect((await rows())[0]!.note).toBeNull();
    expect((await say({ id, note: NOTE })).status).toBe(200);
    expect((await rows())[0]!.note).toBe(NOTE);
  });

  it("answers crisis words with care and keeps none of them", async () => {
    const id = await pick();
    const active = await say({ id, note: "그냥 죽고 싶어요" });
    expect(active.status).toBe(422);
    expect(await active.json()).toMatchObject({ code: "REFUSED", care: true });
    const passive = await say({ id, note: "요즘 살기 싫어요" });
    expect(await passive.json()).toEqual({ ok: true, care: true });
    expect((await rows())[0]!.note).toBeNull();
    expect(JSON.stringify(logged)).not.toMatch(/죽고 싶|살기 싫/);
  });

  it("goes a year after its day", async () => {
    await pick();
    expect(await runMaintenance(db, null, OPENS + OPINION_KEEP_MS)).toMatchObject({ opinions: 0, failed: 0 });
    expect(await runMaintenance(db, null, OPENS + OPINION_KEEP_MS + 24 * 60 * 60 * 1000)).toMatchObject({ opinions: 1, failed: 0 });
    expect(await rows()).toEqual([]);
  });
});

describe("POST /api/seen", () => {
  it("adds one to the day's total of a form that is open, never for the owner's device", async () => {
    const see = (name: string, b = visitor()) => b.send(seen, "/api/seen", { body: { name }, origin: true });
    await see("opinion:tarot");
    await see("opinion:tarot");
    expect((await see("deck-form")).status).toBe(200);
    expect((await see("else")).status).toBe(400);
    await see("opinion:tarot", await ownerBrowser());
    expect(await counts()).toEqual([{ day: "2027-01-02", name: "opinion:tarot", n: 2 }]);
    vi.setSystemTime(Date.parse("2027-01-15T00:00:00+09:00"));
    await see("deck-form");
    expect(await counts()).toEqual([
      { day: "2027-01-15", name: "deck-form", n: 1 },
      { day: "2027-01-02", name: "opinion:tarot", n: 2 },
    ]);
  });
});

describe("/api/owner/opinions (the owner pass only)", () => {
  it("counts by preview and reason, lists the lines, says how many wait for 덱 소식 without an address, and deletes a line", async () => {
    const id = await pick();
    await pick();
    await say({ id, note: NOTE });
    await visitor().send(seen, "/api/seen", { body: { name: "opinion:tarot" }, origin: true });
    await db.prepare("INSERT INTO deck_news (id, email, form_version, consent_at) VALUES ('d1', 'reader@example.com', 'v', ?)").bind(OPENS).run();

    const stranger = visitor();
    await loginAs(stranger, "opinion-stranger");
    expect((await stranger.send(deskGet, "/api/owner/opinions", { method: "GET" })).status).toBe(403);
    expect((await stranger.send(deskPost, "/api/owner/opinions", { body: { id }, origin: true })).status).toBe(403);

    const owner = await ownerBrowser();
    const res = await owner.send(deskGet, "/api/owner/opinions", { method: "GET" });
    const text = await res.text();
    expect(text).not.toContain("reader@example.com");
    const desk = JSON.parse(text) as OwnerOpinions;
    expect(desk).toEqual({
      counts: [{ place: "tarot", reason: "price", n: 2 }],
      notes: [{ id, place: "tarot", reason: "price", note: NOTE, day: "2027-01-02" }],
      moreNotes: false,
      seen: { "opinion:tarot": 1 },
      deckNews: 1,
    });
    expect(await (await owner.send(deskPost, "/api/owner/opinions", { body: { id }, origin: true })).json()).toEqual({ ok: true });
    expect(await rows()).toHaveLength(1);
  });
});
