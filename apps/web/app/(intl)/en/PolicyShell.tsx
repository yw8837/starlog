import { EnFooter } from "@/components/layout/Footer.en";
import { EnTabBar, enPhoneBar } from "@/components/layout/TabBar.en";
import { NightSky } from "@/components/sky/NightSky";
import { formatIsoDate } from "@/lib/i18n/isoDate";
import { switchPath } from "@/lib/i18n/paths";
import { getT } from "@/lib/i18n/server";
import s from "./policy.module.css";

/**
 * An English policy page (plan 2026-12-02 Stage 1.7), on its Korean policy's path: the heading, the Korean page's 시행일 in
 * English, and the notice that the Korean original governs with the link to it, a plain <a> (a full page load into the
 * Korean root layout) marked hrefLang="ko" and data-locale-exit (lib/i18n/enLinkRule.ts). No body: a policy body renders
 * only from legal units marked reviewed in the i18n ledger (T1, phase B), from content/i18n/en/legal/<policy>.json once
 * Stage T fills it; none is reviewed yet, so the notice stands alone. The tab bar and footer are mounted here, after the
 * page's guard, as on the other English pages. /refund and /contact (plan 2026-12-07 task 1.6) too; no `effective` line
 * where the Korean page has no 시행일 (문의), and no notice on /contact, which is no policy for an original to govern.
 */
export function PolicyShell({ path, title, effective }: { path: "/privacy" | "/terms" | "/refund" | "/contact"; title: string; effective?: string }) {
  const t = getT("en", "policy");
  return (
    <div className={enPhoneBar() ? "page-shell with-tabbar" : "page-shell"}>
      <NightSky fixed moon={false} seed={23} />
      <EnTabBar path={path} />
      <main className="page-col">
        <article className={s.doc} aria-labelledby="doc-title">
          <h1 id="doc-title" className={s.title}>
            {title}
          </h1>
          {effective ? (
            <p className={s.meta}>
              {t("effective")} <time dateTime={effective}>{formatIsoDate("en", effective)}</time>
            </p>
          ) : null}
          {path === "/contact" ? null : (
            <p className={s.notice}>
              {t("notice")}{" "}
              <a href={switchPath(path, "ko")} hrefLang="ko" data-locale-exit="">
                {t("original")}
              </a>
            </p>
          )}
        </article>
      </main>
      <EnFooter path={path} />
    </div>
  );
}
