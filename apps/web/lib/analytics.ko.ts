import { GA_MEASUREMENT_ID, gaDisableKey } from "./analytics";
import { readChoice } from "./analyticsConsent";
import { gaRevisionInForce } from "./legal";

/**
 * The Korean funnel events, in a module of their own as lib/analytics.en.ts is (the shared lib/analytics.ts stays as it is):
 * a free tool started and its result seen, a paid offer or the 가족·친구 link followed, a payment started and paid. They go
 * through the gtag that components/seo/GoogleAnalytics.tsx sets up, so: nothing before the visitor allowed it
 * (lib/analyticsConsent.ts), nothing while gtag is not there or GA's disable flag is set, and the Meta pixel is never touched
 * here (components/seo/MetaPixel.tsx keeps its own purchase). Every event carries `locale: "ko"`. No URL, address or birth
 * date goes out: a value that is an address or holds an email is dropped, a path keeps its path only.
 */
export type KoEvent = "tool_start" | "free_result_view" | "paid_cta_click" | "family_cta_click" | "checkout_start" | "purchase";
export type KoParams = Record<string, string | number | undefined>;
/** The Korean free tools whose start and result are counted. */
export type KoTool = "keyword_2027" | "birth_card" | "now" | "own_cards";
/** The results with a 가족·친구 것도 보기 link: two free tools and three paid readings (tool values in one style, underscores). */
export type KoFamilyTool = "keyword_2027" | "birth_card" | "saju" | "newyear_2027" | "match";
/** Where a free result was opened from: the tool's own form on this page load, or straight in (a shared link, a search). */
export type KoEntry = "form" | "landing";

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

function clean(params: KoParams): Record<string, string | number> {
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
 * result: it is dropped right after (in a moment, so React's dev replay of the same mount still reads "form"), and a paired
 * card's link opened from that result is a landing.
 */
export function resultEntry(tool: KoTool): KoEntry {
  if (!started.has(tool)) return "landing";
  setTimeout(() => started.delete(tool), 0);
  return "form";
}

/** Sends one event, `locale: "ko"` added (and `extra`, gtag's own fields, as given); returns whether it was handed to gtag. */
function send(event: KoEvent, params: KoParams, extra: Record<string, unknown> = {}): boolean {
  if (event === "tool_start" && typeof params.tool === "string") started.add(params.tool);
  if (typeof window === "undefined" || !allowed()) return false;
  window.gtag!("event", event, { ...clean(params), ...extra, locale: "ko" });
  return true;
}

/** Sends one event, `locale: "ko"` added; returns whether it was sent. */
export function trackKo(event: KoEvent, params: KoParams = {}): boolean {
  return send(event, params);
}

/**
 * For an event a screen sends as it mounts: on the first page of a visit GoogleAnalytics sets gtag up after the screen's own
 * effects, so try again every half second for 10 s while the visitor has allowed GA. Returns the cancel function for the
 * effect's cleanup.
 */
export function trackKoWhenReady(event: KoEvent, params: KoParams = {}): () => void {
  return whenReady(() => trackKo(event, params));
}

/** trackKoWhenReady's retry, for any sender that answers whether it was sent (or was before). */
function whenReady(send: () => boolean): () => void {
  if (typeof window === "undefined" || send()) return () => {};
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    if (send() || tries >= 20 || readChoice() !== "granted") clearInterval(timer);
  }, 500);
  return () => clearInterval(timer);
}

const PURCHASE_KEY = "starlog.ko.purchase.";
/** gtag's event_timeout for `purchase`: gtag.js calls event_callback once the hit went out or this long has passed. */
const PURCHASE_TIMEOUT_MS = 2000;
/**
 * Our own limit, for the whole hold of a paid screen (gtag set up, then its answer), beside the Meta pixel's own: the data layer
 * stub (components/seo/GoogleAnalytics.tsx) only queues, and never calls back before gtag.js loads.
 */
const PURCHASE_GIVE_UP_MS = PURCHASE_TIMEOUT_MS + 500;

type PaidOrder = { orderId: string; productId?: string; amountKrw: number };

/**
 * `purchase` of a paid order (Toss or Google Play): the amount in won as value (won have no minor unit), KRW, the product as
 * item_id and the order as transaction_id, by beacon. Resolves once gtag.js answers its event_callback (true), or after
 * `giveUpMs` (PURCHASE_GIVE_UP_MS by default) without an answer, or at once when it cannot be sent (false). Only an answered one is marked in this tab
 * session (a reload of the success page does not count it twice); an unanswered or unsent one may be sent by a later load,
 * GA's transaction_id dedupes it. True at once when it was answered before.
 */
export function trackKoPurchase(order: PaidOrder, giveUpMs: number = PURCHASE_GIVE_UP_MS): Promise<boolean> {
  if (typeof window === "undefined") return Promise.resolve(false);
  const key = `${PURCHASE_KEY}${order.orderId}`;
  try {
    if (window.sessionStorage.getItem(key)) return Promise.resolve(true);
  } catch {
    // Storage refused: the event may repeat on a reload, GA's transaction_id dedupes it.
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = (answered: boolean) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (answered) {
        try {
          window.sessionStorage.setItem(key, "1");
        } catch {
          // Same as above.
        }
      }
      resolve(answered);
    };
    const timer = setTimeout(() => finish(false), giveUpMs);
    const handed = send(
      "purchase",
      // the page moves on right after: a beacon survives the page change
      { value: order.amountKrw, currency: "KRW", item_id: order.productId, transaction_id: order.orderId, transport_type: "beacon" },
      { event_callback: () => finish(true), event_timeout: Math.min(PURCHASE_TIMEOUT_MS, giveUpMs) },
    );
    if (!handed) finish(false);
  });
}

/**
 * trackKoPurchase as a paid screen sends it before it moves on, within one deadline of PURCHASE_GIVE_UP_MS in all (the hold
 * stays beside the Meta pixel's): gtag may not be set up yet on a fast confirm, so wait for it while GA is allowed, then for
 * gtag.js's answer, each only for the time left. Without consent it answers at once. Never throws.
 */
export async function trackKoPurchaseSoon(order: PaidOrder): Promise<void> {
  if (typeof window === "undefined" || readChoice() !== "granted") return;
  const deadline = Date.now() + PURCHASE_GIVE_UP_MS;
  const left = () => deadline - Date.now();
  try {
    while (!allowed() && readChoice() === "granted" && left() > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(500, left())));
    if (allowed() && left() > 0) await trackKoPurchase(order, left());
  } catch {
    // never in the way of opening the reading
  }
}
