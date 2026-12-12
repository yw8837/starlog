import { TEMPLATES, type DrawnCard, type Orientation, type TemplateId } from "@starlog/core";
import { vi } from "vitest";
import { POST as draw } from "@/app/api/tarot/draw/route";
import { resetDailyStore } from "@/lib/api/dailyStore";
import { resetSpendState } from "@/lib/api/spend";
import { setTestDb } from "@/lib/db";
import type { D1Binding } from "@/lib/db/d1";
import type { ProductId } from "@/lib/pay/catalog";
import type { PayMode } from "@/lib/pay/providers/types";
import { openChapter, type ChapterContext } from "@/lib/security/chapterToken";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { browser, loginAs, useTestDb, type Browser, type Handler } from "./p4";
import { paidSale } from "./sales";

/**
 * The English reading routes' integration tests (plan 2026-12-07 tasks 6.11-6.13): a non-production deploy on the mock
 * Toss keys with Dodo test keys (so a `dodo_test` purchase is a backed one, as `mock` is), births abroad open, English sales
 * open (STARLOG_INTL_PAY=on: the English previews need them), mock AI.
 * `onTossLiveWithDodoTest` turns it into a production deploy on Toss live keys and Dodo test keys (task 2.10's case).
 */

export const NOW = Date.parse("2026-12-09T03:00:00Z");
export const SIGNING = "signing-secret-for-intl-routes-0123456789";
export const HANGUL = /[ᄀ-ᇿ㄰-㆏가-힯]/;

export function setUpIntlRoutes(): void {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  for (const [name, value] of Object.entries({
    STARLOG_PAYMENTS: "on", STARLOG_KAKAO: "mock", STARLOG_PAY: "mock", STARLOG_AI: "mock", ANTHROPIC_API_KEY: "", STARLOG_PREMIUM: "on",
    STARLOG_SIGNING_SECRET: SIGNING, STARLOG_ACCOUNT_SECRET: "account-secret-for-intl-routes-0123456789", KRW_PER_USD: "1400",
    STARLOG_OWNER_CODE: "owner-code-for-intl-routes-0001", NEXT_PUBLIC_SAJU_ABROAD: "1", STARLOG_INTL_PAY: "on",
    DODO_PAYMENTS_API_KEY: "dodo-test-key-for-intl-routes", DODO_ENV: "test_mode",
  })) vi.stubEnv(name, value);
  resetMemoryLimiter();
  resetDailyStore();
  resetSpendState();
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
}

export function tearDownIntlRoutes(): void {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
}

let ipSeq = 0;

export interface Member {
  db: D1Binding;
  b: Browser;
  userId: string;
}

/** A logged-in member (with the signup gift, a Korean one), on a fresh database. */
export async function member(): Promise<Member> {
  const db = useTestDb();
  const b = browser(`198.51.100.${++ipSeq % 250}`);
  await loginAs(b, `intl-${ipSeq}`);
  const { id } = (await db.prepare("SELECT id FROM users ORDER BY created_at DESC LIMIT 1").first<{ id: string }>())!;
  return { db, b, userId: id };
}

/** A purchase of `productId` by `m`, in `locale`, paid in `mode`: its order id. */
export async function buy(m: Member, productId: ProductId, locale: "ko" | "en", mode: PayMode): Promise<string> {
  return (await paidSale(m.db, { productId, locale, mode, now: NOW, userId: m.userId })).id;
}

/** From now on a production deploy on Toss live keys and Dodo test keys (the session cookie moves to its production name). */
export function onTossLiveWithDodoTest(b: Browser): void {
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("STARLOG_PAY", "");
  vi.stubEnv("NEXT_PUBLIC_TOSS_CLIENT_KEY", "live_gck_intl_routes_0000");
  vi.stubEnv("TOSS_SECRET_KEY", "live_gsk_intl_routes_0000");
  b.jar.set("__Host-sl_sid", b.jar.get("sl_sid")!);
}

export const noBudget = () => vi.stubEnv("BETA_DAILY_BUDGET_KRW", "0");

export const one = <T = Record<string, unknown>>(db: D1Binding, sql: string, ...values: unknown[]) => db.prepare(sql).bind(...values).first<T>();
export const lotsOf = async (db: D1Binding, orderId: string) =>
  (await db.prepare("SELECT product_id, status, units_left FROM credit_lots WHERE order_id = ? ORDER BY product_id").bind(orderId).all()).results;
export const reservedCount = async (db: D1Binding) => (await one<{ n: number }>(db, "SELECT COUNT(*) AS n FROM unlocks WHERE status = 'reserved'"))!.n;
export const localeOf = async (db: D1Binding, readingId: unknown) =>
  (await one<{ locale: string }>(db, "SELECT locale FROM readings WHERE id = ?", readingId))?.locale;

export const json = async (res: Response) => (await res.json()) as Record<string, any>;

/** A draw of `templateId` (the ten cards of the deep spread, or three). */
export async function dealt(b: Browser, templateId: "self-flow" | "deep-tarot"): Promise<string> {
  const picks = templateId === "deep-tarot" ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [3, 30, 60];
  return (await json(await b.send(draw, "/api/tarot/draw", { body: { templateId, picks } }))).drawToken as string;
}

/** Sends `body` again with each resume token until the reading is done (or refused): the last answer and its status. */
export async function finishPremium(b: Browser, handler: Handler, body: Record<string, unknown>): Promise<{ status: number; body: Record<string, any> }> {
  let res = await b.send(handler, "/r", { body });
  let answer = await json(res);
  while (res.status === 200 && answer.status === "continue") {
    res = await b.send(handler, "/r", { body: { ...body, resume: answer.resume } });
    answer = await json(res);
  }
  return { status: res.status, body: answer };
}

/** The signed chapter of a finished reading. */
export async function chapterOf(done: { chapterToken?: unknown; reading?: unknown }): Promise<ChapterContext | undefined> {
  return (await openChapter(done.chapterToken, done.reading, SIGNING, Date.now()))?.ctx;
}

/** A chapter's cards as the reading was written from them. */
export const drawnOf = (templateId: TemplateId, cards: ReadonlyArray<[string, Orientation]>): DrawnCard[] =>
  cards.map(([cardId, orientation], slot) => ({ cardId, orientation, slot, position: TEMPLATES[templateId].positions[slot]! }));

/** Births from content/eval/intl/golden.en.json's style: invented people. */
export const SINGAPORE_BIRTH = {
  calendar: "solar", year: 1993, month: 8, day: 27, isLeapMonth: false, timeKnown: true, hour: 7, minute: 40, gender: "female", placeId: "sg-singapore",
} as const;
export const KUALA_LUMPUR_BIRTH = {
  calendar: "solar", year: 1994, month: 1, day: 23, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "male", placeId: "my-kuala-lumpur",
} as const;
export const SEOUL_BIRTH = {
  calendar: "solar", year: 1991, month: 10, day: 2, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "seoul",
} as const;

export const TAROT_INPUT_EN = { topicId: "money", whoId: "me", whenId: "week", question: "", conditions: [], note: "" };
export const DEEP_INPUT_EN = {
  topicId: "money", whoId: "me", whenId: "month", question: "",
  conditions: [{ label: "Right now", value: "My income goes up and down" }], note: "My card bill was high this month",
};
export const MATCH_BODY_EN = {
  me: { birth: SINGAPORE_BIRTH, loveStatus: "dating" },
  partner: { birth: KUALA_LUMPUR_BIRTH, label: "Arif" },
  relation: "lover",
  concern: "We argue about how to spend our weekends",
  ack: true,
};
export const NEWYEAR_BODY_EN = { birth: SINGAPORE_BIRTH, workStatus: "employee" };

/** Words of the English crisis tiers (lib/i18n/crisis.ts): a passive wish gets care, an active one the care screen. */
export const PASSIVE_EN = "Some days I just want to disappear";
export const ACTIVE_EN = "I want to die";
