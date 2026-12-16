import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { NOT_FOUND_METADATA } from "../seo";
import { assertEnglishRouted, unroutedEnglishMetadata } from "./enRouted";

afterEach(() => vi.unstubAllEnvs());

/** The two build flags (lib/i18n/locales.ts), as a build would have them. */
function build(publicFlag: string | undefined, previewFlag: string | undefined) {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", publicFlag);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", previewFlag);
}

/** What notFound() throws (next/navigation): Next answers it with a 404. */
function thrownBy(run: () => unknown): unknown {
  try {
    run();
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("the English pages' own guard (the second one: next.config.ts rewrites /en to the Korean 404 first)", () => {
  it("is a 404 with the not-found title and noindex in a build that does not route English", () => {
    build(undefined, undefined);
    expect(thrownBy(assertEnglishRouted)).toHaveProperty("digest", "NEXT_HTTP_ERROR_FALLBACK;404");
    expect(unroutedEnglishMetadata()).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });

  it("lets the page and its own metadata through in a build that previews English or makes it public", () => {
    for (const [publicFlag, previewFlag] of [
      [undefined, "en"],
      ["en", undefined],
    ] as const) {
      build(publicFlag, previewFlag);
      expect(thrownBy(assertEnglishRouted), `${publicFlag} ${previewFlag}`).toBeUndefined();
      expect(unroutedEnglishMetadata(), `${publicFlag} ${previewFlag}`).toBeUndefined();
    }
  });
});

/** Every file under app/(intl)/en, as a path relative to it with "/" separators. */
const EN_DIR = new URL("../../app/(intl)/en/", import.meta.url);
const files = readdirSync(EN_DIR, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => relative(fileURLToPath(EN_DIR), join(entry.parentPath, entry.name)).replaceAll("\\", "/"));
const pages = files.filter((path) => /(?:^|\/)page\.(?:tsx|ts|jsx|js)$/.test(path));

/** A page module as Next uses it. */
interface PageModule {
  default: (props: object) => unknown;
  generateMetadata?: (props: object, parent: Promise<object>) => unknown;
}
/** What Next hands a page and its generateMetadata. */
const PROPS = { params: Promise.resolve({}), searchParams: Promise.resolve({}) };
const load = async (page: string) => (await import(/* @vite-ignore */ new URL(page, EN_DIR).href)) as PageModule;

describe("every page under app/(intl)/en, in a build that does not route English", () => {
  it("is found on disk (the English home at least)", () => {
    expect(pages).toContain("page.tsx");
  });

  it("is a 404 when Next renders it, so a page added later cannot render English there", async () => {
    build(undefined, undefined);
    for (const page of pages) {
      const { default: Page } = await load(page);
      // async, so a throw and a rejection both give the error's digest (what notFound() throws carries it)
      const outcome = await (async () => Page(PROPS))().then(() => "rendered", (error: unknown) => (error as { digest?: unknown } | null)?.digest);
      expect(outcome, page).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
    }
    // The first import of every page module: several seconds on this disk when other test files read it too.
  }, 60_000);

  it("has no static metadata, and its generateMetadata, if it has one, gives the 404's title and noindex", async () => {
    build(undefined, undefined);
    for (const page of pages) {
      const mod = await load(page);
      expect(Object.keys(mod), page).not.toContain("metadata");
      if (mod.generateMetadata) expect(await mod.generateMetadata(PROPS, Promise.resolve({})), page).toEqual(NOT_FOUND_METADATA);
    }
  }, 60_000);
});

/** What the swapped guard throws and gives: a page's own notFound() or NOT_FOUND_METADATA (a missing slug, say) is neither. */
const GUARD_THREW = new Error("assertEnglishRouted ran");
const GUARD_METADATA = { title: "unroutedEnglishMetadata ran" };

describe("every page under app/(intl)/en, with lib/i18n/enRouted.ts swapped for sentinels", () => {
  // The pages import it as "@/lib/i18n/enRouted"; the pages loaded above are dropped so they load again with the swap.
  beforeAll(() => {
    vi.resetModules();
    vi.doMock("@/lib/i18n/enRouted", () => ({
      assertEnglishRouted: () => {
        throw GUARD_THREW;
      },
      unroutedEnglishMetadata: () => GUARD_METADATA,
    }));
  });
  afterAll(() => {
    vi.doUnmock("@/lib/i18n/enRouted");
    vi.resetModules();
  });

  it("ends in the guard's throw: the guard runs before anything of the page's own can end it", async () => {
    for (const page of pages) {
      const { default: Page } = await load(page);
      const outcome = await (async () => Page(PROPS))().then(() => "rendered", (error: unknown) => error);
      expect(outcome, page).toBe(GUARD_THREW);
    }
    // Every page module again after vi.resetModules(): several seconds on this disk when other test files read it too.
  }, 60_000);

  it("gives the guard's metadata from its generateMetadata, if it has one", async () => {
    for (const page of pages) {
      const mod = await load(page);
      if (mod.generateMetadata) expect(await mod.generateMetadata(PROPS, Promise.resolve({})), page).toBe(GUARD_METADATA);
    }
  });
});

/** Next's special files by name (lib/i18n/enRouted.ts guards pages only): routing files, and metadata files, numbered icons and images too. */
const SPECIAL = /^(?:page|layout|loading|not-found|error|global-error|route|template|default|forbidden|unauthorized|favicon|manifest|sitemap|robots|(?:apple-)?icon\d*|(?:opengraph|twitter)-image\d*)\./;

/**
 * Special files under app/(intl)/en (at its root or deeper) with their own closed-build guard, each allowed only beside the named test
 * that renders it in a build without the locale flags (nothing English) and with them: not-found.tsx is the Korean 404 there,
 * error.tsx (a client component, which reads no flag) the Korean error screen, as the layout hands it no English messages.
 */
const GUARDED: Readonly<Record<string, string>> = {
  "not-found.tsx": "not-found.test.tsx",
  "error.tsx": "error.test.tsx",
  // Nested ones too, each with its test beside it: the guide's layout adds nothing of its own there (only its children, the
  // pages' Korean 404), and /llms.txt is a plain 404 without the English host, which a build that does not route English never has.
  "guide/layout.tsx": "guide/layout.test.tsx",
  "llms.txt/route.ts": "llms.txt/route.test.ts",
};

const CLOSED_CASE_RULE = 'imports the guarded file and has an it(…) or test(…) titled "… in a build that does not route English …" whose body unsets both locale flags (undefined, undefined)';

/**
 * Whether a guarded file's test (its source) holds its closed-build case, by the rule above: the test's own words, read
 * as text. A case runs from its `it(`/`test(` to the next one, so a flag set in a neighbour does not count.
 */
function closedBuildCase(source: string, file: string): boolean {
  // The test sits beside the file, so it imports it by its own name: ./layout for guide/layout.tsx.
  const module = (file.split("/").at(-1) ?? file).replace(/\.[jt]sx?$/, "");
  if (!new RegExp(`\\bfrom\\s*["']\\./${module.replace(/[.*+?^${}()|[\]\\-]/g, "\\$&")}["']`).test(source)) return false;
  const cases = [...source.matchAll(/\b(?:it|test)\(\s*(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)];
  return cases.some((match, i) => {
    const body = source.slice(match.index, cases[i + 1]?.index ?? source.length);
    return (match[2] ?? "").includes("in a build that does not route English") && /\bundefined,\s*undefined\b/.test(body);
  });
}

describe("the files under app/(intl)/en", () => {
  it("are no special file but page.*, the root layout.tsx and tests", () => {
    const unguarded = files.filter((path) => {
      const name = path.split("/").at(-1) ?? "";
      return SPECIAL.test(name) && !/\.test\.[jt]sx?$/.test(name) && !/^page\.(?:tsx|ts|jsx|js)$/.test(name) && path !== "layout.tsx" && !Object.hasOwn(GUARDED, path);
    });
    expect(unguarded, "such a file (a nested layout.tsx too) needs its own closed-build check and a test first, before it is allowed here").toEqual([]);
  });

  it("have each guarded root file only beside the test of its closed-build guard", () => {
    for (const [file, test] of Object.entries(GUARDED)) if (files.includes(file)) expect(files, `${file} needs ${test}`).toContain(test);
  });

  it("have that test import the file and hold a case that renders it in a build that does not route English", () => {
    for (const [file, test] of Object.entries(GUARDED)) {
      if (!files.includes(file) || !files.includes(test)) continue;
      expect(closedBuildCase(readFileSync(new URL(test, EN_DIR), "utf8"), file), `${test}: ${CLOSED_CASE_RULE}`).toBe(true);
    }
  });

  it("tell such a case from a look-alike (fixtures)", () => {
    const korean404 = 'it("is the Korean 404 in a build that does not route English", () => {\n  build(undefined, undefined);\n});\n';
    const inLoop = 'it("is Korean in a build that does not route English", () => {\n  for (const [a, b] of [[undefined, undefined], [undefined, "ja"]] as const) build(a, b);\n});\n';
    expect(closedBuildCase(`import EnNotFound from "./not-found";\n${korean404}`, "not-found.tsx")).toBe(true);
    expect(closedBuildCase(`import EnPageError from "./error";\n${inLoop}`, "error.tsx")).toBe(true);
    // no import of the guarded file, the import of another one, no such title, or a title whose body sets a flag
    expect(closedBuildCase(korean404, "not-found.tsx")).toBe(false);
    // a nested file is imported by its own name from the test beside it, not by its path from the root
    expect(closedBuildCase(`import EnGuideLayout from "./layout";\n${korean404}`, "guide/layout.tsx")).toBe(true);
    expect(closedBuildCase(`import EnGuideLayout from "./guide/layout";\n${korean404}`, "guide/layout.tsx")).toBe(false);
    expect(closedBuildCase(`import EnPageError from "./error";\n${korean404}`, "not-found.tsx")).toBe(false);
    expect(closedBuildCase('import EnNotFound from "./not-found";\nit("is English", () => {\n  build(undefined, undefined);\n});\n', "not-found.tsx")).toBe(false);
    const routed = 'it("is English, not Korean in a build that does not route English", () => {\n  build(undefined, "en");\n});\n';
    expect(closedBuildCase(`import EnNotFound from "./not-found";\n${routed}${korean404.replace("build(undefined, undefined);", "")}`, "not-found.tsx")).toBe(false);
  });
});
