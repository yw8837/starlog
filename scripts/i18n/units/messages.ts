import { LOCALES, type Locale } from "@/lib/i18n/locales";
import { MESSAGES, NAMESPACE_LOCALES, NAMESPACES } from "@/lib/i18n/messages";
import { lookup } from "@/lib/i18n/shape";
import type { Unit } from "./index";

function leaves(node: unknown, prefix = ""): Array<[string, string]> {
  if (typeof node === "string") return [[prefix, node]];
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) => leaves(value, prefix ? `${prefix}.${key}` : key));
}

/** The message units of `locale`: only the namespaces NAMESPACE_LOCALES declares for it (`error` is ko and en, not ja). */
export const messageUnits = (locale: Locale): Unit[] =>
  NAMESPACES.filter((ns) => (NAMESPACE_LOCALES[ns] as readonly Locale[]).includes(locale)).flatMap((ns) =>
    leaves(MESSAGES.ko[ns]).map(([key, ko]): Unit => ({ id: `messages:${ns}:${key}`, kind: "messages", ko, phase: "A" })),
  );

export function messagePresent(locale: Locale, unit: Unit): boolean {
  const [, ns, key] = unit.id.split(":") as [string, (typeof NAMESPACES)[number], string];
  // a locale's catalog has only its declared namespaces (MESSAGES is typed so), hence the loose index
  return LOCALES.includes(locale) && lookup((MESSAGES[locale] as Partial<Record<string, unknown>>)[ns], key) !== undefined;
}
