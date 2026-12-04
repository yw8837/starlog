"use client";

import Link from "next/link";
import { Rabbit } from "@/components/characters/Rabbit";
import { useT } from "@/components/i18n/LocaleProvider";
import { Stepper } from "@/components/tarot/Stepper";
import { Checkbox } from "@/components/ui/Checkbox";
import { useLoginStart } from "@/lib/account/useLoginStart";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import s from "../../../(ko)/login/LoginPanel.module.css";

type GoogleFirstPanelProps = {
  /** where to come back after Google: an English page in the scope (page.tsx makes sure) */
  next: string;
  /** the ?login= flag a previous attempt brought back */
  status: string | null;
  /** tests: replaces the browser navigation */
  navigate?: (url: string) => void;
};

/** The ?login= flags a sign-in brings back, in English; anything else (ok, unknown) says nothing. Never the server's own text. */
const STATUS = {
  cancel: "status.cancel",
  failed: "status.failed",
  closed: "status.closed",
  unavailable: "status.unavailable",
  busy: "status.busy",
  "in-app": "status.inApp",
} as const;
const isStatus = (flag: string | null): flag is keyof typeof STATUS => flag !== null && Object.hasOwn(STATUS, flag);

/**
 * The English sign-in (plan 2026-12-02 Stage 1.6): Google only, the 14+ box first, then the same start as the Korean
 * LoginPanel (lib/account/useLoginStart.ts) and its styles, in English from messages/en/login.json. In an app's browser,
 * where Google refuses to sign in, it asks for Safari or Chrome (no Kakao way round). The Terms and the Privacy Policy
 * link to their English pages once in the scope (Stage 1.7), to the Korean originals until then (review M3).
 */
export function GoogleFirstPanel({ next, status, navigate = (url) => window.location.assign(url) }: GoogleFirstPanelProps) {
  const t = useT("login");
  const { adult, confirmAge, showError, failure, checkbox, inApp, start } = useLoginStart(next, navigate);
  const flag = failure ?? status;
  const note = isStatus(flag) ? t(STATUS[flag]) : null;
  // Its English page once in the scope (Stage 1.7); until then the Korean original, a plain <a> (a full page load: another
  // root layout) marked as a way out, which lib/i18n/scope.ts KO_POLICY_EXITS allows (review M3).
  const policy = (path: string, label: string) =>
    inScope("en", path) ? (
      <Link href={hrefIn("en", path)}>{label}</Link>
    ) : (
      <a href={path} hrefLang="ko" data-locale-exit="">
        {label}
      </a>
    );

  return (
    <div className={s.screen}>
      <Stepper label={t("label")} backHref={next} backLabel={t("back")} />

      <div className={s.intro}>
        <div className={s.hero}>
          {/* No tap reaction, as the English home's cat: its speech bubble is Korean (components/characters/Rabbit.tsx). */}
          <Rabbit outfit="tarot" action="write" size={168} reactOnTap={false} label={t("rabbit")} />
        </div>
        <h1 className={s.title}>{t("title")}</h1>
      </div>

      <div className={s.form}>
        <p className="sr-only" role="status">
          {note ?? ""}
        </p>
        {note ? <p className={s.error}>{note}</p> : null}
        <Checkbox ref={checkbox} checked={adult} onChange={confirmAge} invalid={showError} describedBy={showError ? "age-error" : undefined}>
          {t("age")}
        </Checkbox>
        {showError ? (
          <p id="age-error" className={s.error} role="alert">
            {t("ageError")}
          </p>
        ) : null}

        <button type="button" className={`${s.provider} ${s.google}`} onClick={() => void start("google")}>
          {/* Google's standard-colour G, as in its sign-in buttons: never recoloured. */}
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          {t("google")}
        </button>
        {inApp && status !== "in-app" ? <p className={s.consent}>{t("inApp")}</p> : null}

        <p className={s.consent}>
          {t("consent.before")} {policy("/terms", t("consent.terms"))} {t("consent.between")} {policy("/privacy", t("consent.privacy"))}
          {t("consent.after")}
        </p>
      </div>
    </div>
  );
}
