"use client";

import { useEffect, useState } from "react";
import { refreshAccount, useAccount, type AccountState } from "@/lib/account/client";

/**
 * How this account may open a paid English reading of `productId` (plan 2026-12-07 tasks 8.5, 8.7): an unheld English purchase
 * of it (or one being opened with a purchase), the owner pass, or neither (null: the checkout). /api/me?locale=en lists English
 * lots only (lib/account/client.ts). Who may really open it stays the server's to say.
 */
export function methodFor(account: AccountState, productId: string): "paid" | "owner" | null {
  const user = account.user;
  if (!user) return null;
  if (user.unused.some((lot) => lot.productId === productId && !lot.held) || user.opening.some((o) => o.productId === productId && o.currency === "paid")) return "paid";
  return account.owner ? "owner" : null;
}

/** The account, asked afresh once on this screen (a purchase made a moment ago, or a sign-in, must count); `ready` once it answered. */
export function useFreshAccount(): { ready: boolean; account: AccountState | null | undefined } {
  const account = useAccount();
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    let live = true;
    void refreshAccount(undefined, { keep: true }).then(() => {
      if (live) setChecked(true);
    });
    return () => {
      live = false;
    };
  }, []);
  return { ready: checked && account !== undefined, account };
}
