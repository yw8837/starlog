import "server-only";
import { formatMessage, type MessageValues } from "./format";
import type { Locale } from "./locales";
import type { Namespace } from "./messages";
import { lookup } from "./shape";
import { pickMessages, type MessageKey, type Translate } from "./translate";

/**
 * t() for server components, any locale (the translator removed in afee95f1, back). A namespace the locale
 * does not have throws (pickMessages). A key the catalog lacks throws in tests and falls back to Korean elsewhere.
 */
export function getT<N extends Namespace>(locale: Locale, ns: N): Translate<N> {
  const catalog = pickMessages(locale, [ns])[ns];
  return (key: MessageKey<N>, values?: MessageValues) => {
    const own = lookup(catalog, key);
    if (own !== undefined) return formatMessage(own, values, locale);
    if (process.env.NODE_ENV === "test") throw new Error(`Missing message: ${locale} ${ns}.${key}`);
    return formatMessage(lookup(pickMessages("ko", [ns])[ns], key) ?? key, values, "ko");
  };
}
