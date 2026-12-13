import { describe, expect, it, vi } from "vitest";
import { intlPriceCurrencyFor } from "@/lib/intlPrice";
import { dodoMode, dodoProductIds, intlPayMode, intlProvider, intlSalesOpen, loginOpen, payConfigProblems, payKeyMode, payProvider, paymentsMode, paymentsUnbacked, salesOpen, tossClientKey, tossConfigProblems } from "./mode";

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
  /** [an ordinary account, the owner device or the review account], on a build made with the same STARLOG_INTL_PROVIDER unless `built` says otherwise */
  const buyers = (e: NodeJS.ProcessEnv, built = intlPriceCurrencyFor(e)) => [intlSalesOpen(e, false, built), intlSalesOpen(e, true, built)];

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

  it("sells to nobody, the owner included, while the runtime provider charges another currency than the build shows, and logs it (review S2)", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const tossLive = { STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "toss", NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" };
    const dodoLive = { ...DODO_LIVE, STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo" };
    // match: a won build with Toss, a dollar build with Dodo
    expect(buyers(prod(tossLive), "KRW")).toEqual([true, true]);
    expect(buyers(prod(dodoLive), "USD")).toEqual([true, true]);
    expect(logged).not.toHaveBeenCalled();
    // a dollar build with Toss's secret, a won build with Dodo's: closed, the owner too, `owner` mode too
    expect(buyers(prod(tossLive), "USD")).toEqual([false, false]);
    expect(buyers(prod({ ...tossLive, STARLOG_INTL_PAY: "owner" }), "USD")).toEqual([false, false]);
    expect(buyers(prod(dodoLive), "KRW")).toEqual([false, false]);
    expect(buyers(dev(dodoLive), "KRW")).toEqual([false, false]);
    expect(logged.mock.calls.map(([line]) => JSON.parse(String(line)))).toContainEqual({ evt: "pay.intl_currency_mismatch", built: "USD", provider: "toss", charged: "KRW" });
    expect(logged.mock.calls.map(([line]) => JSON.parse(String(line)))).toContainEqual({ evt: "pay.intl_currency_mismatch", built: "KRW", provider: "dodo", charged: "USD" });
    // sales off: nothing to close, nothing logged
    logged.mockClear();
    expect(buyers(prod({ ...tossLive, STARLOG_INTL_PAY: "off" }), "USD")).toEqual([false, false]);
    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });

  it("the build's currency by default: NEXT_PUBLIC_INTL_PRICE_CURRENCY, dollars when unset, so a Dodo deploy is as before (review S2)", () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const dodoLive = prod({ ...DODO_LIVE, STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo" });
    const tossLive = prod({ STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "toss", NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" });
    try {
      for (const unset of [undefined, "", "USD", "usd"]) {
        vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", unset);
        expect([intlSalesOpen(dodoLive, false), intlSalesOpen(tossLive, true)], String(unset)).toEqual([true, false]);
      }
      vi.stubEnv("NEXT_PUBLIC_INTL_PRICE_CURRENCY", "KRW");
      expect([intlSalesOpen(dodoLive, true), intlSalesOpen(tossLive, false)]).toEqual([false, true]);
    } finally {
      vi.unstubAllEnvs();
      logged.mockRestore();
    }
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

describe("English payment config checks (plan 2026-12-07 task 3.8, design 10)", () => {
  /** Made up: only presence and shape are read. */
  const IDS = JSON.stringify({ tarot: "pdt_a", saju: "pdt_b", "tarot-deep": "pdt_c", match: "pdt_d", "newyear-2027": "pdt_e", "set-2027": "pdt_f" });
  const TOSS_LIVE = { NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_a", TOSS_SECRET_KEY: "live_gsk_b" };
  const SOUND = { ...TOSS_LIVE, NODE_ENV: "production", STARLOG_INTL_PROVIDER: "dodo", DODO_PAYMENTS_API_KEY: "dodo_live_made_up.value", DODO_PAYMENTS_WEBHOOK_KEY: "whsec_made_up", DODO_ENV: "live_mode", DODO_PRODUCT_IDS: IDS };
  /** A made-up test-mode key (the docs' `dodo_test_` tag). */
  const TEST_KEY = { DODO_PAYMENTS_API_KEY: "dodo_test_made_up.value", DODO_ENV: "test_mode" };

  it("a sound English setup, and the switch off whatever else, adds nothing", () => {
    for (const sw of ["owner", "on"]) expect(payConfigProblems(env({ ...SOUND, STARLOG_INTL_PAY: sw })), sw).toEqual([]);
    expect(payConfigProblems(env({ ...TOSS_LIVE, STARLOG_INTL_PAY: "off", DODO_ENV: "test_mode" }))).toEqual([]);
    expect(payConfigProblems(env({ ...TOSS_LIVE }))).toEqual([]);
  });

  it("`on` without a Dodo key", () => {
    const { DODO_PAYMENTS_API_KEY: _key, ...noKey } = SOUND;
    expect(payConfigProblems(env({ ...noKey, STARLOG_INTL_PAY: "on" }))).toEqual(["DODO_PAYMENTS_API_KEY"]);
  });

  it("`on` with DODO_ENV=test_mode in production (not outside it)", () => {
    expect(payConfigProblems(env({ ...SOUND, ...TEST_KEY, STARLOG_INTL_PAY: "on" }))).toEqual(["DODO_ENV=test_mode in production"]);
    expect(payConfigProblems(env({ ...SOUND, ...TEST_KEY, STARLOG_INTL_PAY: "owner" }))).toEqual([]);
    expect(payConfigProblems(env({ ...SOUND, ...TEST_KEY, STARLOG_INTL_PAY: "on", NODE_ENV: "development" }))).toEqual([]);
  });

  it("any of the six Dodo product ids missing, named by our product id, never a value", () => {
    const five = JSON.stringify({ tarot: "pdt_a", saju: "pdt_b", "tarot-deep": "pdt_c", match: "pdt_d", "newyear-2027": "pdt_e" });
    expect(payConfigProblems(env({ ...SOUND, STARLOG_INTL_PAY: "owner", DODO_PRODUCT_IDS: five }))).toEqual(["DODO_PRODUCT_IDS (set-2027)"]);
    const broken = payConfigProblems(env({ ...SOUND, STARLOG_INTL_PAY: "on", DODO_PRODUCT_IDS: "{not json" }));
    expect(broken).toEqual(["DODO_PRODUCT_IDS (tarot, saju, tarot-deep, match, newyear-2027, set-2027)"]);
    expect(broken.join(" ")).not.toContain("not json");
    expect(dodoProductIds(env({ DODO_PRODUCT_IDS: JSON.stringify({ tarot: "pdt_a", saju: "", match: 3 }) }))).toEqual({ tarot: "pdt_a" });
  });

  it("the switch not off with no provider", () => {
    const { STARLOG_INTL_PROVIDER: _p, ...noProvider } = SOUND;
    for (const sw of ["owner", "on"]) expect(payConfigProblems(env({ ...noProvider, STARLOG_INTL_PAY: sw })), sw).toEqual(["STARLOG_INTL_PROVIDER"]);
  });

  it("the mock Dodo outside production needs no key or ids; the Toss checks stay Toss's own", () => {
    expect(payConfigProblems(env({ STARLOG_PAY: "mock", NODE_ENV: "development", STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo" }))).toEqual([]);
    const both = env({ NODE_ENV: "production", STARLOG_INTL_PAY: "on", STARLOG_INTL_PROVIDER: "dodo" });
    expect(tossConfigProblems(both)).toEqual(["NEXT_PUBLIC_TOSS_CLIENT_KEY", "TOSS_SECRET_KEY"]);
    expect(payConfigProblems(both)).toEqual([
      "NEXT_PUBLIC_TOSS_CLIENT_KEY", "TOSS_SECRET_KEY", "DODO_PAYMENTS_API_KEY", "DODO_PAYMENTS_WEBHOOK_KEY",
      "DODO_PRODUCT_IDS (tarot, saju, tarot-deep, match, newyear-2027, set-2027)",
    ]);
  });

  it("a key with DODO_ENV missing or not test_mode / live_mode (owner and on)", () => {
    for (const sw of ["owner", "on"]) {
      const { DODO_ENV: _e, ...noEnv } = SOUND;
      expect(payConfigProblems(env({ ...noEnv, STARLOG_INTL_PAY: sw })), sw).toEqual(["DODO_ENV"]);
      expect(payConfigProblems(env({ ...SOUND, DODO_ENV: "production", STARLOG_INTL_PAY: sw })), sw).toEqual(["DODO_ENV"]);
    }
  });

  it("a key whose tag disagrees with DODO_ENV, never its value; an untagged (older) key passes", () => {
    const live = payConfigProblems(env({ ...SOUND, DODO_ENV: "test_mode", STARLOG_INTL_PAY: "owner" }));
    expect(live).toEqual(["DODO_PAYMENTS_API_KEY does not match DODO_ENV"]);
    expect(live.join(" ")).not.toContain("made_up");
    expect(payConfigProblems(env({ ...SOUND, DODO_PAYMENTS_API_KEY: "dodo_test_made_up.value", STARLOG_INTL_PAY: "owner" }))).toEqual(["DODO_PAYMENTS_API_KEY does not match DODO_ENV"]);
    expect(payConfigProblems(env({ ...SOUND, DODO_PAYMENTS_API_KEY: "untagged-made-up-key", STARLOG_INTL_PAY: "on" }))).toEqual([]);
  });

  it("the switch not off without the webhook key (owner and on)", () => {
    const { DODO_PAYMENTS_WEBHOOK_KEY: _w, ...noWebhook } = SOUND;
    for (const sw of ["owner", "on"]) expect(payConfigProblems(env({ ...noWebhook, STARLOG_INTL_PAY: sw })), sw).toEqual(["DODO_PAYMENTS_WEBHOOK_KEY"]);
  });
});
