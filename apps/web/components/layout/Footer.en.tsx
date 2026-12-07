import Link from "next/link";
import { Fragment } from "react";
import { Wordmark } from "@/components/brand/Wordmark";
import { LangSwitch } from "@/components/i18n/LangSwitch";
import { SITE } from "@/lib/config";
import commerce from "@/lib/i18n/messages/en/pricing.json";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import styles from "./Footer.module.css";

/**
 * The two policies, each shown once its English page exists (lib/i18n/scope.ts); the privacy policy set apart as on the
 * Korean footer. Then the account page: under 1024px the header and its AccountLink are hidden, so this plain link is how
 * a phone reaches /en/me (and its Sign in); it asks /api/me nothing.
 */
const LINKS = [
  { path: "/privacy", key: "footer.privacy", emphasis: true },
  { path: "/terms", key: "footer.terms", emphasis: false },
  { path: "/me", key: "account.link", emphasis: false },
] as const;

/**
 * Prices, refunds and contact after the terms (plan 2026-12-07 task 1.6, design 8): in the English scope only in a build
 * with NEXT_PUBLIC_EN_COMMERCE_PAGES on (lib/i18n/scope.ts EN_COMMERCE_PATHS), so a default build's footer is unchanged.
 * Labels from the English-only messages/en/pricing.json: no Korean namespace for them.
 */
const COMMERCE_LINKS = [
  { path: "/pricing", label: commerce.footer.pricing },
  { path: "/refund", label: commerce.footer.refund },
  { path: "/contact", label: commerce.footer.contact },
] as const;

/** The Korean footer's business fields in its order (lib/config.ts FOOTER_FIELDS; Footer.en.test.tsx holds the two equal). */
const BUSINESS = ["name", "ceo", "regNo", "mailOrderNo", "address", "email", "phone", "hosting"] as const satisfies ReadonlyArray<keyof (typeof SITE)["business"]>;

/** Hangul syllables and jamo: a value holding any is marked lang="ko" (a number, an email or "Cloudflare, Inc." is not). */
const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

/**
 * The English pages' footer (plan 2026-12-02 Stage 1.3): the wordmark and the English tagline, the policies in the English
 * scope, the contact email, and the business block with its Korean values (the registration's own words, marked
 * data-i18n-allow="ko", and lang="ko" where a value holds Hangul) under English labels. The Korean Footer's markup and styles; a server component of
 * its own rather than a `locale` prop on Footer: Footer.tsx imports lib/guideMeta and the 프리미엄 풀이 island
 * (lib/premium), which no English page may reach (lib/i18n/enLinks.test.tsx). Under the tagline, a language row with
 * the 한국어 link to the same page in Korean (LangSwitch, plan 1.4). `path`: the page's path without /en (an EN_PATHS entry).
 */
export function EnFooter({ path }: { path: string }) {
  const t = getT("en", "common");
  const shell = getT("en", "shell");
  const links = LINKS.filter((link) => inScope("en", link.path));
  const commerceLinks = COMMERCE_LINKS.filter((link) => inScope("en", link.path));
  const fields = BUSINESS.flatMap((key) => {
    const value = SITE.business[key].trim();
    return value ? [[key, value] as const] : [];
  });
  const email = SITE.business.email.trim();
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <div className={styles.brand}>
          <Wordmark className={styles.logo} />
          <p className={styles.tagline}>{t("site.tagline")}</p>
          <nav className={styles.nav} aria-label={t("language.label")}>
            <ul className={styles.links}>
              <li>
                <LangSwitch barePath={path} className={styles.link} />
              </li>
            </ul>
          </nav>
        </div>
        <nav className={styles.nav} aria-label={t("footer.siteInfo")}>
          <ul className={styles.links}>
            {links.map((link) => (
              <Fragment key={link.path}>
                <li>
                  <Link href={hrefIn("en", link.path)} className={styles.link}>
                    {link.emphasis ? <strong className={styles.strong}>{shell(link.key)}</strong> : shell(link.key)}
                  </Link>
                </li>
                {link.path === "/terms"
                  ? commerceLinks.map((page) => (
                      <li key={page.path}>
                        <Link href={hrefIn("en", page.path)} className={styles.link}>
                          {page.label}
                        </Link>
                      </li>
                    ))
                  : null}
              </Fragment>
            ))}
            {email ? (
              <li>
                <a href={`mailto:${email}`} className={styles.link}>
                  {shell("footer.contact")}
                </a>
              </li>
            ) : null}
          </ul>
        </nav>
        {fields.length > 0 ? (
          <ul className={styles.business} aria-label={t("footer.business")}>
            {fields.map(([key, value]) => (
              <li key={key} className={styles.field}>
                <span className={styles.fieldLabel}>{shell(`business.${key}`)}</span>{" "}
                <span lang={HANGUL.test(value) ? "ko" : undefined} data-i18n-allow="ko">
                  {value}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </footer>
  );
}
