import { formatMessage, type MessageValues } from "@/lib/i18n/format";
import type koSajuForm from "@/lib/i18n/messages/ko/sajuForm.json";
import { lookup, type Leaves, type Shape } from "@/lib/i18n/shape";

/** The sajuForm namespace's shape and keys: the Korean file's (Korean defines the keys), string leaves. */
export type SajuFormCopy = Shape<typeof koSajuForm>;
export type SajuFormKey = Leaves<typeof koSajuForm>;

/**
 * t() over the English sajuForm copy (plan 2026-12-02 5.1), for the page and the form alike. The namespace is not yet in
 * lib/i18n/messages, so the page imports messages/en/sajuForm.json itself and hands it to the form as a prop (a client
 * file may not import an English catalog, clientImports.test.ts); once registered, getT("en", "sajuForm") and
 * useT("sajuForm") take over.
 */
export const copyT =
  (copy: SajuFormCopy) =>
  (key: SajuFormKey, values?: MessageValues): string =>
    formatMessage(lookup(copy, key) ?? key, values, "en");
