import "server-only";
import { dodoMode, dodoProductIds, intlConfigProblems, payKeyMode, payProvider } from "../mode";
import type { ProviderId } from "../price";
import { createDodoProvider, type DodoProvider } from "./dodo";
import { createDodoClient } from "./dodoClient";
import { MOCK_DODO_PRODUCT_IDS, mockDodo } from "./dodoMock";
import type { PayMode } from "./types";

/**
 * The provider registry (plan 2026-12-07 task 2.12, design 5.1): who settles an order (orders.provider, migration 0028) and
 * the payments.mode this deploy records for it, null when this deploy holds no keys for that provider (nothing may be sent
 * to it). Google Play records `play` under any keys. The Dodo adapter is dodoProvider below (task 3.4).
 */
export interface ProviderEntry {
  id: ProviderId;
  mode: PayMode | null;
}

export function providerFor(order: { provider: string }, env: NodeJS.ProcessEnv = process.env): ProviderEntry | null {
  switch (order.provider) {
    case "toss":
    case "mock":
      return { id: order.provider, mode: payKeyMode(env) };
    case "play":
      return { id: "play", mode: "play" };
    case "dodo":
      return { id: "dodo", mode: dodoMode(env) };
    default:
      return null;
  }
}

let loggedIntlProblems = "";

/**
 * English sales' config problems (mode.ts intlConfigProblems), by name, logged once per distinct set (design 10). Also called
 * by the orders route before it answers PAY_UNAVAILABLE without STARLOG_INTL_PROVIDER, when dodoProvider is never reached.
 */
export function logIntlConfigProblems(env: NodeJS.ProcessEnv = process.env): void {
  const problems = intlConfigProblems(env);
  const seen = problems.join("|");
  if (!problems.length || seen === loggedIntlProblems) return;
  loggedIntlProblems = seen;
  console.error(JSON.stringify({ evt: "config.intl_pay_invalid", problems }));
}

/**
 * This deploy's Dodo (task 3.4): the in-memory mock under STARLOG_PAY=mock outside production (payments recorded `mock`,
 * which only a mock deploy opens), else the API with DODO_PAYMENTS_API_KEY on DODO_ENV's host; null without a key or a
 * valid DODO_ENV (nothing may be sent to Dodo). `timeoutMs` shortens each call (the cron's budget).
 */
export function dodoProvider(env: NodeJS.ProcessEnv = process.env, options: { timeoutMs?: number } = {}): DodoProvider | null {
  logIntlConfigProblems(env);
  if (payProvider(env) === "mock") return env.NODE_ENV === "production" ? null : createDodoProvider(mockDodo, { mode: "mock", productIds: MOCK_DODO_PRODUCT_IDS });
  const mode = dodoMode(env);
  if (!mode) return null;
  const client = createDodoClient(env.DODO_PAYMENTS_API_KEY!.trim(), mode === "dodo_live" ? "live_mode" : "test_mode", fetch, options.timeoutMs);
  return createDodoProvider(client, { mode, productIds: dodoProductIds(env) });
}
