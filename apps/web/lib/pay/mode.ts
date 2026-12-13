import "server-only";
import { INTL_USD_CENTS, builtIntlCurrency, intlPriceCurrencyFor, intlProviderOf, type CurrencyCode } from "@/lib/intlPrice";

/**
 * Feature flags for accounts and payments (spec section 12):
 * - `STARLOG_PAYMENTS`:
 *   - `off` (default): no login, no payments; the site as it is today;
 *   - `owner`: sales, sign-up and gifts open for owner-pass devices only;
 *   - `on`: open for everyone;
 *   - `paused` (the rollback): no new orders, accounts or gifts, but existing accounts can still log
 *     in to open, refund or delete what they hold.
 * - 오픈 기념 무료 (the free first tarot reading, until SITE.beta.openingEndsAt) applies in every mode (owner 2026-10-14).
 * - Spending credit a user already holds is never gated by it.
 * - `STARLOG_PAY=mock` swaps Toss for the in-memory mock (tests, e2e, local dev); refused in production.
 */

/** paymentsMode lives in lib/paymentsMode.ts, which the English sign-in page imports without the rest of lib/pay. */
import { paymentsMode, type PaymentsMode } from "../paymentsMode";
export { paymentsMode, type PaymentsMode };

/**
 * New orders, new accounts and signup gifts are open for this device. A production deploy on test
 * keys sells to the owner only, whatever STARLOG_PAYMENTS says: a test payment charges nobody, so the
 * public must never be able to buy credit with one (security M1).
 */
export function salesOpen(mode: PaymentsMode, owner: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  if (paymentsUnbacked(env)) return owner && (mode === "on" || mode === "owner");
  return mode === "on" || (mode === "owner" && owner);
}

/** An existing account may log in on this device (a new one only while salesOpen). */
export function loginOpen(mode: PaymentsMode, owner: boolean, env: NodeJS.ProcessEnv = process.env): boolean {
  return salesOpen(mode, owner, env) || mode === "paused";
}

/** Who takes a payment: Toss (or its in-memory mock) for Korean orders, Dodo for English ones (plan 2026-12-07 task 2.12). */
export type PayProvider = "toss" | "mock" | "dodo";

export function payProvider(env: NodeJS.ProcessEnv = process.env): PayProvider {
  return env.STARLOG_PAY?.trim().toLowerCase() === "mock" ? "mock" : "toss";
}

/** What `payments.mode` a payment made now records. */
export type PayKeyMode = "test" | "live" | "mock";

/**
 * The Toss keys this deploy runs with, by TOSS_SECRET_KEY's prefix (the mock outside production);
 * null without one. Paid credit is spent only from payments made in this mode (ledger reserveUnlock),
 * and Toss is only asked about those (refunds).
 */
export function payKeyMode(env: NodeJS.ProcessEnv = process.env): PayKeyMode | null {
  if (payProvider(env) === "mock") return env.NODE_ENV === "production" ? null : "mock";
  const secret = env.TOSS_SECRET_KEY?.trim() ?? "";
  return secret.startsWith("live_") ? "live" : secret.startsWith("test_") ? "test" : null;
}

/**
 * Security M1/M2, the one rule (B05): a payment made with test keys on a production deploy charged nobody,
 * so it earned nothing: sales open to the owner only (salesOpen), and such a purchase is held and counted
 * like a free reading, its follow-ups booked like free ones. `mode`: whose keys, this deploy's by default,
 * or a payment's recorded payments.mode. A Dodo test-mode payment (`dodo_test`) is the same case (design 5.3).
 */
export function paymentsUnbacked(env: NodeJS.ProcessEnv = process.env, mode: string | null = payKeyMode(env)): boolean {
  return env.NODE_ENV === "production" && (mode === "test" || mode === "dodo_test");
}

/**
 * The widget client key, read at run time through `env` (a literal `process.env.NEXT_PUBLIC_…` would
 * be inlined at build time). It must change together with TOSS_SECRET_KEY, so the server hands it
 * to the checkout page.
 */
export function tossClientKey(env: NodeJS.ProcessEnv = process.env): string {
  return env.NEXT_PUBLIC_TOSS_CLIENT_KEY?.trim() ?? "";
}

/**
 * What stops payments from running, by variable name (never a value); empty when fine: Toss's (tossConfigProblems) and,
 * while English sales are not off, English sales' (intlConfigProblems, plan 2026-12-07 task 3.8).
 */
export function payConfigProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  return [...tossConfigProblems(env), ...intlConfigProblems(env)];
}

/** Toss's keys (tossClient refuses to run on any of these; English settings never stop Korean payments). */
export function tossConfigProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  if (payProvider(env) === "mock") return env.NODE_ENV === "production" ? ["STARLOG_PAY=mock in production"] : [];
  const client = tossClientKey(env);
  const secret = env.TOSS_SECRET_KEY?.trim() ?? "";
  const problems: string[] = [];
  if (!/^(test|live)_gck_\S+$/.test(client)) problems.push("NEXT_PUBLIC_TOSS_CLIENT_KEY");
  if (!/^(test|live)_gsk_\S+$/.test(secret)) problems.push("TOSS_SECRET_KEY");
  if (problems.length === 0 && client.split("_")[0] !== secret.split("_")[0]) problems.push("TOSS keys mix test and live");
  return problems;
}

/**
 * English sales (design 5.3, 10), all secrets so no committed file opens them. English pages never import this module: they
 * ask an API route. `STARLOG_INTL_PAY`: `off` (default, and any other value), `owner` (the owner device and the review
 * account), `on` (everyone, once the Dodo keys are live). Whatever it says, `STARLOG_PAYMENTS=paused` closes English sales
 * too (intlSalesOpen): the outage switch stops both languages.
 */
export type IntlPayMode = "off" | "owner" | "on";

export function intlPayMode(env: NodeJS.ProcessEnv = process.env): IntlPayMode {
  const value = env.STARLOG_INTL_PAY?.trim().toLowerCase();
  return value === "owner" || value === "on" ? value : "off";
}

/** Who takes English payments (`STARLOG_INTL_PROVIDER`): Dodo, Toss (the alternate), or nobody yet. */
export type IntlProvider = "dodo" | "toss";

export function intlProvider(env: NodeJS.ProcessEnv = process.env): IntlProvider | null {
  return intlProviderOf(env);
}

/** The Dodo keys this deploy runs with, as payments.mode records them: by DODO_ENV, and null without a key. */
export type DodoMode = "dodo_test" | "dodo_live";

export function dodoMode(env: NodeJS.ProcessEnv = process.env): DodoMode | null {
  if (!env.DODO_PAYMENTS_API_KEY?.trim()) return null;
  const value = env.DODO_ENV?.trim().toLowerCase();
  return value === "test_mode" ? "dodo_test" : value === "live_mode" ? "dodo_live" : null;
}

/**
 * The Dodo product ids of our six products (`DODO_PRODUCT_IDS`, a secret holding JSON such as `{"tarot":"pdt_…",…}`, design
 * 5.4-1): the test and live dashboards have different ids, so they change with the key. Anything unreadable counts as none.
 */
export function dodoProductIds(env: NodeJS.ProcessEnv = process.env): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(env.DODO_PRODUCT_IDS ?? "");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).filter((entry): entry is [string, string] => typeof entry[1] === "string" && entry[1].trim() !== ""));
  } catch {
    return {};
  }
}

/**
 * English sales' settings (plan 2026-12-07 task 3.8, design 10), by name only; none while STARLOG_INTL_PAY is off:
 * no provider; for Dodo (the mock outside production needs nothing): `on` without a key, a key with DODO_ENV missing or
 * invalid, a key tagged for the other mode, `on` with test_mode keys in production, no webhook key, and any of our six
 * products without a Dodo product id (named by our product id).
 */
export function intlConfigProblems(env: NodeJS.ProcessEnv = process.env): string[] {
  const mode = intlPayMode(env);
  if (mode === "off") return [];
  const provider = intlProvider(env);
  if (!provider) return ["STARLOG_INTL_PROVIDER"];
  if (provider !== "dodo" || (payProvider(env) === "mock" && env.NODE_ENV !== "production")) return [];
  const problems: string[] = [];
  const key = env.DODO_PAYMENTS_API_KEY?.trim() ?? "";
  const dodoEnv = env.DODO_ENV?.trim().toLowerCase();
  if (mode === "on" && !key) problems.push("DODO_PAYMENTS_API_KEY");
  if (key && dodoEnv !== "test_mode" && dodoEnv !== "live_mode") problems.push("DODO_ENV");
  // A key is tagged dodo_test_ / dodo_live_ (keys from before the tags have none and pass; docs/ops/dodo-api-notes.md F1).
  const tag = key.startsWith("dodo_test_") ? "test_mode" : key.startsWith("dodo_live_") ? "live_mode" : null;
  if (tag && (dodoEnv === "test_mode" || dodoEnv === "live_mode") && tag !== dodoEnv) problems.push("DODO_PAYMENTS_API_KEY does not match DODO_ENV");
  if (mode === "on" && env.NODE_ENV === "production" && dodoEnv === "test_mode") problems.push("DODO_ENV=test_mode in production");
  if (!env.DODO_PAYMENTS_WEBHOOK_KEY?.trim()) problems.push("DODO_PAYMENTS_WEBHOOK_KEY");
  const ids = dodoProductIds(env);
  const missing = Object.keys(INTL_USD_CENTS).filter((productId) => !ids[productId]);
  if (missing.length) problems.push(`DODO_PRODUCT_IDS (${missing.join(", ")})`);
  return problems;
}

/**
 * Every payments.mode whose purchases open readings on this deploy (ledger reserveUnlock, plan 2026-12-07 task 2.12): this
 * deploy's Toss keys (`tossMode`), Google Play (always), and this deploy's Dodo keys when set. A `dodo_test` purchase never
 * opens under `dodo_live` keys, nor the reverse.
 */
export function backedModes(env: NodeJS.ProcessEnv = process.env, tossMode: PayKeyMode | null = payKeyMode(env)): string[] {
  return [tossMode, "play", dodoMode(env)].filter((mode): mode is string => mode !== null);
}

/**
 * A new English order may be created (design 5.3's table). Never while STARLOG_INTL_PAY is `off`, nor while STARLOG_PAYMENTS
 * is `paused` (the Korean rollback closes English sales too, owner included: the two share one ledger, owner decision
 * 2026-12-07) or `off` (unset included: nobody can sign in to buy, design 5.3). `owner`: the caller's owner pass or review account, the same
 * `ctx.owner || isReviewer(...)` as the Korean order route. Everyone only while `on`, and on a production deploy only with
 * the live keys of the provider that takes the payment (STARLOG_INTL_PROVIDER), never another's: test keys charge nobody
 * (M1, as salesOpen), and without a provider or its key there is nothing to sell yet.
 * Never, the owner included, while the runtime provider takes another currency than the one this build's English pages show
 * (`built`, lib/intlPrice.ts builtIntlCurrency; review S2): a page built for won with Dodo's secret, or for dollars with
 * Toss's, would show one price and charge another. Logged once per Worker isolate and direction (pay.intl_currency_mismatch):
 * the status route asks this on every checkout visit.
 */
/** The mismatches already logged in this isolate, as `built>charged` (intlSalesOpen). */
const mismatchLogged = new Set<string>();

export function intlSalesOpen(env: NodeJS.ProcessEnv, owner: boolean, built: CurrencyCode = builtIntlCurrency()): boolean {
  const mode = intlPayMode(env);
  // The outage switch stops both languages (owner decision 2026-12-07): the two share one ledger. Off, nobody signs in to buy.
  const korean = paymentsMode(env);
  if (mode === "off" || korean === "paused" || korean === "off") return false;
  const charged = intlPriceCurrencyFor(env);
  if (charged !== built) {
    if (!mismatchLogged.has(`${built}>${charged}`)) {
      mismatchLogged.add(`${built}>${charged}`);
      console.error(JSON.stringify({ evt: "pay.intl_currency_mismatch", built, provider: intlProvider(env) ?? "none", charged }));
    }
    return false;
  }
  if (owner) return true;
  if (mode !== "on") return false;
  if (env.NODE_ENV !== "production") return true;
  const provider = intlProvider(env);
  return provider === "dodo" ? dodoMode(env) === "dodo_live" : provider === "toss" && payKeyMode(env) === "live";
}
