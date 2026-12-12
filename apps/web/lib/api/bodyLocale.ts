import "server-only";
import { readJson } from "./http";

/**
 * The language a reading request asks for (plan 2026-12-07 tasks 6.11, 6.12; design 6.1): `locale: "en"` in its JSON body
 * opens a route's English branch, which the route then loads (`await import`). Anything else, no `locale` included, is the
 * Korean path exactly as before.
 */
export const isEnglishBody = (body: unknown): boolean =>
  body !== null && typeof body === "object" && (body as { locale?: unknown }).locale === "en";

/**
 * isEnglishBody of a request's body, read from a clone, so the Korean path reads the body itself, unchanged; a body the
 * Korean path would refuse (not JSON, too large) is Korean here and refused there.
 */
export async function bodyLocale(request: Request, maxBytes: number): Promise<"ko" | "en"> {
  return isEnglishBody(await readJson(request.clone(), maxBytes)) ? "en" : "ko";
}
