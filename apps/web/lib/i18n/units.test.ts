import { describe, expect, it } from "vitest";
import { allUnits, gateLocale, presentIn } from "../../../../scripts/i18n/units";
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
  // allUnits renders the Korean policy pages for the legal units: several seconds on this disk beside other test files.
  }, 30_000);

  it("gate a translated locale only: I18N_GATE unset is no gate, en, ja and zh-hant are taken, anything else is a clear error", () => {
    for (const unset of [undefined, "", "  "]) expect(gateLocale(unset), String(unset)).toBeNull();
    for (const locale of ["en", " ja ", "zh-hant"]) expect(gateLocale(locale)).toBe(locale.trim());
    // an unknown locale used to gate no message at all (messageUnits declares none for it) and fail, if at all, on "not reviewed"
    for (const bad of ["fr", "EN", "ko", "zh"]) expect(() => gateLocale(bad), bad).toThrow(`I18N_GATE="${bad}" is not a translated locale: set en, ja or zh-hant, or leave it unset`);
  });

  it("so no locale misses a message of a namespace it does not have", () => {
    for (const locale of LOCALES.filter((l) => l !== "ko")) {
      const missing = allUnits(locale).filter((unit) => unit.kind === "messages" && !presentIn(locale, unit));
      expect(missing.map((unit) => unit.id), locale).toEqual([]);
    }
  });
});
