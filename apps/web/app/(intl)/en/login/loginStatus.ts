/** The ?login= flags a sign-in brings back, as keys of messages/en/login.json. */
const LOGIN_STATUS = {
  cancel: "status.cancel",
  failed: "status.failed",
  closed: "status.closed",
  unavailable: "status.unavailable",
  busy: "status.busy",
  "in-app": "status.inApp",
} as const;

/**
 * What an English screen says for a ?login= flag (the sign-in, the account page, the home): the key of its line, or
 * null for ok and anything unknown. Never the server's own text.
 */
export function loginStatusKey(flag: string | null | undefined): (typeof LOGIN_STATUS)[keyof typeof LOGIN_STATUS] | null {
  return flag && Object.hasOwn(LOGIN_STATUS, flag) ? LOGIN_STATUS[flag as keyof typeof LOGIN_STATUS] : null;
}
