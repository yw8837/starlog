"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { Button } from "@/components/ui/Button";
import { logout, refreshAccount, useAccount, type AccountUser } from "@/lib/account/client";
import { withQuery } from "@/lib/account/returnTo";
import { switchPath } from "@/lib/i18n/paths";
import { hrefIn } from "@/lib/i18n/scope";
import { postJson } from "@/lib/reading/api";
import { reloadPage } from "@/lib/reloadPage";
import { removeServerChapters } from "@/lib/storage/chaptersStore";
import { clearDaily } from "@/lib/storage/dailyStore";
import { loginStatusKey } from "../login/loginStatus";
import s from "./EnAccountView.module.css";
import { EnDeleteNotice, type EnDeleteNoticeCopy } from "./EnDeleteNotice";

/** The flags the auth routes bring back to this page (?account=, ?delete=, ?login=). */
export type EnAccountStatus = { account?: string; delete?: string; login?: string };

/** ?delete= flags (app/api/auth/google/*) as keys of messages/en/account.json; any other flag is "failed", as on the Korean screen. */
const DELETE_STATUS = {
  failed: "deleteStatus.failed",
  mismatch: "deleteStatus.mismatch",
  "refund-failed": "deleteStatus.refundFailed",
  pending: "deleteStatus.pending",
  "in-use": "deleteStatus.inUse",
  cancel: "deleteStatus.cancel",
  unavailable: "deleteStatus.unavailable",
  "in-app": "deleteStatus.inApp",
} as const;

/**
 * Deleting on this page: a Google account (the one sign-in English screens offer), its purchases explained in English first
 * (EnDeleteNotice, plan 2026-12-07 task 7.6). Any other account, and the review account, is deleted on the Korean page, and
 * never a word about Kakao here.
 */
const deletableHere = (user: AccountUser) => Boolean(user.google) && !user.review;

/**
 * After a sign-out or the account's deletion, what the Korean screen's forgetAccountOnDevice (lib/storage/sync.ts, which
 * reaches lib/premium) does to this device's records: today's card and the account's readings leave, the ones opened
 * here without the account stay; a match reading's partner seal stays after a sign-out only.
 */
function forgetAccountReadings(accountDeleted: boolean) {
  clearDaily();
  removeServerChapters({ keepSeals: !accountDeleted });
}

type EnAccountViewProps = {
  status: EnAccountStatus;
  /** the deletion notice's copy (messages/en/pay.json deleteNotice) and the product names, from the server page */
  deleteNotice: EnDeleteNoticeCopy;
  /** tests: replaces the browser navigation */
  navigate?: (url: string) => void;
};

/**
 * The English account page's body (plan 2026-12-02 Stage 1.6): how the account signs in (Google, or no provider named),
 * sign out (lib/account/client.ts logout, then the page loads again, as on the Korean screen), and deleting the account
 * through the existing API (/api/account/delete-intent, then Google's re-check, coming back here with returnTo=/en/me),
 * confirmed in the page. A visitor gets Sign in while signing in is open, else the line that it isn't. Every line is English from
 * messages/en: the API's error codes and the routes' flags are mapped, the server's (Korean) text and the account's
 * nickname never shown.
 */
export function EnAccountView({ status, deleteNotice, navigate = (url) => window.location.assign(url) }: EnAccountViewProps) {
  const t = useT("account");
  const tl = useT("login");
  const account = useAccount();
  const [sheet, setSheet] = useState(false);
  const [notice, setNotice] = useState(() => {
    if (status.account === "deleted") return t("deleted");
    if (status.delete) return t(Object.hasOwn(DELETE_STATUS, status.delete) ? DELETE_STATUS[status.delete as keyof typeof DELETE_STATUS] : DELETE_STATUS.failed);
    const login = loginStatusKey(status.login);
    return login ? tl(login) : "";
  });

  // Only once /api/me says nobody is signed in: a crafted ?account=deleted link must not take a signed-in visitor's readings
  // and seals off this device (nor one whose account could not be read).
  const signedOut = Boolean(account && !account.user);
  useEffect(() => {
    if (status.account === "deleted" && signedOut) forgetAccountReadings(true);
  }, [status.account, signedOut]);

  // The account's readings leave this device, then the whole page loads again, as on the Korean screen: no page the
  // router cached while signed in stays.
  const signOut = () =>
    void logout().then((ok) => {
      if (!ok) return setNotice(t("signOutFailed"));
      forgetAccountReadings(false);
      reloadPage();
    });

  const startDelete = async () => {
    const res = await postJson<{ url: string }>("/api/account/delete-intent", {});
    if (res.ok) return navigate(withQuery(res.data.url, { returnTo: hrefIn("en", "/me") }));
    setSheet(false);
    setNotice(res.error.code === "RATE_LIMIT" ? tl("status.busy") : res.error.code === "LOGIN_REQUIRED" ? t("deleteStatus.loginRequired") : t("deleteStatus.unavailable"));
    // The session is gone: asked again, so the signed-out box replaces Sign out and Delete account.
    if (res.error.code === "LOGIN_REQUIRED") void refreshAccount();
  };

  const user = account?.user;
  return (
    <div className={s.col}>
      {/* A div, not a second <header> (banner) beside the tab bar's. */}
      <div className={s.profile}>
        <div className={s.profileText}>
          <h1 className={s.nickname}>{t("title")}</h1>
        </div>
      </div>

      {account === null ? (
        // /api/me failed: whether this is a member is not known, so neither view is shown.
        <section className={s.beta} aria-labelledby="account-error-title">
          <h2 id="account-error-title" className={s.betaTitle}>
            {t("loadError.title")}
          </h2>
          <p className={s.betaText}>{t("loadError.body")}</p>
          <Button block onClick={() => void refreshAccount()}>
            {t("loadError.retry")}
          </Button>
        </section>
      ) : user ? (
        <section className={s.account} aria-labelledby="account-provider">
          <p id="account-provider" className={s.muted}>
            {user.google ? t("provider.google") : t("provider.other")}
          </p>
          <div className={s.actions}>
            <button type="button" className={s.link} onClick={signOut}>
              {t("signOut")}
            </button>
            {deletableHere(user) ? (
              <button type="button" className={s.link} onClick={() => setSheet(true)}>
                {t("delete.open")}
              </button>
            ) : null}
          </div>
          {deletableHere(user) ? null : (
            // The way out to the Korean account page, made as the Korean-language link (LangSwitch) makes its own: the same
            // page's Korean path (switchPath), a plain <a> (another root layout: a full page load), hrefLang="ko" and
            // data-locale-exit; English text, so no lang="ko". /me is in the English scope, so lib/i18n/enLinkRule.ts lets it through.
            <a href={switchPath("/me", "ko")} hrefLang="ko" data-locale-exit="" className={s.link}>
              {t("delete.korean")}
            </a>
          )}
        </section>
      ) : account ? (
        <section className={s.beta} aria-labelledby="signed-out-title">
          <h2 id="signed-out-title" className={s.betaTitle}>
            {t("signedOut")}
          </h2>
          {account.login ? (
            <Button href={hrefIn("en", `/login?next=${encodeURIComponent(hrefIn("en", "/me"))}`)} block>
              {t("signIn")}
            </Button>
          ) : (
            // Signing in is closed: no button, but the line the sign-in page says then, so this box is not a dead end.
            <p className={s.muted}>{tl("status.unavailable")}</p>
          )}
        </section>
      ) : null}

      {/* In the page, not components/ui/Modal: its close button is labelled in Korean. */}
      {sheet && user ? (
        <section className={s.confirm} aria-labelledby="delete-title">
          <h2 id="delete-title" className={s.sectionTitle}>
            {t("delete.title")}
          </h2>
          <p>{t("delete.body")}</p>
          <EnDeleteNotice user={user} {...deleteNotice} />
          {/* A reading being opened: the server would refuse (IN_USE); the button waits, the notice says why. */}
          <button type="button" className={s.danger} disabled={user.opening.length > 0} onClick={() => void startDelete()}>
            {t("delete.confirm")}
          </button>
          <Button variant="secondary" block onClick={() => setSheet(false)}>
            {t("delete.cancel")}
          </Button>
        </section>
      ) : null}

      <p className={s.notice} role="status">
        {notice}
      </p>
    </div>
  );
}
