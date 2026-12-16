// next.config.ts loads this file through lib/hostRoutes.ts and its own loader, which has no "@/" alias: relative imports
// only, and no message catalog (scripts/check-client-bundle.mjs: client components import it too).
import { SITE } from "../config";
import { routedLocales, type Locale } from "./locales";

/**
 * The English host (owner decision 2026-12-15): the English edition moves from starlog.yeolmaeapps.kr/en to its own host,
 * starlog.studioyeolmae.com (NEXT_PUBLIC_EN_HOST, inlined at build time). The pages stay in app/(intl)/en; on that host
 * lib/hostRoutes.ts rewrites "/" to "/en" and "/<path>" to "/en/<path>", sends the host's own /en/… to the bare path, and
 * sends starlog's /en/… there. Korean stays on starlog unchanged.
 *
 * On only in the deploy build (NEXT_PUBLIC_SPLIT_HOSTS=1, read as lib/hosts.ts splitHosts reads it; not imported, so that
 * hosts.ts may import this file) and only while English is routed: with the flag unset every function here answers as the
 * /en prefix did before the switch existed.
 */

/** A plain subdomain: three labels or more, so never an apex (studioyeolmae.com is the owner's studio portfolio). */
const SUBDOMAIN = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?){2,}$/;

const KOREAN_HOSTS = [new URL(SITE.url).hostname, new URL(SITE.guideUrl).hostname];

/** The English host's name, or null when this build has none (the flag unset, no split hosts, English not routed). */
export function enHost(
  raw: string | undefined = process.env.NEXT_PUBLIC_EN_HOST,
  split: boolean = process.env.NEXT_PUBLIC_SPLIT_HOSTS === "1",
  routed: boolean = routedLocales().includes("en"),
): string | null {
  if (!split || !routed) return null;
  const host = (raw ?? "").trim().toLowerCase();
  if (!SUBDOMAIN.test(host) || /^\d+(?:\.\d+)+$/.test(host) || KOREAN_HOSTS.includes(host)) return null;
  return host;
}

/** https://<the English host>, or null without one. */
export function enOrigin(): string | null {
  const host = enHost();
  return host ? `https://${host}` : null;
}

/** Whether a Host header (or hostname) is the English host, port and letter case aside. False without one. */
export function onEnHost(host: string | null | undefined): boolean {
  const english = enHost();
  return english !== null && typeof host === "string" && host.replace(/:\d+$/, "").toLowerCase() === english;
}

/** The language a request is for by its host: English on the English host, Korean everywhere else (and always without one). */
export function localeOfRequest(request: Pick<Request, "url">): Locale {
  return onEnHost(new URL(request.url).host) ? "en" : "ko";
}

/** The public address of the English page at `path` (no prefix): the path itself on the English host, else under /en ("/" → "/en"). */
export function enPublicPath(path: string): string {
  if (!path.startsWith("/")) throw new Error(`enPublicPath needs an absolute path, got "${path}"`);
  if (enHost()) return path;
  return path === "/" ? "/en" : `/en${path}`;
}

const PREFIXED = (path: string) => path === "/en" || path.startsWith("/en/") || path.startsWith("/en?");

/**
 * Whether `path` is a page an English screen may send someone back to (a sign-in's or a payment's returnTo, already through
 * safeReturnTo where it came from outside). /en, /en/… and /en?… always (the English host sends its own /en/… to the bare
 * path); when the request is on the English host (`onEnglishHost`, from the request's own host: onEnHost of the Host header
 * on the server, of window.location.host in the browser, isEnglishReturnHere) any page path of it, since every page there is
 * English. Never true for a bare path in a build without the English host, whatever the caller passes.
 */
export function isEnglishReturn(path: unknown, onEnglishHost: boolean): path is string {
  if (typeof path !== "string" || !path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return false;
  return PREFIXED(path) || (onEnglishHost && enHost() !== null);
}

/** isEnglishReturn for a client component, from the page's own host (false while rendering on the server: no bare path then). */
export function isEnglishReturnHere(path: unknown): path is string {
  return isEnglishReturn(path, typeof window !== "undefined" && onEnHost(window.location.host));
}
