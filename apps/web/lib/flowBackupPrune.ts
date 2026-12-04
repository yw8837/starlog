/**
 * The tarot draw kept for a login (lib/flowState.ts backupFlowForLogin): its storage key, its hour, and the prune that drops
 * it past its hour when the app opens, as the privacy policy says. A module of its own with no imports, so the English route
 * tracker (components/layout/RouteTracker.en.tsx) keeps that promise without loading lib/flowState.ts (@starlog/core,
 * lib/config); lib/flowState.ts re-exports what it exported before.
 */
export const FLOW_LOGIN_BACKUP_KEY = "starlog.tarot-flow-login";
const FLOW_LOGIN_BACKUP_MS = 60 * 60_000;

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function dropFlowBackup() {
  try {
    window.localStorage.removeItem(FLOW_LOGIN_BACKUP_KEY);
  } catch {
    // nothing kept
  }
}

export function readFlowBackup(): { raw: string; kept: unknown } | null {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(FLOW_LOGIN_BACKUP_KEY);
  } catch {
    return null;
  }
  if (raw === null) return null;
  try {
    return { raw, kept: JSON.parse(raw) };
  } catch {
    return { raw, kept: null };
  }
}

export const freshBackup = (kept: unknown, now: number): kept is { flow: unknown; savedAt: number; nonce: string } =>
  isRecord(kept) && typeof kept.savedAt === "number" && typeof kept.nonce === "string" && now - kept.savedAt <= FLOW_LOGIN_BACKUP_MS && kept.savedAt <= now + 60_000;

/** When the app opens: drops a backup past its hour (or one that cannot be read). */
export function pruneFlowBackup(now = Date.now()) {
  const found = readFlowBackup();
  if (found && !freshBackup(found.kept, now)) dropFlowBackup();
}
