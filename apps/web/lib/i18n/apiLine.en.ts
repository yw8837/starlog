import type apiCopy from "./messages/en/api.json";

/**
 * An error answer's English line from messages/en/api.json (`errors`, handed in: a client island may not import the
 * catalog, lib/i18n/clientImports.test.ts), never the server's own Korean message (design B12). The code's line; when the
 * answer carries `resetsAt` (the ISO time the server sends with a day's limit, lib/security/quota.ts nextKstMidnight), the
 * code's `withReset` line if it has one; an unknown code, none, or a key that is not a code, the default.
 */
export function apiLine(errors: typeof apiCopy, code: string, body?: unknown): string {
  const resetsAt = body !== null && typeof body === "object" ? (body as Record<string, unknown>).resetsAt : undefined;
  const resets = typeof resetsAt === "string" && !Number.isNaN(Date.parse(resetsAt));
  const withReset: Record<string, unknown> = errors.withReset;
  const timed = resets && Object.hasOwn(withReset, code) ? withReset[code] : undefined;
  if (typeof timed === "string") return timed;
  const lines = errors as unknown as Record<string, unknown>;
  const line = Object.hasOwn(lines, code) ? lines[code] : undefined;
  return typeof line === "string" ? line : errors.default;
}
