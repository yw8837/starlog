import { describe, expect, it } from "vitest";
import { allUnits, presentIn } from "../../../../scripts/i18n/units";
import { LOCALES } from "./locales";
import { NAMESPACE_LOCALES, NAMESPACES } from "./messages";

/** The namespaces of a locale's message units (`messages:<ns>:<key>`). */
const namespacesOf = (locale: (typeof LOCALES)[number]) =>
  [...new Set(allUnits(locale).filter((unit) => unit.kind === "messages").map((unit) => unit.id.split(":")[1]))].sort();

describe("a locale's translation units (pnpm i18n:status, the I18N_GATE, the ledger and review)", () => {
  it("hold a namespace's messages only for the locales it declares (messages/index.ts NAMESPACE_LOCALES)", () => {
    for (const locale of LOCALES) {
      expect(namespacesOf(locale), locale).toEqual(NAMESPACES.filter((ns) => (NAMESPACE_LOCALES[ns] as readonly string[]).includes(locale)).sort());
    }
    // the regression: ja and zh-hant were counted 6 error messages short, forever
    for (const locale of ["ja", "zh-hant"] as const) expect(allUnits(locale).some((unit) => unit.id.startsWith("messages:error:")), locale).toBe(false);
    expect(allUnits("en").some((unit) => unit.id.startsWith("messages:error:"))).toBe(true);
  });

  it("so no locale misses a message of a namespace it does not have", () => {
    for (const locale of LOCALES.filter((l) => l !== "ko")) {
      const missing = allUnits(locale).filter((unit) => unit.kind === "messages" && !presentIn(locale, unit));
      expect(missing.map((unit) => unit.id), locale).toEqual([]);
    }
  });
});
