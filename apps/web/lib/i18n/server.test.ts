import { describe, expect, it } from "vitest";
import type { Namespace } from "./messages";
import { getT } from "./server";
import { pickMessages } from "./translate";

describe("getT (server components, every locale)", () => {
  it("formats the locale's own message", () => {
    expect(getT("ko", "common")("site.homeLabel", { site: "스타로그" })).toBe("스타로그 홈");
    expect(getT("en", "common")("site.homeLabel", { site: "Starlog" })).toBe("Starlog home");
    expect(getT("ja", "common")("nav.home")).toBe("ホーム");
  });

  it("throws on a key the catalog lacks, in tests", () => {
    expect(() => getT("en", "common")("nav.nowhere" as never)).toThrow(/en common\.nav\.nowhere/);
  });

  it("throws, as pickMessages does, for a namespace NAMESPACE_LOCALES does not give the locale", () => {
    // A fixture namespace: Stage 0 declares only `common`, which every locale has.
    const undeclared = "home" as Namespace;
    expect(() => getT("ja", undeclared)).toThrow(/NAMESPACE_LOCALES/);
    expect(() => pickMessages("ja", ["common", undeclared])).toThrow(/NAMESPACE_LOCALES/);
    expect(Object.keys(pickMessages("ja", ["common"]))).toEqual(["common"]);
  });
});
