import { GA_MEASUREMENT_ID, gaDisableKey } from "./analytics";
import { readChoice } from "./analyticsConsent";
import { gaRevisionInForce } from "./legal";

/**
 * The English funnel events (plan 2026-12-07 task 9.2, design 11), in a module of their own so the shared lib/analytics.ts
 * (and with it the Korean bundle) stays as it is. They go through the gtag that components/seo/GoogleAnalytics.tsx sets up,
 * so: nothing before the visitor allowed it (lib/analyticsConsent.ts), nothing while gtag is not there or GA's disable flag is
 * set, and the Meta pixel is never touched (it stays off on English pages). Every event carries `locale: "en"`. No URL goes
 * out: GA already holds the redacted page_location (gaLocation), and a value that is an address or holds an email is dropped.
 */
export type EnEvent =
  | "lock_view"
  | "sample_open"
  | "checkout_start"
  | "purchase"
  | "reading_open"
  | "next_offer_click"
  | "notify_submit"
  // the free tools' funnel, named as the Korean one (lib/analytics.ko.ts): a tool started, its result seen, the pricing CTA followed
  | "tool_start"
  | "free_result_view"
  | "paid_cta_click";
/** The English free tools whose start and result are counted. */
export type EnTool = "now" | "birth_card" | "saju_chart" | "saju_grade";
/** Where a free result was opened from: the tool's own start on this page load, or straight in (a shared link, a search). */
export type EnEntry = "form" | "landing";
export type EnParams = Record<string, string | number | undefined>;

/** An address, or a URL with an email query: never sent. */
const LEAKS = /[?&]email=|%40|[^\s@]+@[^\s@]+/i;

const allowed = (): boolean =>
  GA_MEASUREMENT_ID !== "" &&
  gaRevisionInForce() &&
  readChoice() === "granted" &&
  typeof window.gtag === "function" &&
  (window as unknown as Record<string, unknown>)[gaDisableKey(GA_MEASUREMENT_ID)] !== true;

/** A path param keeps its path only: no query, no hash. */
const pathOnly = (value: string): string => value.split(/[?#]/, 1)[0] ?? value;

function clean(params: EnParams): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    const kept = typeof value === "string" && key.endsWith("path") ? pathOnly(value) : value;
    if (typeof kept === "string" && LEAKS.test(kept)) continue;
    out[key] = kept;
  }
  return out;
}

/** The tools started on this page load (in memory only, never stored or sent): their results count as entry "form". */
const started = new Set<string>();

/**
 * free_result_view's `entry` for `tool`: "form" for the result the tool's start opened, else "landing". A start counts for one
 * result: it is dropped right after (in a moment, so React's dev replay of the same mount still reads "form").
 */
export function resultEntryEn(tool: EnTool): EnEntry {
  if (!started.has(tool)) return "landing";
  setTimeout(() => started.delete(tool), 0);
  return "form";
}

/** Sends one event, `locale: "en"` added; returns whether it was sent. */
export function trackEn(event: EnEvent, params: EnParams = {}): boolean {
  if (event === "tool_start" && typeof params.tool === "string") started.add(params.tool);
  if (typeof window === "undefined" || !allowed()) return false;
  window.gtag!("event", event, { ...clean(params), locale: "en" });
  return true;
}

/**
 * For an event a screen sends as it mounts: on the first page of a visit GoogleAnalytics sets gtag up after the screen's own
 * effects (children first, and a page view may wait for its title), so try again every half second for 10 s while the visitor
 * has allowed GA. Returns the cancel function for the effect's cleanup.
 */
export function trackEnWhenReady(event: EnEvent, params: EnParams = {}): () => void {
  return whenReady(() => trackEn(event, params));
}

/** trackEnWhenReady's retry, for any sender that answers whether it was sent (or was before). */
function whenReady(send: () => boolean): () => void {
  if (typeof window === "undefined" || send()) return () => {};
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    if (send() || tries >= 20 || readChoice() !== "granted") clearInterval(timer);
  }, 500);
  return () => clearInterval(timer);
}

const READING_OPEN_KEY = "starlog.en.reading_open.";

/**
 * `reading_open` once per reading and browser (review S5): the tarot result that opens a reading and a later visit to its
 * chapter page (the same account id) count once, and so do reopenings. Kept in localStorage only once actually sent: a reading
 * not sent for want of consent or gtag may be counted on a later open. Without an id (opened while signed out) it is sent
 * each time, there being nothing to tell it by. Storage refused: sent each time. True when it is sent or was before.
 */
export function trackEnReadingOpen(readingId: string | undefined, itemId: string): boolean {
  if (typeof window === "undefined") return false;
  const key = readingId ? `${READING_OPEN_KEY}${readingId}` : null;
  try {
    if (key && window.localStorage.getItem(key)) return true;
  } catch {
    // Storage refused: the event may repeat.
  }
  if (!trackEn("reading_open", { item_id: itemId })) return false;
  try {
    if (key) window.localStorage.setItem(key, "1");
  } catch {
    // Same as above.
  }
  return true;
}

/** trackEnReadingOpen for a screen that sends it as it mounts (see trackEnWhenReady); returns the cancel function. */
export function trackEnReadingOpenWhenReady(readingId: string | undefined, itemId: string): () => void {
  return whenReady(() => trackEnReadingOpen(readingId, itemId));
}

/** Decimal places of each currency's smallest unit, as orders store amounts (lib/i18n/money.ts): won have none, dollars have cents. */
const MINOR_DIGITS: Readonly<Record<string, number>> = { KRW: 0, USD: 2 };

const PURCHASE_KEY = "starlog.en.purchase.";

/**
 * `purchase` from the order: value in the currency's main unit (399 cents is 3.99; won have no minor unit, 5900 won is 5900), its currency code, the product as item_id and
 * the order as transaction_id. Once per order and tab session (a reload of the success page does not count it twice); an order not
 * sent for want of consent or gtag is not marked, so a later load may send it. True when it is sent or was before.
 */
export function trackEnPurchase(order: { orderId: string; productId: string; amountMinor: number; currencyCode: string }): boolean {
  if (typeof window === "undefined") return false;
  const key = `${PURCHASE_KEY}${order.orderId}`;
  try {
    if (window.sessionStorage.getItem(key)) return true;
  } catch {
    // Storage refused: the event may repeat on a reload, GA's transaction_id dedupes it.
  }
  const sentNow = trackEn("purchase", {
    value: Number((order.amountMinor / 10 ** (MINOR_DIGITS[order.currencyCode] ?? 2)).toFixed(2)),
    currency: order.currencyCode,
    item_id: order.productId,
    transaction_id: order.orderId,
    // the success page moves on at once: a beacon survives the page change
    transport_type: "beacon",
  });
  if (!sentNow) return false;
  try {
    window.sessionStorage.setItem(key, "1");
  } catch {
    // Same as above.
  }
  return true;
}

/**
 * The `purchase` of a paid English order, as both success screens send it: the order from GET /api/pay/orders?id= (its product,
 * and its `amount` in the smallest unit of its `currencyCode`: cents for a Dodo order, won for a Toss one). Gtag may not be set up
 * yet on a fast confirm (GoogleAnalytics waits for the page's title), so wait up to 3 s, only while GA is allowed. Asks nothing without consent. Never throws:
 * the reader goes on to the reading whatever this answers.
 */
export async function trackEnOrderPurchase(orderId: string): Promise<void> {
  // Without the visitor's consent the order is not even asked for.
  if (typeof window === "undefined" || readChoice() !== "granted") return;
  try {
    const res = await fetch(`/api/pay/orders?id=${encodeURIComponent(orderId)}`, { cache: "no-store" });
    const { productId, amount, currencyCode } = (await res.json()) as { productId?: unknown; amount?: unknown; currencyCode?: unknown };
    if (!res.ok || typeof productId !== "string" || typeof amount !== "number" || typeof currencyCode !== "string") return;
    const order = { orderId, productId, amountMinor: amount, currencyCode };
    for (let i = 0; i < 6 && !trackEnPurchase(order) && readChoice() === "granted"; i += 1) await new Promise((resolve) => setTimeout(resolve, 500));
  } catch {
    // No answer: nothing sent.
  }
}
