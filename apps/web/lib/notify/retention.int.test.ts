import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { D1Binding } from "@/lib/db/d1";
import { migratedTestD1 } from "@/lib/db/testing/migrate";
import { NOTIFY_SENT_KEEP_MS, NOTIFY_SIGNUP_KEEP_MS, NOTIFY_UNSUBSCRIBED_KEEP_MS, runMaintenance } from "@/lib/pay/maintenance";

/** 출시 알림 retention in the cron (plan 2026-12-07 task 1.4, design 4.6 and 5.9, [Q6]). */

const DAY = 24 * 60 * 60 * 1000;
/** After 오픈 기념 무료 ended, so every purge step runs. */
const T0 = Date.parse("2027-01-15T03:00:00Z");

async function insert(db: D1Binding, id: string, at: { created?: number; notified?: number; unsubscribed?: number }) {
  const created = at.created ?? T0 - 40 * DAY;
  await db
    .prepare(
      `INSERT INTO launch_notify (id, email, locale, product_id, source_path, consent_at, created_at, unsubscribe_token, unsubscribed_at, notified_at)
       VALUES (?, ?, 'en', 'tarot', '/en/pricing', ?, ?, ?, ?, ?)`,
    )
    .bind(id, `${id}@example.com`, created, created, `token_${id}`, at.unsubscribed ?? null, at.notified ?? null)
    .run();
}

const ids = async (db: D1Binding) => (await db.prepare("SELECT id FROM launch_notify ORDER BY id").all<{ id: string }>()).results.map((r) => r.id);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(T0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("launch_notify retention (lib/pay/maintenance.ts)", () => {
  it("keeps a row 30 days after its notice or its unsubscribe and 12 months after its signup, then deletes it", async () => {
    expect([NOTIFY_SENT_KEEP_MS, NOTIFY_UNSUBSCRIBED_KEEP_MS, NOTIFY_SIGNUP_KEEP_MS]).toEqual([30 * DAY, 30 * DAY, 365 * DAY]);
    const db = migratedTestD1();
    await insert(db, "sent_old", { notified: T0 - NOTIFY_SENT_KEEP_MS - 1 });
    await insert(db, "sent_kept", { notified: T0 - NOTIFY_SENT_KEEP_MS });
    await insert(db, "unsub_old", { unsubscribed: T0 - NOTIFY_UNSUBSCRIBED_KEEP_MS - 1 });
    await insert(db, "unsub_kept", { unsubscribed: T0 - NOTIFY_UNSUBSCRIBED_KEEP_MS });
    await insert(db, "signup_old", { created: T0 - NOTIFY_SIGNUP_KEEP_MS - 1 });
    await insert(db, "signup_kept", { created: T0 - NOTIFY_SIGNUP_KEEP_MS });
    await insert(db, "waiting", {});

    expect(await runMaintenance(db, null, Date.now())).toMatchObject({ launchNotify: 3, failed: 0 });
    expect(await ids(db)).toEqual(["sent_kept", "signup_kept", "unsub_kept", "waiting"]);

    vi.setSystemTime(T0 + 1);
    expect(await runMaintenance(db, null, Date.now())).toMatchObject({ launchNotify: 3, failed: 0 });
    expect(await ids(db)).toEqual(["waiting"]);
  });
});
