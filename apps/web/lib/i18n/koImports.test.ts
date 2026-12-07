import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import { bannedReach, rel, sources, WEB } from "@/lib/i18n/testing/importWalk";

/**
 * What no Korean page may load, itself or through its imports (plan 2026-12-07 "Import direction", task 0.2): the English
 * pages (app/(intl)/), the English prompts (lib/ai/prompts/intl/), the English generators (lib/ai/*Intl.ts) and the English
 * request checks (lib/api/*Intl.ts, lib/premium/*Intl.ts). Type-only imports are erased by the build and allowed, as in
 * lib/i18n/enLinks.test.tsx.
 */
const INTL_MODULE = /(?:^|\/)(?:app\/\(intl\)\/|lib\/ai\/prompts\/intl\/|lib\/ai\/[^/]+Intl\.ts$|lib\/(?:api|premium)\/[^/]+Intl\.ts$)/;
const KO_BANS = { modules: INTL_MODULE, texts: [] };

describe("the files under app/(ko)", () => {
  it("reach no English page, prompt or generator, themselves or through their imports", () => {
    const files = sources(join(WEB, "app/(ko)"));
    expect(files.length).toBeGreaterThan(0);
    expect(bannedReach(files, KO_BANS), "each line: the import chain from app/(ko), then the English module it loads").toEqual([]);
    // Walking the source tree on this disk can take several seconds when other test files read it too.
  }, 120_000);
});

describe("the check itself (fixtures)", () => {
  it("names the four kinds of English module, only those, and a type-only import of one not at all", () => {
    for (const path of ["app/(intl)/en/page.tsx", "lib/ai/prompts/intl/core.ts", "lib/ai/tarotIntl.ts", "lib/api/crisisIntl.ts", "lib/premium/inputsIntl.ts"]) expect(INTL_MODULE.test(path), path).toBe(true);
    for (const path of ["app/(ko)/page.tsx", "lib/ai/prompts/tarot.ts", "lib/ai/tarot.ts", "lib/i18n/intl.ts", "lib/birthPlacesIntl.ts", "lib/ai/prompts/intlNotes/x.ts", "lib/api/inputs.ts", "lib/premium/inputs.ts", "lib/api/sub/xIntl.ts"]) expect(INTL_MODULE.test(path), path).toBe(false);
  });

  it("fails a Korean page that loads an English module, directly or through another file", () => {
    const files: Record<string, string> = {
      "app/(ko)/page.tsx": 'import { a } from "../../lib/ai/tarotIntl";\nimport type { T } from "../(intl)/en/types";\nimport { ok } from "../../lib/ai/tarot";\nimport "./parts";\nexport { a, ok };\nexport type { T };\n',
      "app/(ko)/parts.ts": 'import "../../lib/ai/prompts/intl/core";\nexport const p = () => import("../(intl)/en/page");\n',
      "app/(intl)/en/page.tsx": "export default 1;\n",
      "app/(intl)/en/types.ts": "export type T = 1;\n",
      "lib/ai/tarotIntl.ts": "export const a = 1;\n",
      "lib/ai/tarot.ts": "export const ok = 1;\n",
      "lib/ai/prompts/intl/core.ts": "export const c = 1;\n",
    };
    const root = mkdtempSync(join(tmpdir(), "koimports-"));
    try {
      for (const [path, text] of Object.entries(files)) {
        mkdirSync(dirname(join(root, path)), { recursive: true });
        writeFileSync(join(root, path), text);
      }
      const found = bannedReach([join(root, "app/(ko)/page.tsx")], KO_BANS).map((line) => line.replaceAll(`${rel(root)}/`, ""));
      expect(found).toEqual(["app/(ko)/page.tsx: lib/ai/tarotIntl.ts", "app/(ko)/page.tsx -> app/(ko)/parts.ts: lib/ai/prompts/intl/core.ts, app/(intl)/en/page.tsx"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
