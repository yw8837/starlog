"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "@/lib/account/client";
import { enStartPath } from "@/lib/enStart";
import type myReadingsCopy from "@/lib/i18n/messages/en/myReadings.json";
import type productsCopy from "@/lib/i18n/messages/en/products.json";
import { hrefIn } from "@/lib/i18n/scope";
import { getJson } from "@/lib/reading/api";

/** A row of GET /api/readings/en/list. */
interface Row {
  id: string;
  kind: string;
  createdAt: number;
}

function parseRows(value: unknown): Row[] | null {
  if (!value || typeof value !== "object" || !Array.isArray((value as { readings?: unknown }).readings)) return null;
  return (value as { readings: unknown[] }).readings.flatMap((raw): Row[] => {
    if (!raw || typeof raw !== "object") return [];
    const v = raw as Record<string, unknown>;
    return typeof v.id === "string" && /^[a-z0-9]{20}$/.test(v.id) && typeof v.kind === "string" && typeof v.createdAt === "number"
      ? [{ id: v.id, kind: v.kind, createdAt: v.createdAt }]
      : [];
  });
}

/**
 * My English readings on /en/me (plan 2026-12-07 review B2, design: the order history always shows on /en/me), in a build with
 * the commerce pages on. First what is paid for and not opened yet (the account's English lots, /api/me?locale=en), each
 * with "Open" to its reading's start page (lib/enStart.ts, the locks' own table), so no purchase is left without a way in, or,
 * when all its lots are on hold (a payment under review), the on-hold line and no Open; then
 * every English reading saved in the account (GET /api/readings/en/list), newest first, each opening its chapter
 * (/en/chapter/<id>). Nothing for a visitor, and nothing while there is neither. Copy comes from the server page.
 */
export function EnReadingList({ copy, products, onHold }: { copy: typeof myReadingsCopy; products: typeof productsCopy; /** pay.json orders.held */ onHold: string }) {
  const account = useAccount();
  const user = account?.user ?? null;
  const [rows, setRows] = useState<Row[] | null | "error">(null);

  const signedIn = Boolean(user);
  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    void getJson<unknown>("/api/readings/en/list").then((res) => {
      if (live) setRows((res.ok ? parseRows(res.data) : null) ?? "error");
    });
    return () => {
      live = false;
    };
  }, [signedIn]);

  if (!user) return null;
  const nameOf = (id: string) => (Object.hasOwn(products, id) ? products[id as keyof typeof products].name : null);
  // one line per reading: a set's two lots are two readings. Open while any lot of it is free to open; a reading whose lots are
  // all on hold (a dispute, a refund under review) says so and has no Open: it waits for the operator
  const ready = [...new Set(user.unused.map((lot) => lot.productId))].flatMap((productId) => {
    const start = enStartPath(productId);
    const name = nameOf(productId);
    const free = user.unused.some((lot) => lot.productId === productId && !lot.held);
    return start && name ? [{ productId, name, href: free ? hrefIn("en", start) : null }] : [];
  });
  const saved = rows === null || rows === "error" ? [] : rows.flatMap((row) => (nameOf(row.kind) ? [{ ...row, name: nameOf(row.kind)! }] : []));
  if (ready.length === 0 && saved.length === 0 && rows !== "error") return null;

  const date = new Intl.DateTimeFormat("en-US", { dateStyle: "medium" });
  return (
    <>
      {ready.length > 0 ? (
        <section aria-labelledby="en-ready-title" data-en-ready="">
          <h2 id="en-ready-title">{copy.readyTitle}</h2>
          <p>{copy.readyLead}</p>
          <ul>
            {ready.map((lot) => (
              <li key={lot.productId}>
                {lot.name} · {lot.href ? <Link href={lot.href}>{copy.open}</Link> : <span data-en-on-hold="">{onHold}</span>}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {rows === "error" ? (
        <p role="alert">{copy.loadError}</p>
      ) : saved.length > 0 ? (
        <section aria-labelledby="en-readings-title" data-en-readings="">
          <h2 id="en-readings-title">{copy.title}</h2>
          <ul>
            {saved.map((row) => (
              <li key={row.id}>
                <Link href={hrefIn("en", `/chapter/${row.id}`)}>
                  {row.name} · {date.format(row.createdAt)}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
