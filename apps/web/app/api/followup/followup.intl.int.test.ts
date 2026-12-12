import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { POST as followup } from "@/app/api/followup/route";
import { POST as newYearReading } from "@/app/api/premium/newyear-2027/reading/route";
import { POST as sajuReading } from "@/app/api/saju/reading/route";
import { POST as tarotReading } from "@/app/api/tarot/reading/route";
import { accountSecret } from "@/lib/account/secrets";
import { buildTarotContextEn } from "@/lib/ai/cardsIntl";
import { FollowUpAnswerIntlSchema } from "@/lib/ai/schemasIntl";
import { validateTarotFollowUpIntl } from "@/lib/ai/validateIntl";
import { readingForUser } from "@/lib/readings/store";
import { quotaLimits } from "@/lib/security/quota";
import type { Browser } from "@/lib/testing/p4";
import {
  ACTIVE_EN, HANGUL, NEWYEAR_BODY_EN, SINGAPORE_BIRTH, TAROT_INPUT_EN, buy, chapterOf, dealt, drawnOf, finishPremium, json, member, noBudget,
  onTossLiveWithDodoTest, setUpIntlRoutes, tearDownIntlRoutes, type Member,
} from "@/lib/testing/intlRoutes";

/**
 * Plan 2026-12-07 task 6.13: a follow-up on an English chapter (signed `locale: "en"`) is answered by the English generator after
 * the English crisis check, saved to the account's English copy, and booked as the chapter says it was paid for (task 2.10).
 */

beforeEach(setUpIntlRoutes);
afterEach(tearDownIntlRoutes);

const QUESTION = "What should I try first this week?";

const ask = (b: Browser, done: Record<string, any>, question = QUESTION) =>
  b.send(followup, "/api/followup", { body: { chapterToken: done.chapterToken, reading: done.reading, question, readingId: done.readingId } });

async function englishTarot(m: Member): Promise<Record<string, any>> {
  await buy(m, "tarot", "en", "dodo_test");
  const res = await m.b.send(tarotReading, "/api/tarot/reading", { body: { locale: "en", drawToken: await dealt(m.b, "self-flow"), input: TAROT_INPUT_EN, unlock: { method: "paid" } } });
  expect(res.status).toBe(200);
  return json(res);
}

describe("an English chapter's follow-up", () => {
  it("a tarot reading gets an English answer that validates, saved to the English copy", async () => {
    const m = await member();
    const done = await englishTarot(m);
    const res = await ask(m.b, done);
    expect(res.status).toBe(200);
    const answer = await json(res);
    expect(answer.answer).not.toMatch(HANGUL);
    const chapter = await chapterOf(done);
    if (chapter?.kind !== "tarot") throw new Error("not a tarot chapter");
    const ctx = buildTarotContextEn(chapter.templateId, drawnOf(chapter.templateId, chapter.cards), chapter.input);
    expect(validateTarotFollowUpIntl(FollowUpAnswerIntlSchema.parse({ kind: answer.kind, answer: answer.answer }), ctx, QUESTION)).toEqual([]);
    expect(await chapterOf({ chapterToken: answer.chapterToken, reading: done.reading })).toMatchObject({ locale: "en" });
    const saved = await readingForUser(m.db, accountSecret()!, m.userId, done.readingId, "en");
    expect(saved?.chapter.turns).toEqual([{ question: QUESTION, answer: answer.answer }]);
  });

  it("a saju reading of a Singapore birth gets an English answer", async () => {
    const m = await member();
    await buy(m, "saju", "en", "dodo_test");
    const done = await json(await m.b.send(sajuReading, "/api/saju/reading", { body: { locale: "en", birth: SINGAPORE_BIRTH, unlock: { method: "paid" } } }));
    const res = await ask(m.b, done);
    expect(res.status).toBe(200);
    const answer = await json(res);
    expect(answer.answer).not.toMatch(HANGUL);
    const saved = await readingForUser(m.db, accountSecret()!, m.userId, done.readingId, "en");
    expect(saved?.chapter.turns).toEqual([{ question: QUESTION, answer: answer.answer }]);
  });

  it("a premium reading gets an English answer", async () => {
    const m = await member();
    await buy(m, "newyear-2027", "en", "dodo_test");
    const done = await finishPremium(m.b, newYearReading, { locale: "en", ...NEWYEAR_BODY_EN, unlock: { method: "paid" } });
    const res = await ask(m.b, done.body);
    expect(res.status).toBe(200);
    const answer = await json(res);
    expect(answer.answer).not.toMatch(HANGUL);
    expect(done.body.readingId).toMatch(/^[a-z0-9]{20}$/);
    const saved = await readingForUser(m.db, accountSecret()!, m.userId, done.body.readingId, "en");
    expect(saved?.chapter.turns).toEqual([{ question: QUESTION, answer: answer.answer }]);
  });

  it("crisis words in the question get the English care screen; nothing is counted", async () => {
    const m = await member();
    const done = await englishTarot(m);
    const res = await ask(m.b, done, ACTIVE_EN);
    expect(res.status).toBe(422);
    const body = await json(res);
    expect(body).toMatchObject({ code: "REFUSED", care: true });
    expect(body.message).not.toMatch(HANGUL);
    // The chapter's follow-ups are all still there: the next question is its first.
    expect((await json(await ask(m.b, done))).remaining).toBe(quotaLimits().followupsPerChapter - 1);
  });

  it("a follow-up on a reading counted as free (a Dodo test-mode lot under Toss live keys) is booked as free", async () => {
    const m = await member();
    await buy(m, "newyear-2027", "en", "dodo_test");
    onTossLiveWithDodoTest(m.b);
    const done = await finishPremium(m.b, newYearReading, { locale: "en", ...NEWYEAR_BODY_EN, unlock: { method: "paid" } });
    expect(done.body.status).toBe("done");
    expect((await chapterOf(done.body))?.paid).toBe(false);
    // With the free day closed a free follow-up is refused (a paid one would pass it).
    noBudget();
    const res = await ask(m.b, done.body);
    expect(res.status).toBe(503);
    expect(await json(res)).toMatchObject({ reason: "budget" });
  });
});
