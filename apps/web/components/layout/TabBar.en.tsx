import Link from "next/link";
import type { ReactNode } from "react";
import { Wordmark } from "@/components/brand/Wordmark";
import { AccountLink } from "@/components/i18n/AccountLink";
import { LangSwitch } from "@/components/i18n/LangSwitch";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import styles from "./TabBar.module.css";

/** The English pages' tabs. */
export type EnTabId = "home" | "now" | "birth-card" | "saju";

/** The Korean tab bar's icon frame (TabBar.tsx), copied: importing that module would bring the guide's paths here. */
const svgProps = {
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
  focusable: false,
} as const;

type EnTab = { id: EnTabId; path: string; icon: ReactNode };

/** Home, then the three free things an English visitor can do, each shown only once its page is in the English scope. */
const TABS: readonly EnTab[] = [
  {
    id: "home",
    path: "/",
    icon: (
      <svg {...svgProps}>
        <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z" />
      </svg>
    ),
  },
  {
    id: "now",
    path: "/now",
    icon: (
      <svg {...svgProps}>
        <rect x="6.5" y="3.5" width="11" height="17" rx="1.8" />
        <path d="M12 8.5v7M8.5 12h7" />
      </svg>
    ),
  },
  {
    id: "birth-card",
    path: "/birth-card",
    icon: (
      <svg {...svgProps}>
        <rect x="6.5" y="3.5" width="11" height="17" rx="1.8" />
        <path d="m12 8.2 1.2 2.5 2.7.3-2 1.9.5 2.7-2.4-1.3-2.4 1.3.5-2.7-2-1.9 2.7-.3z" />
      </svg>
    ),
  },
  {
    id: "saju",
    path: "/saju/new",
    icon: (
      <svg {...svgProps}>
        <rect x="4" y="5.5" width="16" height="14" rx="2.2" />
        <path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" />
      </svg>
    ),
  },
];

/** Whether EnTabBar draws the phone bottom bar: two tabs or more in the English scope. A page's shell adds `with-tabbar` then. */
export const enPhoneBar = (): boolean => TABS.filter((tab) => inScope("en", tab.path)).length >= 2;

type EnTabBarProps = {
  /** The page's path without /en (an EN_PATHS entry): the desktop header's 한국어 link goes to it in Korean. */
  path: string;
  /** The page's tab. */
  active?: EnTabId;
  /** "desktop": only the header (a page that keeps a back bar on phones). */
  only?: "desktop";
};

/**
 * The English pages' main navigation (plan 2026-12-02 Stage 1.3): the Korean TabBar's markup and styles (a bottom bar
 * below 1024px, the wordmark and pill tabs above), English labels from messages/en, every link through the English scope
 * (lib/i18n/scope.ts), so a tab appears only once its page exists. A server component of its own rather than a `locale`
 * prop on TabBar: TabBar.tsx imports lib/guideMeta, which no English page may reach (lib/i18n/enLinks.test.tsx).
 * The desktop header ends with the account island (AccountLink, plan 1.6) and the 한국어 link (LangSwitch, plan 1.4);
 * phones find the 한국어 link in the footer. No phone bottom bar
 * while fewer than two tabs are in the scope: a bar of Home alone leads nowhere.
 */
export function EnTabBar({ path, active, only }: EnTabBarProps) {
  const t = getT("en", "common");
  const shell = getT("en", "shell");
  const label: Record<EnTabId, string> = { home: t("nav.home"), now: shell("tabs.now"), "birth-card": shell("tabs.birthCard"), saju: shell("tabs.saju") };
  const tabs = TABS.filter((tab) => inScope("en", tab.path)).map((tab) => ({ ...tab, href: hrefIn("en", tab.path), label: label[tab.id] }));
  const menu = t("nav.mainMenu");
  return (
    <header className={styles.header}>
      <div className={styles.top}>
        <Link href={hrefIn("en", "/")} className={styles.brand} aria-label={t("site.homeLabel", { site: t("site.name") })}>
          <Wordmark />
        </Link>
        <nav className={styles.pills} aria-label={menu}>
          <ul className={styles.pillList}>
            {tabs.map((tab) => {
              const isActive = tab.id === active;
              return (
                <li key={tab.id}>
                  <Link href={tab.href} className={isActive ? `${styles.pill} ${styles.pillActive}` : styles.pill} aria-current={isActive ? "page" : undefined}>
                    {tab.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <AccountLink path={path} labels={{ signIn: shell("account.signIn"), account: shell("account.link") }} className={styles.pill} />
        <LangSwitch barePath={path} className={styles.pill} />
      </div>

      {only === "desktop" || !enPhoneBar() ? null : (
        <nav className={styles.bar} aria-label={menu}>
          <ul className={styles.inner}>
            {tabs.map((tab) => {
              const isActive = tab.id === active;
              return (
                <li key={tab.id} className={styles.cell}>
                  <Link href={tab.href} className={isActive ? `${styles.tab} ${styles.active}` : styles.tab} aria-current={isActive ? "page" : undefined}>
                    {tab.icon}
                    <span className={styles.label}>{tab.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      )}
    </header>
  );
}
