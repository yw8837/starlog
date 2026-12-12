import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { apiLine, payApiLine } from "./apiLine.en";
import api from "./messages/en/api.json";

const RESETS_AT = "2026-12-07T15:00:00.000Z";

describe("apiLine: an error answer's English line (messages/en/api.json, design B12; review fix of 2026-12-07)", () => {
  it("words BETA_LIMIT neutrally when the answer carries no reset time: a reading's follow-up cap or the first free reading never resets at midnight", () => {
    expect(api.BETA_LIMIT).toBe("You've reached the limit for this.");
    for (const body of [undefined, null, {}, { scope: "chapter", remaining: 0 }, { scope: "first", message: "x" }]) {
      expect(apiLine(api, "BETA_LIMIT", body), JSON.stringify(body)).toBe(api.BETA_LIMIT);
    }
    expect(api.BETA_LIMIT).not.toMatch(/today|midnight|reset/i);
  });

  it("says when it resets only when the answer carries resetsAt, the time the server sends with a day's limit (lib/security/quota.ts nextKstMidnight, an ISO string)", () => {
    expect(api.withReset.BETA_LIMIT).toBe("You've reached today's limit. It resets at midnight, Korea time.");
    expect(apiLine(api, "BETA_LIMIT", { code: "BETA_LIMIT", resetsAt: RESETS_AT })).toBe(api.withReset.BETA_LIMIT);
    expect(apiLine(api, "BETA_LIMIT", { code: "BETA_LIMIT", resetsAt: RESETS_AT, scope: "network" })).toBe(api.withReset.BETA_LIMIT);
    for (const resetsAt of [1765119600000, "", "soon", null]) expect(apiLine(api, "BETA_LIMIT", { resetsAt }), String(resetsAt)).toBe(api.BETA_LIMIT);
  });

  it("gives any other code its own line, reset time or not, and the default for an unknown code, none, or a key that is not a code", () => {
    expect(apiLine(api, "RATE_LIMIT", { resetsAt: RESETS_AT })).toBe(api.RATE_LIMIT);
    expect(apiLine(api, "BAD_REQUEST")).toBe(api.BAD_REQUEST);
    for (const code of ["", "NOPE", "withReset", "constructor", "toString", "__proto__"]) expect(apiLine(api, code), code).toBe(api.default);
  });

  it("has a reset line only for codes that have a line of their own", () => {
    for (const code of Object.keys(api.withReset)) expect(typeof (api as unknown as Record<string, unknown>)[code], code).toBe("string");
  });

  it("imports no English catalog by value, so client islands may use it (lib/i18n/clientImports.test.ts)", () => {
    const source = readFileSync(new URL("./apiLine.en.ts", import.meta.url), "utf8");
    expect(source).not.toMatch(/^\s*import\s+(?!type\b)[^;]*messages\//m);
  });

  it("payApiLine: on the payment screens a 5xx without a code of its own (UPSTREAM) and any unknown code say the default line; every other code its own", () => {
    expect(api.UPSTREAM).toMatch(/reading/);
    for (const code of ["UPSTREAM", "NETWORK", "TIMEOUT", "INVALID", "SOMETHING_NEW"]) expect(payApiLine(api, code), code).toBe(api.default);
    for (const code of ["NOT_AVAILABLE", "PAY_FAILED", "PAY_UNAVAILABLE", "REFUND_WINDOW_CLOSED", "LOGIN_REQUIRED"] as const) expect(payApiLine(api, code), code).toBe(api[code]);
  });
});
