import { describe, expect, it } from "vitest";
import { argumentNames, hasJosa, parseMessage } from "./format";
import { LOCALES, type Locale } from "./locales";
import { MESSAGES, NAMESPACE_LOCALES, NAMESPACES } from "./messages";
import { pickMessages } from "./translate";

function leaves(node: unknown, prefix = ""): Array<[string, string]> {
  if (typeof node === "string") return [[prefix, node]];
  return Object.entries(node as Record<string, unknown>).flatMap(([key, value]) => leaves(value, prefix ? `${prefix}.${key}` : key));
}
const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const declared = (ns: (typeof NAMESPACES)[number]): readonly Locale[] => NAMESPACE_LOCALES[ns];

it("gives Korean every namespace, and each locale exactly the namespaces declared for it", () => {
  for (const ns of NAMESPACES) expect(declared(ns), ns).toContain("ko");
  for (const locale of LOCALES) {
    expect(Object.keys(MESSAGES[locale]).sort(), locale).toEqual(NAMESPACES.filter((ns) => declared(ns).includes(locale)).sort());
  }
});

describe.each(NAMESPACES)("messages: %s", (ns) => {
  const ko = new Map(leaves(MESSAGES.ko[ns]));
  const catalog = (locale: Locale) => pickMessages(locale, [ns])[ns];

  it.each(declared(ns).filter((l) => l !== "ko"))("%s has exactly the Korean keys", (locale) => {
    expect([...new Map(leaves(catalog(locale))).keys()].sort()).toEqual([...ko.keys()].sort());
  });

  it.each(declared(ns))("%s parses, keeps the Korean argument names, has no empty values", (locale) => {
    for (const [key, value] of leaves(catalog(locale))) {
      const where = `${locale} ${ns}.${key}`;
      expect(value.trim(), where).not.toBe("");
      const nodes = parseMessage(value);
      expect(argumentNames(nodes), where).toEqual(argumentNames(parseMessage(ko.get(key) ?? "")));
      if (locale !== "ko") {
        expect(hasJosa(nodes), `${where} uses josa`).toBe(false);
        expect(HANGUL.test(value), `${where} contains Hangul`).toBe(false);
      }
    }
  });
});
