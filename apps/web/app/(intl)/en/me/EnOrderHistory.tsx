"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { refreshAccount, useAccount } from "@/lib/account/client";
import { payApiLine } from "@/lib/i18n/apiLine.en";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type payCopy from "@/lib/i18n/messages/en/pay.json";
import type productsCopy from "@/lib/i18n/messages/en/products.json";
import { formatMoney } from "@/lib/i18n/money";
import { getJson, postJson } from "@/lib/reading/api";

/** A row of GET /api/pay/orders?locale=en (lib/pay/orders.ts OrderListItem), as far as this list reads it. */
interface Order {
  orderId: string;
  productId: string;
  amount: number;
  currencyCode: "USD" | "KRW";
  status: "confirming" | "paid" | "refunding" | "refunded";
  createdAt: number;
  refundable: boolean;
  opened: boolean;
  refunded: number;
  unfinished: boolean;
  held: boolean;
}

const STATUSES = ["confirming", "paid", "refunding", "refunded"] as const;

function parseOrders(value: unknown): Order[] | null {
  if (!value || typeof value !== "object" || !Array.isArray((value as { orders?: unknown }).orders)) return null;
  return (value as { orders: unknown[] }).orders.flatMap((raw): Order[] => {
    if (!raw || typeof raw !== "object") return [];
    const v = raw as Record<string, unknown>;
    if (typeof v.orderId !== "string" || typeof v.productId !== "string" || typeof v.amount !== "number" || typeof v.createdAt !== "number") return [];
    const status = STATUSES.find((known) => known === v.status);
    if (!status) return [];
    return [{
      orderId: v.orderId, productId: v.productId, amount: v.amount, currencyCode: v.currencyCode === "KRW" ? "KRW" : "USD", status, createdAt: v.createdAt,
      refundable: v.refundable === true, opened: v.opened === true, refunded: typeof v.refunded === "number" ? v.refunded : 0,
      unfinished: v.unfinished === true, held: v.held === true,
    }];
  });
}

const fill = (line: string, values: Record<string, string>) => line.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all);

export interface EnOrderHistoryProps {
  copy: typeof payCopy;
  products: typeof productsCopy;
  errors: typeof apiCopy;
  /** tests: the clock the 7-day refund window is read by */
  now?: () => number;
}

/**
 * The English purchases on /en/me (plan 2026-12-07 task 7.4, design 5.11), from GET /api/pay/orders?locale=en: date, product,
 * amount in its currency, status, opened or not, a partial refund, a held order (an open dispute or a refund under review), and
 * a refund button with its amount. The amount and the window come from the English account answer (/api/me?locale=en
 * `unused[].refundAmount`, `refundUntil`), which already counts what a set's opened part keeps; the button shows only while
 * the order is refundable, not held, and inside the window. It reads nothing but those answers and the copy handed in.
 */
export function EnOrderHistory({ copy, products, errors, now = Date.now }: EnOrderHistoryProps) {
  const account = useAccount();
  const user = account?.user ?? null;
  const [orders, setOrders] = useState<Order[] | null | "error">(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const res = await getJson<unknown>("/api/pay/orders?locale=en");
    const parsed = res.ok ? parseOrders(res.data) : null;
    setOrders(parsed ?? "error");
  }, []);

  const signedIn = Boolean(user);
  useEffect(() => {
    if (signedIn) void load();
  }, [signedIn, load]);

  if (!user || orders === null) return null;
  if (orders === "error") return <p role="alert">{copy.orders.loadError}</p>;
  if (orders.length === 0) return null;

  const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
  const nameOf = (id: string) => (Object.hasOwn(products, id) ? products[id as keyof typeof products].name : id);
  const refundOf = (order: Order) => {
    if (order.status !== "paid" || !order.refundable || order.held) return null;
    const item = user.unused.find((entry) => entry.orderId === order.orderId && entry.refundAmount !== undefined && entry.refundUntil);
    if (!item?.refundAmount || !item.refundUntil || Date.parse(item.refundUntil) < now()) return null;
    return item.refundAmount;
  };

  const refund = async (order: Order, amount: number) => {
    setBusy(true);
    setError("");
    const res = await postJson<{ status?: unknown; amount?: unknown }>("/api/pay/refund", { orderId: order.orderId, amount });
    setBusy(false);
    setAsking(null);
    if (!res.ok) {
      // PAY_FAILED here is the refund failing, never api.PAY_FAILED's payment line ("You haven't been charged").
      setError(res.error.code === "PAY_FAILED" ? copy.orders.refundFailed : payApiLine(errors, res.error.code, res.error));
      if (res.error.code === "REFUND_AMOUNT_CHANGED") void Promise.all([load(), refreshAccount()]);
      return;
    }
    const money = formatMoney(typeof res.data.amount === "number" ? res.data.amount : amount, order.currencyCode, "en");
    setDone((was) => ({ ...was, [order.orderId]: res.data.status === "refunded" ? fill(copy.orders.refunded, { amount: money }) : copy.orders.refundingNote }));
    void Promise.all([load(), refreshAccount()]);
  };

  return (
    <section aria-labelledby="en-orders-title">
      <h2 id="en-orders-title">{copy.orders.title}</h2>
      {error ? <p role="alert">{error}</p> : null}
      <ul>
        {orders.map((order) => {
          const money = (amount: number) => formatMoney(amount, order.currencyCode, "en");
          const refundAmount = refundOf(order);
          return (
            <li key={order.orderId}>
              <p>
                {date.format(order.createdAt)} · {nameOf(order.productId)} · {money(order.amount)} · {copy.orders.status[order.status]}
                {order.status === "paid" ? ` · ${order.opened ? copy.orders.opened : copy.orders.unopened}` : ""}
              </p>
              {order.status === "paid" && order.refunded > 0 ? <p>{fill(copy.orders.partRefunded, { amount: money(order.refunded) })}</p> : null}
              {order.unfinished ? <p>{copy.orders.unfinished}</p> : null}
              {order.held ? <p>{copy.orders.held}</p> : null}
              {order.status === "refunding" && !done[order.orderId] ? <p>{copy.orders.refundingNote}</p> : null}
              {done[order.orderId] ? <p role="status">{done[order.orderId]}</p> : null}
              {refundAmount && !done[order.orderId] ? (
                asking === order.orderId ? (
                  <div>
                    <p>{fill(copy.orders.refundConfirm, { amount: money(refundAmount) })}</p>
                    <Button disabled={busy} onClick={() => void refund(order, refundAmount)}>
                      {copy.orders.refundYes}
                    </Button>{" "}
                    <Button variant="ghost" disabled={busy} onClick={() => setAsking(null)}>
                      {copy.orders.refundNo}
                    </Button>
                  </div>
                ) : (
                  <Button variant="secondary" onClick={() => setAsking(order.orderId)}>
                    {fill(copy.orders.refund, { amount: money(refundAmount) })}
                  </Button>
                )
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
