/**
 * Build flags of the English launch (design 10), all off unless "1". scripts/ops/deploy.sh sets them from its EN_COMMERCE_PAGES,
 * EN_NOTIFY and EN_SALES arguments, never from a shell export. Outside lib/pay and free of imports, like lib/paymentsMode.ts,
 * because English pages may not reach lib/pay (lib/i18n/enLinks.test.tsx); and not server-only, because client islands read
 * them too. Each name is written out in full so the build inlines its value. Who may buy is the server's switch
 * (STARLOG_INTL_PAY, lib/pay/mode.ts), not these.
 */

/** /en/pricing, /en/refund, /en/contact and their footer links. */
export const enCommercePages = (): boolean => process.env.NEXT_PUBLIC_EN_COMMERCE_PAGES === "1";

/** The launch-notify form. */
export const enNotify = (): boolean => process.env.NEXT_PUBLIC_EN_NOTIFY === "1";

/** Buy buttons at the lock spots (the notify form while off). */
export const enSales = (): boolean => process.env.NEXT_PUBLIC_EN_SALES === "1";

/** The AdSense unit and script on the English guide articles (default off; the owner turns it on once English ads are approved). */
export const enAds = (): boolean => process.env.NEXT_PUBLIC_EN_ADS === "1";
