import { LOCALES, type Locale } from "../locales";
import type { Shape } from "../shape";
import enAccount from "./en/account.json";
import enBirthCard from "./en/birthCard.json";
import enCommon from "./en/common.json";
import enError from "./en/error.json";
import enGuide from "./en/guide.json";
import enHome from "./en/home.json";
import enLogin from "./en/login.json";
import enNow from "./en/now.json";
import enPolicy from "./en/policy.json";
import enShell from "./en/shell.json";
import jaCommon from "./ja/common.json";
import koAccount from "./ko/account.json";
import koBirthCard from "./ko/birthCard.json";
import koCommon from "./ko/common.json";
import koError from "./ko/error.json";
import koGuide from "./ko/guide.json";
import koHome from "./ko/home.json";
import koLogin from "./ko/login.json";
import koNow from "./ko/now.json";
import koPolicy from "./ko/policy.json";
import koShell from "./ko/shell.json";
import zhHantCommon from "./zh-hant/common.json";

/**
 * Every catalog, every locale (server side and tests only: a client file that imports this ships all
 * four languages; clientImports.test.ts forbids it). Korean defines the keys; `satisfies` fails the
 * typecheck when a locale misses one, and parity.test.ts catches extra keys and broken placeholders.
 */
const ko = { common: koCommon, error: koError, shell: koShell, home: koHome, login: koLogin, account: koAccount, policy: koPolicy, now: koNow, birthCard: koBirthCard, guide: koGuide };
export type KoCatalog = typeof ko;
export type Namespace = keyof KoCatalog;
export const NAMESPACES = Object.keys(ko) as Namespace[];

/**
 * The locales each namespace has, one new locale at a time (plan 2026-12-02 Stage 0.4): `common` all four;
 * a namespace added for the English screens is ["ko", "en"]. parity.test.ts checks only these pairs, and
 * pickMessages throws for any other.
 */
export const NAMESPACE_LOCALES = { common: LOCALES, error: ["ko", "en"], shell: ["ko", "en"], home: ["ko", "en"], login: ["ko", "en"], account: ["ko", "en"], policy: ["ko", "en"], now: ["ko", "en"], birthCard: ["ko", "en"], guide: ["ko", "en"] } as const satisfies Readonly<
  Record<Namespace, readonly Locale[]>
>;

/** The namespaces NAMESPACE_LOCALES gives a locale. */
type NamespaceOf<L extends Locale> = { [N in Namespace]: L extends (typeof NAMESPACE_LOCALES)[N][number] ? N : never }[Namespace];
type Catalog<L extends Locale> = { readonly [N in NamespaceOf<L>]: Shape<KoCatalog[N]> };

export const MESSAGES: { readonly [L in Locale]: Catalog<L> } = {
  ko,
  en: {
    common: enCommon satisfies Shape<typeof koCommon>,
    error: enError satisfies Shape<typeof koError>,
    shell: enShell satisfies Shape<typeof koShell>,
    home: enHome satisfies Shape<typeof koHome>,
    login: enLogin satisfies Shape<typeof koLogin>,
    account: enAccount satisfies Shape<typeof koAccount>,
    policy: enPolicy satisfies Shape<typeof koPolicy>,
    now: enNow satisfies Shape<typeof koNow>,
    birthCard: enBirthCard satisfies Shape<typeof koBirthCard>,
    guide: enGuide satisfies Shape<typeof koGuide>,
  },
  ja: { common: jaCommon satisfies Shape<typeof koCommon> },
  "zh-hant": { common: zhHantCommon satisfies Shape<typeof koCommon> },
};
