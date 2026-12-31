import { cardNameIn, getCard } from "@starlog/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decisionFor } from "@/lib/decision";
import enDb from "@/lib/decision.en.generated.json";
import { setTestDb } from "@/lib/db";
import enNow from "@/lib/i18n/messages/en/now.json";
import { nowTypeOf } from "@/lib/nowTypeOf";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { findShare } from "@/lib/share/store";
import { NOW_TYPES, nowType } from "@/lib/tarotType";
import { browser, useTestDb } from "@/lib/testing/p4";
import { POST } from "./route";

beforeEach(() => resetMemoryLimiter());
afterEach(() => setTestDb(null));

const DRAW = { cardId: "major-17-star", orientation: "reversed", pick: 2, deck: "starlog" };

describe("POST /api/share/now (지금의 한 장, owner 2026-10-23)", () => {
  it("makes the draw's public link from the card DB: the card, its line and why, nothing typed", async () => {
    const db = useTestDb();
    const res = await browser().send(POST, "/api/share/now", { body: { ...DRAW, question: "이직해도 될까?", answer: "지어낸 말" }, origin: true });
    expect(res.status).toBe(200);
    const { id, path } = (await res.json()) as { id: string; path: string };
    expect(path).toBe(`/s/${id}`);
    const share = await findShare(db, id);
    const entry = decisionFor("major-17-star", "reversed", "starlog");
    expect(share?.payload).toEqual({ kind: "now", v: 1, deck: "starlog", card: { cardId: "major-17-star", orientation: "reversed" }, lean: entry.lean, answer: entry.answers[2], why: entry.why });
    expect(JSON.stringify(share?.payload)).not.toMatch(/이직|지어낸/);
  });

  it("answers the same address for the same card, line and design from anyone (nothing personal in it)", async () => {
    useTestDb();
    const a = (await (await browser("203.0.113.1").send(POST, "/api/share/now", { body: DRAW, origin: true })).json()) as { id: string };
    const b = (await (await browser("203.0.113.2").send(POST, "/api/share/now", { body: DRAW, origin: true })).json()) as { id: string };
    expect(b.id).toBe(a.id);
  });

  it("says 타로냥's nickname with the card when the page showed it (spec 2026-11-11 6.2 N8), as its own link", async () => {
    const db = useTestDb();
    const plain = (await (await browser().send(POST, "/api/share/now", { body: DRAW, origin: true })).json()) as { id: string };
    const res = await browser().send(POST, "/api/share/now", { body: { ...DRAW, nick: true }, origin: true });
    const { id, preview } = (await res.json()) as { id: string; preview: { title: string } };
    expect(id).not.toBe(plain.id);
    expect((await findShare(db, id))?.payload).toMatchObject({ kind: "now", nick: true });
    const name = NOW_TYPES[nowType("major-17-star", "reversed")].name;
    expect(preview.title).toBe(`타로냥 판정: ${name} · 별(역) | 스타로그 지금의 한 장`);
    // Anything but `true` is no nickname: the plain link, as before (N9).
    const odd = (await (await browser().send(POST, "/api/share/now", { body: { ...DRAW, nick: "yes" }, origin: true })).json()) as { id: string; preview: { title: string } };
    expect(odd.id).toBe(plain.id);
    expect(odd.preview.title).not.toContain("타로냥 판정");
  });

  it("refuses a draw the card DB does not know, and another site's page", async () => {
    useTestDb();
    const bad = await browser().send(POST, "/api/share/now", { body: { ...DRAW, pick: 9 }, origin: true });
    expect(bad.status).toBe(400);
    const cross = await browser().send(POST, "/api/share/now", { body: DRAW });
    expect(cross.status).toBe(403);
  });
});

describe("POST /api/share/now with locale (plan 2026-12-02 6.1)", () => {
  afterEach(() => vi.unstubAllEnvs());
  /** A build that routes English (the preview flag), as lib/i18n/locales.ts reads it. */
  const routeEnglish = () => vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  const EN_DRAW = { cardId: "major-17-star", orientation: "reversed", pick: 2, deck: "starlog", locale: "en" };
  const enEntry = enDb["major-17-star"].reversed;
  const enCard = enNow.share.reversed.replace("{card}", cardNameIn("major-17-star", "en"));

  it("writes an English draw's link from the English DB at /en/s/<id>, with locale en and nothing typed", async () => {
    routeEnglish();
    const db = useTestDb();
    const res = await browser().send(POST, "/api/share/now", { body: { ...EN_DRAW, question: "Should I quit my job?", answer: "made up" }, origin: true });
    expect(res.status).toBe(200);
    const { id, path, preview } = (await res.json()) as { id: string; path: string; preview: { title: string; description: string; try: { label: string; path: string } } };
    expect(path).toBe(`/en/s/${id}`);
    const share = await findShare(db, id);
    expect(share?.payload).toEqual({
      kind: "now",
      v: 1,
      deck: "starlog",
      card: { cardId: "major-17-star", orientation: "reversed" },
      lean: enEntry.lean,
      answer: enEntry.answers[2],
      // The Starlog picture's why (the English DB's whyStarlog); a share made on the 1909 deck keeps the 1909 why (below).
      why: enEntry.whyStarlog,
      locale: "en",
    });
    expect(JSON.stringify(share?.payload)).not.toMatch(/quit|made up/);
    // What the share says beside the link: English, from messages/en/now.json.
    expect(preview).toEqual({ title: enNow.share.cardOnly.replace("{card}", enCard), description: enEntry.answers[2], try: { label: enNow.shared.draw, path: "/en/now" } });
    expect(JSON.stringify(preview)).not.toMatch(/[가-힣]/);
  });

  it("keys the English link by its locale: the same card, line and design in Korean is another link, and English again the same one", async () => {
    routeEnglish();
    useTestDb();
    const send = async (body: object) => ((await (await browser().send(POST, "/api/share/now", { body, origin: true })).json()) as { id: string; path: string }).id;
    const { locale: _locale, ...korean } = EN_DRAW;
    const english = await send(EN_DRAW);
    expect(await send(EN_DRAW)).toBe(english);
    expect(await send(korean)).not.toBe(english);
  });

  it("says Taronyang's English nickname when the page showed it, as its own link", async () => {
    routeEnglish();
    const db = useTestDb();
    const plain = (await (await browser().send(POST, "/api/share/now", { body: EN_DRAW, origin: true })).json()) as { id: string };
    const res = await browser().send(POST, "/api/share/now", { body: { ...EN_DRAW, nick: true }, origin: true });
    const { id, preview } = (await res.json()) as { id: string; preview: { title: string } };
    expect(id).not.toBe(plain.id);
    expect((await findShare(db, id))?.payload).toMatchObject({ kind: "now", nick: true, locale: "en" });
    const slug = nowTypeOf(getCard("major-17-star").element, enEntry.lean as "go" | "wait" | "rethink");
    expect(preview.title).toBe(enNow.share.nickname.replace("{name}", enNow.types[slug].name).replace("{card}", enCard));
  });

  it("answers 400 for a locale that is not a routed one with a 지금의 한 장 DB, for English where it is not routed, and for a design that is not one", async () => {
    useTestDb();
    const status = async (body: object) => (await browser().send(POST, "/api/share/now", { body, origin: true })).status;
    // English is not routed in this build.
    expect(await status(EN_DRAW)).toBe(400);
    routeEnglish();
    for (const locale of ["ko", "ja", "zh-hant", "fr", "EN", "", null, 1, ["en"]]) expect(await status({ ...EN_DRAW, locale }), JSON.stringify(locale)).toBe(400);
    // The English faces' folder is not a design; the design stays starlog or rws1909.
    expect(await status({ ...EN_DRAW, deck: "starlog-en" })).toBe(400);
    expect(await status(EN_DRAW)).toBe(200);
  });

  it("still takes the 1909 design from an English page opened before the Starlog faces, as its own link", async () => {
    routeEnglish();
    const db = useTestDb();
    const send = async (body: object) => ((await (await browser().send(POST, "/api/share/now", { body, origin: true })).json()) as { id: string; path: string }).id;
    const starlog = await send(EN_DRAW);
    const scans = await send({ ...EN_DRAW, deck: "rws1909" });
    expect(scans).not.toBe(starlog);
    expect((await findShare(db, scans))?.payload).toMatchObject({ kind: "now", deck: "rws1909", locale: "en", why: enEntry.why });
    expect((await findShare(db, starlog))?.payload).toMatchObject({ kind: "now", deck: "starlog", locale: "en", why: enEntry.whyStarlog });
    expect(enEntry.whyStarlog).not.toBe(enEntry.why);
  });

  it("leaves a Korean draw as it was where English is routed too: no locale field, /s/<id>, the Korean preview, the same link", async () => {
    const db = useTestDb();
    const before = (await (await browser().send(POST, "/api/share/now", { body: DRAW, origin: true })).json()) as { id: string; path: string; preview: unknown };
    routeEnglish();
    const after = (await (await browser().send(POST, "/api/share/now", { body: DRAW, origin: true })).json()) as { id: string; path: string; preview: unknown };
    expect(after).toEqual(before);
    expect(after.path).toBe(`/s/${after.id}`);
    expect(Object.keys((await findShare(db, after.id))!.payload)).not.toContain("locale");
  });
});

describe("POST /api/share/now with the English host (lib/i18n/enHost.ts)", () => {
  afterEach(() => vi.unstubAllEnvs());
  const EN_DRAW = { cardId: "major-17-star", orientation: "reversed", pick: 2, deck: "starlog", locale: "en" };

  it("answers an English draw's link at /s/<id>, the English host's own address for it", async () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    useTestDb();
    const res = await browser().send(POST, "/api/share/now", { body: EN_DRAW, origin: true });
    expect(res.status).toBe(200);
    const { id, path } = (await res.json()) as { id: string; path: string };
    expect(path).toBe(`/s/${id}`);
  });

  it("keeps /en/s/<id> with the English host named but split hosts off (as before)", async () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    useTestDb();
    const { id, path } = (await (await browser().send(POST, "/api/share/now", { body: EN_DRAW, origin: true })).json()) as { id: string; path: string };
    expect(path).toBe(`/en/s/${id}`);
  });
});
