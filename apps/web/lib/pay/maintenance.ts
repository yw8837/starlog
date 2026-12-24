import "server-only";
import { eraseDeletedAccount } from "@/lib/account/deletion";
import { purgeOpeningClaims } from "@/lib/account/openingClaim";
import { purgeChapterTurns } from "@/lib/api/chapterTurns";
import { openingFreeOn } from "@/lib/config";
import { kstDay } from "@/lib/security/quota";
import { purgeExpiredShares } from "@/lib/share/store";
import type { D1Binding, D1Statement } from "@/lib/db/d1";
import { remindOpenDisputes } from "./disputes";
import { handleDodoEvent } from "./dodoEvents";
import { DODO_CLAIM_STALE_MS, settleDodoOrder } from "./dodoOrders";
import { DODO_REFUND_REASON, driveDodoRefund } from "./dodoRefunds";
import { sweepStale } from "./ledger";
import { RECONCILE_AFTER_MS, STALE_CONFIRM_MS, orderById, reconcileConfirming, type OrderRow } from "./orders";
import { PlayError, type PlayClient } from "./play";
import type { DodoProvider } from "./providers/dodo";
import { applyVoidedPlay, consumePendingPlay, reconcilePlayRefunds } from "./playOrders";
import { REFUND_RECONCILE_AFTER_MS, reconcileRefunding } from "./refunds";
import { TossError, type TossClient } from "./tossTypes";

const DAY_MS = 24 * 60 * 60 * 1000;
/** A deleted account's gift claim is kept this long (no second signup gift), then purged. */
export const GIFT_CLAIM_KEEP_MS = 365 * DAY_MS;
/** 전자상거래법 제6조: contract, withdrawal and payment records 5 years (plus a day of margin). */
export const RECORD_KEEP_MS = 1827 * DAY_MS;
/** 풀이 신고 from the Android app (migrations/0025_reading_reports.sql) are kept a year, then purged (owner 2026-11-13; app/privacy). */
export const READING_REPORT_KEEP_MS = 365 * DAY_MS;
/**
 * 출시 알림 (migrations/0027_launch_notify.sql, design 4.6): a row is deleted this long after its one notice was sent, after
 * its unsubscribe, or after its signup, whichever comes first. Proposed values for the privacy draft (design 14 Q6).
 */
export const NOTIFY_SENT_KEEP_MS = 30 * DAY_MS;
export const NOTIFY_UNSUBSCRIBED_KEEP_MS = 30 * DAY_MS;
export const NOTIFY_SIGNUP_KEEP_MS = 365 * DAY_MS;
/** 의견 and 덱 소식 신청 (migrations/0032_opinions_deck_news.sql) are kept a year (app/(ko)/privacy); a cancelled sign-up is deleted at once.
 * Whoever builds the mail empties deck_news within 5 days of the last one (the privacy policy, the FAQ on /deck). */
export const OPINION_KEEP_MS = 365 * DAY_MS;
export const DECK_NEWS_KEEP_MS = 365 * DAY_MS;
/** An order still `created` after this never reached Toss's confirm: it is closed (ABANDONED). */
export const ABANDON_AFTER_MS = 60 * 60_000;
/**
 * A Dodo order's checkout stays open up to 24 hours (docs/ops/dodo-api-notes.md; Stage 3 review N7), so it is closed only
 * after this. A payment Dodo reports later still settles it (dodoOrders.ts takes a `failed` order too).
 */
export const DODO_ABANDON_AFTER_MS = 25 * 60 * 60_000;
/**
 * Dodo calls one run may make (plan 2026-12-07 task 4.6). They draw on TOSS_CALLS_PER_RUN, the same counter as Toss's (Toss
 * keeps all 30 when there is no Dodo work), so the run's total stays 46 below. A confirming order takes up to two (the
 * checkout, then the payment), a refund up to two (the payment's refunds, then the refund), an event up to two.
 */
export const DODO_CALLS_PER_RUN = 8;
/**
 * No Dodo step or item starts after this long into the Dodo steps (each Dodo call from the cron waits at most
 * CRON_TOSS_TIMEOUT_MS), as PLAY_DEADLINE_MS; Toss's TOSS_DEADLINE_MS counts from after them, so Dodo never eats the
 * Korean reconciles' time (Stage 4 review S2).
 * Cloudflare's cron limits: 15 min wall time per run, 30 s CPU by default for schedules under 1 h (https://developers.cloudflare.com/workers/platform/limits/).
 */
export const DODO_DEADLINE_MS = 30_000;
/** A Dodo event left unhandled is tried again by the cron after this (Dodo delivers again by itself before). */
export const DODO_EVENT_RETRY_AFTER_MS = 10 * 60_000;
/** An event still unhandled this long after it came (Dodo stopped delivering it): an alert, and the cron moves on. */
export const DODO_EVENT_GIVE_UP_MS = 3 * DAY_MS;
/** provider_events rows are kept this long (replay protection and the operator's trail), then deleted. */
export const PROVIDER_EVENT_KEEP_MS = 90 * DAY_MS;
/**
 * Toss requests one run may make, well under the Worker's 50 subrequests: a confirming order takes
 * up to two (look-up, a lost confirm sent again), a refunding one up to three (look-up, cancel,
 * look-up after a refusal). Dodo's calls (DODO_CALLS_PER_RUN at most) count against the same 30.
 */
export const TOSS_CALLS_PER_RUN = 30;
/** No Toss work starts after this long into a run; whatever is left goes in the next one. */
export const TOSS_DEADLINE_MS = 75_000;
/** Each Toss call from the cron waits at most this long (requests wait 30 s, toss.ts). */
export const CRON_TOSS_TIMEOUT_MS = 8_000;
/**
 * Google Play purchases one run tries to consume at most (two requests each: the look-up, then the consume), and Play refunds
 * whose answer was lost it asks Google about at most (one each). With the access token (two fetches at most: it may be
 * renewed once within a run) and the voided list (one page in practice, three at most: play.ts) the Play steps make at most
 * 2 + 4 × 2 + 3 + 3 = 16 requests; with TOSS_CALLS_PER_RUN (30) that is 46, under the Worker's 50 with 4 to spare.
 */
export const PLAY_CONSUMES_PER_RUN = 4;
export const PLAY_REFUND_CHECKS_PER_RUN = 3;
/**
 * No Play step or item starts after this long into the Play steps (each Play call from the cron waits at most
 * CRON_TOSS_TIMEOUT_MS: the route passes it); whatever is left goes in the next run, and the Toss work then has its own.
 */
export const PLAY_DEADLINE_MS = 30_000;
const ORDERS_PER_RUN = 50;
const ERASES_PER_RUN = 50;
const PURGES_PER_RUN = 20;
const ROWS_PER_PURGE = 500;

export interface MaintenanceReport {
  confirming: number;
  refunding: number;
  released: number;
  expired: number;
  abandoned: number;
  erased: number;
  sessions: number;
  giftClaims: number;
  /** 오픈 기념 무료 claims, all deleted once it ended (they kept it to one per account) */
  openingClaims: number;
  /** follow-up counts of chapters whose token died more than a day ago (G1) */
  chapterTurns: number;
  /** share links past their 180 days (SHARE-3) */
  shares: number;
  /** an account's day counts of 맛보기 and 오늘의 한 장 (lib/api/member.ts), deleted once noon KST of the next day passed */
  accountCounts: number;
  /** 풀이 신고 older than READING_REPORT_KEEP_MS */
  readingReports: number;
  /** 출시 알림 rows past NOTIFY_SENT_KEEP_MS, NOTIFY_UNSUBSCRIBED_KEEP_MS or NOTIFY_SIGNUP_KEEP_MS */
  launchNotify: number;
  /** 의견 older than OPINION_KEEP_MS */
  opinions: number;
  /** 덱 소식 신청 older than DECK_NEWS_KEEP_MS */
  deckNews: number;
  purgedAccounts: number;
  /** Google Play purchases granted and consumed only now (their consume at the purchase failed) */
  playConsumed: number;
  /** Google Play purchases Google voided (refunded or revoked), applied now */
  playVoided: number;
  /** Play refunds whose answer was lost, settled now from what Google holds (put back, or applied) */
  playRefunds: number;
  /** Dodo orders left `confirming`, settled with Dodo */
  dodoConfirming: number;
  /** Dodo refunds driven on (dodoRefunds.ts) */
  dodoRefunding: number;
  /** Dodo events left unhandled, handled now */
  dodoEvents: number;
  /** Dodo events given up (unreadable, no order of ours, or past DODO_EVENT_GIVE_UP_MS): alerted, marked handled */
  dodoEventsGivenUp: number;
  /** disputes still open from day 8 (one alert listing them) */
  disputeReminders: number;
  /** provider_events rows older than PROVIDER_EVENT_KEEP_MS, deleted */
  providerEvents: number;
  /** items (or whole steps) that threw; each is logged and the run goes on */
  failed: number;
}

/** Everything an erased account still has, for when its last order is older than RECORD_KEEP_MS. */
function purgeStatements(db: D1Binding, userId: string): D1Statement[] {
  return [
    db.prepare("DELETE FROM ledger WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM unlocks WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM credit_lots WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM payments WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM play_purchases WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)").bind(userId),
    // Dodo's refund and dispute records of its orders (Stage 3 review N6), kept as long as the orders themselves.
    db.prepare("DELETE FROM provider_refunds WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM disputes WHERE order_id IN (SELECT id FROM orders WHERE user_id = ?)").bind(userId),
    db.prepare("DELETE FROM orders WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId),
    // The erase deleted them already; one an interrupted erase left behind must not block the purge.
    db.prepare("DELETE FROM readings WHERE user_id = ?").bind(userId),
    // Preview counts: the erase deletes them too; an account erased before it did keeps them until here.
    db.prepare("DELETE FROM buyer_previews WHERE user_id = ?").bind(userId),
    db.prepare("DELETE FROM users WHERE id = ? AND erased_at IS NOT NULL").bind(userId),
  ];
}

/** A short, data-free code for a log line: Toss's error code, Google Play's status word, or the error's class name. */
const codeOf = (error: unknown) =>
  error instanceof TossError ? error.code : error instanceof PlayError ? error.reason : error instanceof Error ? error.name : "UNKNOWN";

/** The Toss client for one run, counting its calls (the subrequest budget). */
function counted(toss: TossClient): { client: TossClient; calls: () => number } {
  let calls = 0;
  const count = <T>(call: () => Promise<T>) => {
    calls++;
    return call();
  };
  return {
    calls: () => calls,
    client: {
      mode: toss.mode,
      confirm: (input) => count(() => toss.confirm(input)),
      getPayment: (paymentKey) => count(() => toss.getPayment(paymentKey)),
      getPaymentByOrder: (orderId) => count(() => toss.getPaymentByOrder(orderId)),
      cancel: (paymentKey, input) => count(() => toss.cancel(paymentKey, input)),
    },
  };
}

/**
 * This deploy's Dodo for one run, counting its calls (the subrequest budget, shared with Toss). A settle without the payment
 * id asks for the checkout first (two calls; none when the order has no checkout yet).
 */
function countedDodo(dodo: DodoProvider): { provider: DodoProvider; calls: () => number } {
  let calls = 0;
  const count = <T>(n: number, call: () => Promise<T>) => {
    calls += n;
    return call();
  };
  return {
    calls: () => calls,
    provider: {
      ...dodo,
      checkout: (order, origin) => count(1, () => dodo.checkout(order, origin)),
      paymentOrderRef: (paymentId) => count(1, () => dodo.paymentOrderRef(paymentId)),
      fetchPaid: (order, ref) => count(ref ? 1 : order.provider_ref ? 2 : 0, () => dodo.fetchPaid(order, ref)),
      refunded: (order) => count(1, () => dodo.refunded(order)),
      refund: (order, amount, reason, key) => count(1, () => dodo.refund(order, amount, reason, key)),
      refundsOf: (order) => count(1, () => dodo.refundsOf(order)),
      dispute: (disputeId) => count(1, () => dodo.dispute(disputeId)),
    },
  };
}

/**
 * The Cron Trigger's work, every 10 minutes (worker.mjs → /api/internal/maintenance): settle what
 * users left behind and purge what is past its keeping.
 * - The steps that need no Toss run first, so a slow or failing Toss never holds them up.
 * - Every item is on its own: one that throws is logged (event, order id, code) and the run goes on.
 * - Toss work stops at TOSS_CALLS_PER_RUN calls or TOSS_DEADLINE_MS, oldest first; whatever is left
 *   goes in the next run. An order the run could not decide (failed look-up, a stuck orphan, a
 *   partial cancel) moves behind the others, so it never blocks the head of the queue.
 * Toss steps are skipped when payments are not configured.
 * - Google Play (`options.play`, the Android app; skipped without it) runs before Toss: purchases granted but not consumed
 *   are consumed (Google refunds one left three days), what Google voided is applied, and a refund whose answer was lost
 *   is settled from what Google holds (playOrders.ts).
 * - Dodo (`options.dodo`, English sales; skipped without it; plan 2026-12-07 task 4.6) runs after Play and before Toss, on
 *   the same call counter as Toss, at most DODO_CALLS_PER_RUN calls, within its own DODO_DEADLINE_MS (Toss's deadline
 *   starts after it): orders left `confirming` are settled, refunds driven on (dodoRefunds.ts, stale `sending` rows
 *   included), and events left unhandled handled again; one that cannot be (unreadable, no order of ours, or past
 *   DODO_EVENT_GIVE_UP_MS) is alerted once and marked handled. Disputes still open two days before Dodo's respond_by are
 *   alerted again (read from Dodo while there is room; else from opened_at). Old provider_events are deleted.
 */
export async function runMaintenance(
  db: D1Binding,
  toss: TossClient | null,
  now: number,
  options: { clock?: () => number; play?: PlayClient | null; dodo?: DodoProvider | null } = {},
): Promise<MaintenanceReport> {
  const clock = options.clock ?? Date.now;
  const report: MaintenanceReport = {
    confirming: 0, refunding: 0, released: 0, expired: 0, abandoned: 0, erased: 0, sessions: 0, giftClaims: 0, openingClaims: 0, chapterTurns: 0, shares: 0, accountCounts: 0, readingReports: 0, launchNotify: 0, opinions: 0, deckNews: 0, purgedAccounts: 0,
    playConsumed: 0, playVoided: 0, playRefunds: 0, dodoConfirming: 0, dodoRefunding: 0, dodoEvents: 0, dodoEventsGivenUp: 0, disputeReminders: 0, providerEvents: 0, failed: 0,
  };
  /** One item or step: its result, or null when it threw (logged, counted, and the run goes on). */
  const attempt = async <T>(evt: string, work: () => Promise<T>, orderId?: string): Promise<T | null> => {
    try {
      return await work();
    } catch (error) {
      report.failed++;
      console.error(JSON.stringify({ evt, ...(orderId ? { orderId } : {}), code: codeOf(error) }));
      return null;
    }
  };

  await attempt("cron.sweep_failed", async () => {
    const swept = await sweepStale(db, now);
    report.released = swept.released;
    report.expired = swept.expired;
  });
  await attempt("cron.abandon_failed", async () => {
    report.abandoned =
      (await db
        .prepare(
          `UPDATE orders SET status = 'failed', fail_code = 'ABANDONED', updated_at = ?
           WHERE id IN (SELECT id FROM orders WHERE status = 'created'
             AND ((provider = 'dodo' AND created_at < ?) OR (provider <> 'dodo' AND created_at < ?)) LIMIT ?)`,
        )
        .bind(now, now - DODO_ABANDON_AFTER_MS, now - ABANDON_AFTER_MS, ROWS_PER_PURGE)
        .run()).meta?.changes ?? 0;
  });
  await attempt("cron.erase_failed", async () => {
    const unerased = await db.prepare("SELECT id FROM users WHERE deleted_at IS NOT NULL AND erased_at IS NULL LIMIT ?").bind(ERASES_PER_RUN).all<{ id: string }>();
    for (const { id } of unerased.results) {
      await attempt("cron.erase_failed", async () => {
        if (await eraseDeletedAccount(db, id, now)) report.erased++;
      });
    }
  });
  await attempt("cron.purge_failed", async () => {
    report.sessions =
      (await db.prepare("DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE expires_at < ? OR revoked_at IS NOT NULL LIMIT ?)").bind(now, ROWS_PER_PURGE).run()).meta
        ?.changes ?? 0;
  });
  await attempt("cron.purge_failed", async () => {
    report.giftClaims =
      (await db
        .prepare("DELETE FROM gift_claims WHERE kakao_key IN (SELECT kakao_key FROM gift_claims WHERE account_deleted_at < ? LIMIT ?)")
        .bind(now - GIFT_CLAIM_KEEP_MS, ROWS_PER_PURGE)
        .run()).meta?.changes ?? 0;
  });
  if (!openingFreeOn(now)) {
    await attempt("cron.purge_failed", async () => {
      report.openingClaims = await purgeOpeningClaims(db, ROWS_PER_PURGE);
    });
  }
  await attempt("cron.purge_failed", async () => {
    report.chapterTurns = await purgeChapterTurns(db, now, ROWS_PER_PURGE);
  });
  await attempt("cron.purge_failed", async () => {
    report.shares = await purgeExpiredShares(db, now, ROWS_PER_PURGE);
  });
  await attempt("cron.purge_failed", async () => {
    // A day's rows go once that day ended 12 hours ago (noon KST the next day): at most 36 hours (and a run) after they began.
    report.accountCounts =
      (await db
        .prepare("DELETE FROM account_day_counts WHERE rowid IN (SELECT rowid FROM account_day_counts WHERE kst_day < ? LIMIT ?)")
        .bind(kstDay(now - 12 * 60 * 60 * 1000), ROWS_PER_PURGE)
        .run()).meta?.changes ?? 0;
  });
  await attempt("cron.purge_failed", async () => {
    report.readingReports =
      (await db
        .prepare("DELETE FROM reading_reports WHERE id IN (SELECT id FROM reading_reports WHERE created_at < ? LIMIT ?)")
        .bind(now - READING_REPORT_KEEP_MS, ROWS_PER_PURGE)
        .run()).meta?.changes ?? 0;
  });
  await attempt("cron.purge_failed", async () => {
    report.launchNotify =
      (await db
        .prepare(
          `DELETE FROM launch_notify WHERE id IN (
             SELECT id FROM launch_notify WHERE notified_at < ?
             UNION SELECT id FROM launch_notify WHERE unsubscribed_at < ?
             UNION SELECT id FROM launch_notify WHERE created_at < ? LIMIT ?)`,
        )
        .bind(now - NOTIFY_SENT_KEEP_MS, now - NOTIFY_UNSUBSCRIBED_KEEP_MS, now - NOTIFY_SIGNUP_KEEP_MS, ROWS_PER_PURGE)
        .run()).meta?.changes ?? 0;
  });
  await attempt("cron.purge_failed", async () => {
    report.opinions =
      (await db.prepare("DELETE FROM opinions WHERE id IN (SELECT id FROM opinions WHERE day < ? LIMIT ?)").bind(kstDay(now - OPINION_KEEP_MS), ROWS_PER_PURGE).run()).meta?.changes ?? 0;
  });
  await attempt("cron.purge_failed", async () => {
    report.deckNews =
      (await db.prepare("DELETE FROM deck_news WHERE id IN (SELECT id FROM deck_news WHERE consent_at < ? LIMIT ?)").bind(now - DECK_NEWS_KEEP_MS, ROWS_PER_PURGE).run()).meta?.changes ?? 0;
  });
  await attempt("cron.purge_failed", async () => {
    const purgeable = await db
      .prepare(
        `SELECT id FROM users u WHERE erased_at IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM orders o WHERE o.user_id = u.id AND o.created_at >= ?)
         LIMIT ?`,
      )
      .bind(now - RECORD_KEEP_MS, PURGES_PER_RUN)
      .all<{ id: string }>();
    for (const { id } of purgeable.results) {
      await attempt("cron.purge_failed", async () => {
        await db.batch(purgeStatements(db, id));
        report.purgedAccounts++;
      });
    }
  });

  await attempt("cron.purge_failed", async () => {
    report.providerEvents =
      (await db
        .prepare("DELETE FROM provider_events WHERE rowid IN (SELECT rowid FROM provider_events WHERE received_at < ? LIMIT ?)")
        .bind(now - PROVIDER_EVENT_KEEP_MS, ROWS_PER_PURGE)
        .run()).meta?.changes ?? 0;
  });

  const play = options.play ?? null;
  if (play) {
    const playDeadline = clock() + PLAY_DEADLINE_MS;
    const playRoom = () => clock() < playDeadline;
    await attempt("cron.play_consume_failed", async () => {
      report.playConsumed = await consumePendingPlay(db, play, now, PLAY_CONSUMES_PER_RUN, playRoom);
    });
    if (playRoom()) {
      await attempt("cron.play_voided_failed", async () => {
        report.playVoided = await applyVoidedPlay(db, play, now);
      });
    }
    await attempt("cron.play_refund_failed", async () => {
      report.playRefunds = await reconcilePlayRefunds(db, play, now, PLAY_REFUND_CHECKS_PER_RUN, playRoom);
    });
  }

  const budget = toss ? counted(toss) : null;
  const dodoBudget = options.dodo ? countedDodo(options.dodo) : null;
  const used = () => (budget?.calls() ?? 0) + (dodoBudget?.calls() ?? 0);
  /** Behind the others, unless something changed the order meanwhile. */
  const requeue = (order: OrderRow) =>
    db.prepare("UPDATE orders SET updated_at = ? WHERE id = ? AND status = ? AND updated_at = ?").bind(now, order.id, order.status, order.updated_at).run();
  const undecided = async (order: OrderRow, after: OrderRow | null) => {
    if (after && (after.status !== order.status || after.updated_at !== order.updated_at)) return;
    await requeue(order).catch(() => undefined);
  };

  if (dodoBudget) {
    const dodo = dodoBudget.provider;
    // Its own deadline, as Play's (review S2): Toss's TOSS_DEADLINE_MS starts only after the Dodo steps.
    const dodoDeadline = clock() + DODO_DEADLINE_MS;
    const dodoRoom = (calls: number) =>
      dodoBudget.calls() + calls <= DODO_CALLS_PER_RUN && used() + calls <= TOSS_CALLS_PER_RUN && clock() < dodoDeadline;
    await attempt("cron.dodo_confirm_failed", async () => {
      // Dodo orders only, never sent to Toss (R11); a settle older than its claim's life lost its caller (dodoOrders.ts).
      const confirming = await db
        .prepare("SELECT * FROM orders WHERE status = 'confirming' AND provider = 'dodo' AND updated_at <= ? ORDER BY updated_at LIMIT ?")
        .bind(now - DODO_CLAIM_STALE_MS, ORDERS_PER_RUN)
        .all<OrderRow>();
      for (const order of confirming.results) {
        if (!dodoRoom(2)) break;
        report.dodoConfirming++;
        await attempt("cron.dodo_confirm_failed", () => settleDodoOrder(db, dodo, order, null, now), order.id);
      }
    });
    await attempt("cron.dodo_refund_failed", async () => {
      // A payment under other Dodo keys is left to the operator, as Toss's (never picked up).
      const refunding = await db
        .prepare(
          `SELECT * FROM orders o WHERE status = 'refunding' AND provider = 'dodo' AND updated_at < ?
             AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.mode <> ?)
           ORDER BY updated_at LIMIT ?`,
        )
        .bind(now - REFUND_RECONCILE_AFTER_MS, dodo.mode, ORDERS_PER_RUN)
        .all<OrderRow>();
      for (const order of refunding.results) {
        if (!dodoRoom(2)) break;
        report.dodoRefunding++;
        const reason = order.fail_code === "AMOUNT_MISMATCH" || order.fail_code === "ACCOUNT_DELETED" ? DODO_REFUND_REASON.payment : DODO_REFUND_REASON.buyer;
        await attempt("cron.dodo_refund_failed", () => driveDodoRefund(db, dodo, order.id, now, reason), order.id);
        await undecided(order, await orderById(db, order.id));
      }
    });
    await attempt("cron.dodo_event_failed", async () => {
      const { results } = await db
        .prepare(
          `SELECT event_id, type, payment_ref, object_id, received_at FROM provider_events
           WHERE provider = 'dodo' AND handled_at IS NULL AND received_at < ? ORDER BY received_at LIMIT ?`,
        )
        .bind(now - DODO_EVENT_RETRY_AFTER_MS, ORDERS_PER_RUN)
        .all<{ event_id: string; type: string; payment_ref: string | null; object_id: string | null; received_at: number }>();
      const done = (eventId: string) =>
        db.prepare("UPDATE provider_events SET handled_at = ? WHERE provider = 'dodo' AND event_id = ? AND handled_at IS NULL").bind(now, eventId).run();
      const giveUp = async (eventId: string, type: string, reason: string) => {
        console.error(JSON.stringify({ evt: "pay.dodo_event_given_up", eventId, type, reason }));
        await done(eventId);
        report.dodoEventsGivenUp++;
      };
      for (const event of results) {
        if (event.type === "unreadable") {
          await giveUp(event.event_id, event.type, "unreadable");
          continue;
        }
        if (event.received_at < now - DODO_EVENT_GIVE_UP_MS) {
          await giveUp(event.event_id, event.type, "too_old");
          continue;
        }
        if (!dodoRoom(2)) break;
        const outcome = await attempt(
          "cron.dodo_event_failed",
          () => handleDodoEvent(db, dodo, { type: event.type, paymentRef: event.payment_ref, objectId: event.object_id }, now),
        );
        if (outcome === "handled") {
          await done(event.event_id);
          report.dodoEvents++;
        } else if (outcome === "no_order") {
          await giveUp(event.event_id, event.type, "no_order");
        }
      }
    });
    await attempt("cron.dispute_remind_failed", async () => {
      // Dodo's respond_by while the run has room for the call (review S8); otherwise counted from opened_at (disputes.ts).
      report.disputeReminders = await remindOpenDisputes(db, now, async (disputeId) => {
        if (!dodoRoom(1)) return null;
        const at = Date.parse((await dodo.dispute(disputeId))?.respondBy ?? "");
        return Number.isFinite(at) ? at : null;
      });
    });
  } else {
    await attempt("cron.dispute_remind_failed", async () => {
      report.disputeReminders = await remindOpenDisputes(db, now);
    });
  }

  const deadline = clock() + TOSS_DEADLINE_MS;
  const room = (calls: number) => used() + calls <= TOSS_CALLS_PER_RUN && clock() < deadline;
  if (!toss || !budget) return report;
  await attempt("cron.confirm_failed", async () => {
    const confirming = await db
      // Toss orders only (R11, plan 2026-12-07 task 2.11): another provider's order is never sent to Toss.
      .prepare("SELECT * FROM orders WHERE status = 'confirming' AND provider = 'toss' AND updated_at < ? ORDER BY updated_at LIMIT ?")
      .bind(now - RECONCILE_AFTER_MS, ORDERS_PER_RUN)
      .all<OrderRow>();
    for (const order of confirming.results) {
      if (!room(2)) break;
      report.confirming++;
      const after = await attempt("cron.confirm_failed", () => reconcileConfirming(db, budget.client, order, now), order.id);
      // Moved behind only once Toss's window has surely closed: before that the order is simply waiting.
      if (now - order.updated_at >= STALE_CONFIRM_MS) await undecided(order, after);
    }
  });
  await attempt("cron.refund_failed", async () => {
    // A payment made under other keys is left to the operator (refunds.ts paidUnderOtherKeys): never picked up.
    const refunding = await db
      .prepare(
        `SELECT * FROM orders o WHERE status = 'refunding' AND provider = 'toss' AND updated_at < ?
           AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id AND p.mode <> ?)
         ORDER BY updated_at LIMIT ?`,
      )
      .bind(now - REFUND_RECONCILE_AFTER_MS, toss.mode, ORDERS_PER_RUN)
      .all<OrderRow>();
    for (const order of refunding.results) {
      if (!room(3)) break;
      report.refunding++;
      const after = await attempt("cron.refund_failed", () => reconcileRefunding(db, budget.client, order, now), order.id);
      await undecided(order, after);
    }
  });
  return report;
}
