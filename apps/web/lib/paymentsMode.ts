import "server-only";

/**
 * The `STARLOG_PAYMENTS` mode (lib/pay/mode.ts explains each and re-exports these, so its importers are unchanged), in a
 * module of its own: the English sign-in page answers 404 while it is off, as the Korean one does, and no file under
 * app/(intl) may reach lib/pay, not even through its imports (lib/i18n/enLinks.test.tsx).
 */

export type PaymentsMode = "off" | "owner" | "on" | "paused";

export function paymentsMode(env: NodeJS.ProcessEnv = process.env): PaymentsMode {
  const value = env.STARLOG_PAYMENTS?.trim().toLowerCase();
  return value === "on" || value === "owner" || value === "paused" ? value : "off";
}
