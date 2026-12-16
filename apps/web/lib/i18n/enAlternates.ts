import { SITE } from "../config";
import { enOrigin } from "./enHost";
import { hasKoreanTwin, hrefIn } from "./scope";

/**
 * An English page's `alternates` (owner decision 2026-12-15, lib/i18n/enHost.ts): its canonical as before, and, in a build
 * with the English host, the hreflang pair to the Korean page on the same path (ko and x-default on starlog, en on the
 * English host). English pages only: the Korean pages carry no hreflang in this change (the matching Korean hreflang is a
 * launch item: until then Google may ignore the pair). Only for a page with a confirmed Korean twin (scope.ts hasKoreanTwin):
 * an English-only page (/notify/unsubscribe, /saju/reading), a share page or a guide page gets the canonical alone. Without
 * the English host, the canonical alone, as before. `path` is the bare page path ("/now"), never the /en form.
 */
export function enAlternates(path: string): { canonical: string; languages?: Record<string, string> } {
  const canonical = hrefIn("en", path);
  const origin = enOrigin();
  if (!origin || !hasKoreanTwin(path)) return { canonical };
  const ko = new URL(path, SITE.url).toString();
  return { canonical, languages: { ko, en: new URL(canonical, origin).toString(), "x-default": ko } };
}
