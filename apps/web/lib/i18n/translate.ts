import type { MessageValues } from "./format";
import type { Locale } from "./locales";
import { MESSAGES, NAMESPACE_LOCALES, type KoCatalog, type Namespace } from "./messages";
import type { Leaves } from "./shape";

export type MessageKey<N extends Namespace> = Leaves<KoCatalog[N]>;
export type Translate<N extends Namespace> = (key: MessageKey<N>, values?: MessageValues) => string;
export type PickedMessages = Partial<Record<Namespace, unknown>>;

/**
 * The namespaces a client subtree needs, for one locale only (what a page hands to LocaleProvider). Throws
 * for a namespace NAMESPACE_LOCALES does not give the locale.
 */
export function pickMessages(locale: Locale, namespaces: readonly Namespace[]): PickedMessages {
  return Object.fromEntries(
    namespaces.map((ns) => {
      const locales: readonly Locale[] | undefined = NAMESPACE_LOCALES[ns];
      if (!locales?.includes(locale)) throw new Error(`No "${ns}" messages in ${locale}: NAMESPACE_LOCALES does not declare the pair`);
      return [ns, (MESSAGES[locale] as PickedMessages)[ns]];
    }),
  );
}
