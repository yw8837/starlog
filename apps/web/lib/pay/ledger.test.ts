import { describe, expect, it } from "vitest";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { reserveUnlock } from "./ledger";
import { ledgerContract } from "./ledgerContract";
import { premiumLedgerContract } from "./ledgerPremiumContract";
import { setLedgerContract } from "./ledgerSetContract";
import { backedModes, paymentsUnbacked } from "./mode";
import { providerFor } from "./providers";
import type { PayMode } from "./providers/types";
import { paidSale, seedUser } from "@/lib/testing/sales";

describe("ledger (test D1)", () => ledgerContract(async () => migratedTestD1()));
describe("premium ledger (test D1)", () => premiumLedgerContract(async () => migratedTestD1()));
describe("set ledger (test D1)", () => setLedgerContract(async () => migratedTestD1()));

/** The payment modes that open readings (plan 2026-12-07 task 2.12): this deploy's Toss mode, Google Play, its Dodo mode. */
describe("backedModes and the Dodo modes", () => {
  const NOW = Date.parse("2026-12-09T03:00:00Z");
  const env = (extra: Record<string, string> = {}) =>
    ({ NODE_ENV: "production", TOSS_SECRET_KEY: "live_gsk_ledger", NEXT_PUBLIC_TOSS_CLIENT_KEY: "live_gck_ledger", ...extra }) as unknown as NodeJS.ProcessEnv;
  const dodo = (mode: "test_mode" | "live_mode") => env({ DODO_PAYMENTS_API_KEY: "dodo-key-for-ledger-tests", DODO_ENV: mode });

  async function englishLot(mode: PayMode) {
    const db = migratedTestD1();
    await seedUser(db);
    await paidSale(db, { productId: "tarot", locale: "en", mode, now: NOW });
    return (deploy: NodeJS.ProcessEnv) =>
      reserveUnlock(db, { userId: "u_1", productId: "tarot", currency: "paid", now: NOW + 1, payMode: "live", modes: backedModes(deploy), locale: "en" });
  }

  it("lists the Toss mode, play and the Dodo mode when its key is set", () => {
    expect(backedModes(env())).toEqual(["live", "play"]);
    expect(backedModes(dodo("live_mode"))).toEqual(["live", "play", "dodo_live"]);
    expect(backedModes(dodo("test_mode"))).toEqual(["live", "play", "dodo_test"]);
    expect(backedModes(env({ DODO_ENV: "live_mode" }))).toEqual(["live", "play"]);
    expect(backedModes({ STARLOG_PAY: "mock", NODE_ENV: "test" } as unknown as NodeJS.ProcessEnv)).toEqual(["mock", "play"]);
  });

  it("Dodo unconfigured: a dodo_live payment does not unlock", async () => {
    expect(await (await englishLot("dodo_live"))(env())).toEqual({ ok: false });
  });

  it("Dodo configured live: a dodo_live payment unlocks", async () => {
    expect(await (await englishLot("dodo_live"))(dodo("live_mode"))).toMatchObject({ ok: true, mode: "dodo_live" });
  });

  it("a dodo_test payment never unlocks under dodo_live", async () => {
    expect(await (await englishLot("dodo_test"))(dodo("live_mode"))).toEqual({ ok: false });
  });

  it("under dodo_test a dodo_test payment unlocks, and the verdict (task 2.10) books it as free", async () => {
    const deploy = dodo("test_mode");
    const reserved = await (await englishLot("dodo_test"))(deploy);
    expect(reserved).toMatchObject({ ok: true, mode: "dodo_test" });
    expect(paymentsUnbacked(deploy)).toBe(false);
    expect(paymentsUnbacked(deploy, reserved.ok ? reserved.mode : null)).toBe(true);
  });
});

describe("providerFor", () => {
  it("names the order's provider and this deploy's mode for it (null without its keys)", () => {
    const deploy = { TOSS_SECRET_KEY: "live_gsk_x", DODO_PAYMENTS_API_KEY: "dodo-key", DODO_ENV: "live_mode" } as unknown as NodeJS.ProcessEnv;
    expect(providerFor({ provider: "toss" }, deploy)).toEqual({ id: "toss", mode: "live" });
    expect(providerFor({ provider: "play" }, deploy)).toEqual({ id: "play", mode: "play" });
    expect(providerFor({ provider: "dodo" }, deploy)).toEqual({ id: "dodo", mode: "dodo_live" });
    expect(providerFor({ provider: "dodo" }, { TOSS_SECRET_KEY: "live_gsk_x" } as unknown as NodeJS.ProcessEnv)).toEqual({ id: "dodo", mode: null });
    expect(providerFor({ provider: "stripe" }, deploy)).toBeNull();
  });
});
