import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import ts from "typescript";

/**
 * The import walk of the import-direction tests (lib/i18n/enLinks.test.tsx: English pages reach no price, payment or
 * premium module; lib/i18n/koImports.test.ts: Korean pages reach no English one). Moved here unchanged from
 * enLinks.test.tsx (plan 2026-12-07 task 0.2); each test passes its own bans.
 */

/** jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web. */
export const WEB = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();

export function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return CODE.test(name) && !/\.test\.[jt]sx?$/.test(name) ? [path] : [];
  });
}

/** Our own code files: the walk reads these and nothing else (CSS, JSON, packages). */
const CODE = /\.(?:tsx?|jsx?|mjs)$/;
const CODE_EXTENSIONS = ["ts", "tsx", "js", "jsx", "mjs"];

/**
 * Our own code file behind a specifier ("@/…" or relative), or null (a package, CSS, JSON): as written, extensionless, a
 * directory's index, or a .js/.jsx/.mjs specifier written for the .ts/.tsx file beside it.
 */
function resolveImport(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(WEB, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  if (!base) return null;
  const stem = base.replace(/\.(?:jsx?|mjs)$/, "");
  const candidates = [
    base,
    ...CODE_EXTENSIONS.map((ext) => `${base}.${ext}`),
    ...(stem === base ? [] : [`${stem}.ts`, `${stem}.tsx`]),
    ...CODE_EXTENSIONS.map((ext) => join(base, `index.${ext}`)),
  ];
  return candidates.find((path) => CODE.test(path) && existsSync(path) && statSync(path).isFile()) ?? null;
}

/**
 * Where (the offset of the specifier's opening quote, as ts.preProcessFile gives it) each import or re-export the build
 * erases names its module: `import type`, `export type`, and `{ … }` lists whose every name is `type`.
 */
function erasedAt(file: string, text: string): Set<number> {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
  const erased = new Set<number>();
  for (const statement of source.statements) {
    if (ts.isImportDeclaration(statement) && statement.importClause) {
      const clause = statement.importClause;
      const named = clause.namedBindings && ts.isNamedImports(clause.namedBindings) ? clause.namedBindings.elements : [];
      if (clause.isTypeOnly || (!clause.name && named.length > 0 && named.every((name) => name.isTypeOnly))) erased.add(statement.moduleSpecifier.getStart(source));
    } else if (ts.isExportDeclaration(statement) && statement.moduleSpecifier) {
      const named = statement.exportClause && ts.isNamedExports(statement.exportClause) ? statement.exportClause.elements : [];
      if (statement.isTypeOnly || (named.length > 0 && named.every((name) => name.isTypeOnly))) erased.add(statement.moduleSpecifier.getStart(source));
    }
  }
  return erased;
}

/**
 * The files `file` loads at run time: every specifier ts.preProcessFile finds (import and export … from, side-effect
 * imports, import() with a string or template literal, require(), anywhere on a line) but the erased ones. Reading a
 * banned name through an index (SITE["price"]) is not caught.
 */
function valueImports(file: string, text: string): string[] {
  const erased = erasedAt(file, text);
  return ts.preProcessFile(text, true, true).importedFiles.flatMap((ref) => {
    if (erased.has(ref.pos)) return [];
    const path = resolveImport(file, ref.fileName);
    return path ? [path] : [];
  });
}

/** A file as "lib/guide.ts", relative to apps/web with "/" separators. */
export const rel = (file: string) => relative(WEB, file).split(sep).join("/");

/**
 * Every file reached from `starts` through value imports that imports a banned module (by the file its import resolves
 * to, so "./guide" inside lib/ counts) or reads a banned name (won(), SITE.price), as "start -> … -> file: what". A banned
 * module is reported at its importer and not walked into. `modules` and `texts` are the caller's two lists.
 */
export function bannedReach(
  starts: readonly string[],
  { modules, texts }: { modules: RegExp; texts: ReadonlyArray<readonly [string, RegExp]> },
): string[] {
  const parent = new Map<string, string | null>(starts.map((file) => [file, null]));
  const queue = [...starts];
  const found: string[] = [];
  while (queue.length > 0) {
    const file = queue.shift() as string;
    const text = readFileSync(file, "utf8");
    const imports = valueImports(file, text);
    const what = [...imports.filter((next) => modules.test(rel(next))).map(rel), ...texts.filter(([, ban]) => ban.test(text)).map(([name]) => name)];
    if (what.length > 0) {
      const chain: string[] = [];
      for (let at: string | null = file; at; at = parent.get(at) ?? null) chain.unshift(rel(at));
      found.push(`${chain.join(" -> ")}: ${[...new Set(what)].join(", ")}`);
    }
    for (const next of imports) {
      if (parent.has(next) || modules.test(rel(next))) continue;
      parent.set(next, file);
      queue.push(next);
    }
  }
  return found;
}
