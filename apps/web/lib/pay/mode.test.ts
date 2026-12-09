import { describe, expect, it } from "vitest";
import { dodoMode, intlPayMode, intlProvider, intlSalesOpen, loginOpen, payConfigProblems, payKeyMode, payProvider, paymentsMode, paymentsUnbacked, salesOpen, tossClientKey } from "./mode";

const env = (vars: Record<string, string>) => vars as unknown as NodeJS.ProcessEnv;
const KEYS = { NEXT_PUBLIC_TOSS_CLIENT_KEY: "test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm", TOSS_SECRET_KEY: "test_gsk_docs_OaPz8L5KdmQXkzRz3y47BMw6" };

describe("payment modes", () => {
  it("defaults to off and reads owner, on and paused", () => {
    expect(paymentsMode(env({}))).toBe("off");
    expect(paymentsMode(env({ STARLOG_PAYMENTS: " ON " }))).toBe("on");
    expect(paymentsMode(env({ STARLOG_PAYMENTS: "owner" }))).toBe("owner");
    expect(paymentsMode(env({ STARLOG_PAYMENTS: "paused" }))).toBe("paused");
    expect(paymentsMode(env({ STARLOG_PAYMENTS: "yes" }))).toBe("off");
  });

  it("opens sales for everyone when on, for owner-pass devices when owner, for nobody when off or paused", () => {
    expect([salesOpen("on", false), salesOpen("owner", false), salesOpen("owner", true), salesOpen("off", true), salesOpen("paused", true)]).toEqual([true, false, true, false, false]);
  });

  it("sells to the owner only while a production deploy runs on test keys", () => {
    const prodTest = env({ NODE_ENV: "production", ...KEYS });
    const prodLive = env({ NODE_ENV: "production", NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" });
    expect([salesOpen("on", false, prodTest), salesOpen("on", true, prodTest), salesOpen("owner", true, prodTest), salesOpen("off", true, prodTest)]).toEqual([false, true, true, false]);
    expect([loginOpen("on", false, prodTest), loginOpen("owner", true, prodTest)]).toEqual([false, true]);
    expect([salesOpen("on", false, prodLive), salesOpen("on", false, env({ NODE_ENV: "development", ...KEYS }))]).toEqual([true, true]);
  });

  it("voids a payment made with test keys on a production deploy, and only that: this deploy's keys, or a payment's recorded mode (B05, M2)", () => {
    const prodTest = env({ NODE_ENV: "production", ...KEYS });
    const prodLive = env({ NODE_ENV: "production", NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" });
    const prodNone = env({ NODE_ENV: "production" });
    const devTest = env({ NODE_ENV: "development", ...KEYS });
    expect([paymentsUnbacked(prodTest), paymentsUnbacked(prodLive), paymentsUnbacked(prodNone), paymentsUnbacked(devTest)]).toEqual([true, false, false, false]);
    expect([paymentsUnbacked(prodLive, "test"), paymentsUnbacked(prodTest, "live"), paymentsUnbacked(prodTest, null), paymentsUnbacked(devTest, "test")]).toEqual([true, false, false, false]);
  });

  it("names the keys a deploy runs with: test, live, the mock outside production, or none", () => {
    expect(payKeyMode(env(KEYS))).toBe("test");
    expect(payKeyMode(env({ TOSS_SECRET_KEY: " live_gsk_b " }))).toBe("live");
    expect(payKeyMode(env({ STARLOG_PAY: "mock", NODE_ENV: "test" }))).toBe("mock");
    expect(payKeyMode(env({ STARLOG_PAY: "mock", NODE_ENV: "production" }))).toBeNull();
    expect(payKeyMode(env({}))).toBeNull();
  });

  it("keeps login open for existing accounts while paused, so a rollback never locks buyers out", () => {
    expect([loginOpen("paused", false), loginOpen("on", false), loginOpen("owner", false), loginOpen("owner", true), loginOpen("off", true)]).toEqual([true, true, false, true, false]);
  });

  it("accepts a matching test or live key pair and reads the client key at run time", () => {
    expect(payConfigProblems(env(KEYS))).toEqual([]);
    expect(payConfigProblems(env({ NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" }))).toEqual([]);
    expect(tossClientKey(env(KEYS))).toBe(KEYS.NEXT_PUBLIC_TOSS_CLIENT_KEY);
  });

  it("names missing, malformed and mixed keys, never their values", () => {
    expect(payConfigProblems(env({}))).toEqual(["NEXT_PUBLIC_TOSS_CLIENT_KEY", "TOSS_SECRET_KEY"]);
    expect(payConfigProblems(env({ NEXT_PUBLIC_TOSS_CLIENT_KEY: "test_ck_x", TOSS_SECRET_KEY: "test_sk_y" }))).toEqual(["NEXT_PUBLIC_TOSS_CLIENT_KEY", "TOSS_SECRET_KEY"]);
    const mixed = payConfigProblems(env({ NEXT_PUBLIC_TOSS_CLIENT_KEY: "test_gck_abc", TOSS_SECRET_KEY: "live_gsk_secretvalue" }));
    expect(mixed).toEqual(["TOSS keys mix test and live"]);
    expect(mixed.join(" ")).not.toContain("secretvalue");
  });

  it("allows the mock Toss outside production only", () => {
    expect(payProvider(env({ STARLOG_PAY: "mock" }))).toBe("mock");
    expect(payConfigProblems(env({ STARLOG_PAY: "mock", NODE_ENV: "development" }))).toEqual([]);
    expect(payConfigProblems(env({ STARLOG_PAY: "mock", NODE_ENV: "production" }))).toEqual(["STARLOG_PAY=mock in production"]);
  });
});

describe("English sales (design 5.3, 10)", () => {
  /** A made-up key: only its presence is read. */
  const DODO_TEST = { DODO_PAYMENTS_API_KEY: "made-up-dodo-key", DODO_ENV: "test_mode" };
  const DODO_LIVE = { DODO_PAYMENTS_API_KEY: "made-up-dodo-key", DODO_ENV: "live_mode" };
  /** Korean payments on (an English purchase needs the sign-in they open, design 5.3) unless a case says otherwise. */
  const prod = (vars: Record<string, string>) => env({ NODE_ENV: "production", STARLOG_PAYMENTS: "on", ...vars });
  const dev = (vars: Record<string, string>) => env({ NODE_ENV: "development", STARLOG_PAYMENTS: "on", ...vars });
  /** [an ordinary account, the owner device or the review account] */
  const buyers = (e: NodeJS.ProcessEnv) => [intlSalesOpen(e, false), intlSalesOpen(e, true)];

  it("reads the sales switch STARLOG_INTL_PAY: off unless owner or on", () => {
    expect(intlPayMode(env({}))).toBe("off");
    expect(intlPayMode(env({ STARLOG_INTL_PAY: " ON " }))).toBe("on");
    expect(intlPayMode(env({ STARLOG_INTL_PAY: "owner" }))).toBe("owner");
    for (const value of ["off", "", "yes", "paused", "1"]) expect(intlPayMode(env({ STARLOG_INTL_PAY: value })), value).toBe("off");
  });

  it("reads the provider STARLOG_INTL_PROVIDER: dodo, toss or none", () => {
    expect(intlProvider(env({ STARLOG_INTL_PROVIDER: "dodo" }))).toBe("dodo");
    expect(intlProvider(env({ STARLOG_INTL_PROVIDER: " Toss " }))).toBe("toss");
    expect([intlProvider(env({})), intlProvider(env({ STARLOG_INTL_PROVIDER: "stripe" }))]).toEqual([null, null]);
  });

  it("names the Dodo keys a deploy runs with by DODO_ENV, and none without a key", () => {
    expect(dodoMode(env(DODO_TEST))).toBe("dodo_test");
    expect(dodoMode(env({ ...DODO_LIVE, DODO_ENV: " LIVE_MODE " }))).toBe("dodo_live");
    const none = [env({ DODO_ENV: "live_mode" }), env({ DODO_PAYMENTS_API_KEY: " ", DODO_ENV: "live_mode" }), env({ DODO_PAYMENTS_API_KEY: "made-up-dodo-key" }), env({ ...DODO_LIVE, DODO_ENV: "live" })];
    expect(none.map(dodoMode)).toEqual([null, null, null, null]);
  });

  it("sells to nobody while the switch is unset or off, whatever the keys", () => {
    for (const vars of [{}, DODO_TEST, DODO_LIVE]) {
      expect(buyers(prod(vars))).toEqual([false, false]);
      expect(buyers(prod({ ...vars, STARLOG_INTL_PAY: "off" }))).toEqual([false, false]);
      expect(buyers(dev(vars))).toEqual([false, false]);
    }
  });

  it("sells to the owner device and the review account only while the switch is owner, on test or live keys", () => {
    for (const vars of [DODO_TEST, DODO_LIVE]) expect(buyers(prod({ ...vars, STARLOG_INTL_PAY: "owner" }))).toEqual([false, true]);
  });

  it("sells to everyone when on with the named provider's live keys", () => {
    expect(buyers(prod({ ...DODO_LIVE, STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo" }))).toEqual([true, true]);
    expect(buyers(prod({ STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "toss", NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" }))).toEqual([true, true]);
  });

  it("reads the live keys of the provider that takes the payment, not another's: Toss test keys beside live Dodo keys, or no provider, sell to the owner only", () => {
    expect(buyers(prod({ ...DODO_LIVE, ...KEYS, STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "toss" }))).toEqual([false, true]);
    expect(buyers(prod({ ...DODO_LIVE, STARLOG_INTL_PAY: "on" }))).toEqual([false, true]);
    expect(buyers(prod({ ...DODO_TEST, STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo", NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" }))).toEqual([false, true]);
  });

  it("sells to the owner only when on with test keys, or with no Dodo key, on a production deploy (M1); outside production to everyone, as salesOpen", () => {
    expect(buyers(prod({ ...DODO_TEST, STARLOG_INTL_PAY: "on" }))).toEqual([false, true]);
    expect(buyers(prod({ STARLOG_INTL_PAY: "on" }))).toEqual([false, true]);
    expect(buyers(dev({ ...DODO_TEST, STARLOG_INTL_PAY: "on" }))).toEqual([true, true]);
  });

  it("sells to nobody, the owner included, while payments are paused (owner decision 2026-12-07: one switch stops both languages)", () => {
    const open = { ...DODO_LIVE, STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo" };
    expect(buyers(prod({ ...open, STARLOG_PAYMENTS: "paused" }))).toEqual([false, false]);
    expect(buyers(prod({ ...open, STARLOG_INTL_PAY: "owner", STARLOG_PAYMENTS: " Paused " }))).toEqual([false, false]);
    expect(buyers(dev({ ...open, STARLOG_PAYMENTS: "paused" }))).toEqual([false, false]);
    for (const korean of ["owner", "on"]) expect(buyers(prod({ ...open, STARLOG_PAYMENTS: korean })), korean).toEqual([true, true]);
  });

  it("sells to nobody, the owner included, while payments are off or unset (nobody can sign in to buy, design 5.3)", () => {
    const open = { ...DODO_LIVE, STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo" };
    for (const korean of ["off", "", "nonsense"]) {
      expect(buyers(prod({ ...open, STARLOG_PAYMENTS: korean })), korean).toEqual([false, false]);
      expect(buyers(prod({ ...open, STARLOG_INTL_PAY: "owner", STARLOG_PAYMENTS: korean })), korean).toEqual([false, false]);
      expect(buyers(dev({ ...open, STARLOG_PAYMENTS: korean })), korean).toEqual([false, false]);
    }
  });

  it("voids a dodo_test payment on a production deploy too, and not a dodo_live one", () => {
    const prodTossLive = prod({ NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" });
    expect([paymentsUnbacked(prodTossLive, "dodo_test"), paymentsUnbacked(prod({}), "dodo_test")]).toEqual([true, true]);
    expect(paymentsUnbacked(env({ NODE_ENV: "development", ...KEYS }), "dodo_test")).toBe(false);
    expect([paymentsUnbacked(prodTossLive, "dodo_live"), paymentsUnbacked(prod(KEYS), "dodo_live")]).toEqual([false, false]);
  });
});
