import "server-only";
import { dodoMode, payKeyMode } from "../mode";
import type { ProviderId } from "../price";
import type { PayMode } from "./types";

/**
 * The provider registry (plan 2026-12-07 task 2.12, design 5.1): who settles an order (orders.provider, migration 0028) and
 * the payments.mode this deploy records for it, null when this deploy holds no keys for that provider (nothing may be sent
 * to it). Google Play records `play` under any keys. Stage 3 registers the Dodo adapter here (task 3.4).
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
