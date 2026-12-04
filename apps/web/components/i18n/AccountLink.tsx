"use client";

import Link from "next/link";
import { useAccount } from "@/lib/account/client";
import { hrefIn } from "@/lib/i18n/scope";

type AccountLinkProps = {
  /** The page's path without /en (an EN_PATHS entry): a sign-in comes back to it. */
  path: string;
  /** English, from the header (messages/en/shell.json account.*): this island holds no copy of its own. */
  labels: { signIn: string; account: string };
  className?: string;
};

/**
 * The English header's account island (plan 2026-12-02 Stage 1.6, English pages only): the account page, /en/me, for a
 * signed-in visitor; Sign in, coming back to this page, for one who may sign in (/api/me `login`); nothing while the
 * account is not known (loading, or /api/me failed) or signing in is closed. The account's nickname is never shown.
 */
export function AccountLink({ path, labels, className }: AccountLinkProps) {
  const account = useAccount();
  if (account?.user) {
    return (
      <Link href={hrefIn("en", "/me")} className={className}>
        {labels.account}
      </Link>
    );
  }
  if (!account?.login) return null;
  return (
    <Link href={hrefIn("en", `/login?next=${encodeURIComponent(hrefIn("en", path))}`)} className={className}>
      {labels.signIn}
    </Link>
  );
}
