# Starlog English paid launch — implementation plan (2026-12-07, revision 3)

> **For agentic workers:** use superpowers:subagent-driven-development (or superpowers:executing-plans). One task = one test-first cycle = one commit = one executor dispatch. Steps are checkboxes. Follow the karpathy rules: state assumptions, simplest thing, surgical diffs, test first.

**Revision 3** applies the second independent review of 2026-12-07 (no critical, 8 major findings, each re-checked against the code) and the owner's second round of decisions the same day (design §14 "정해진 것" 5–8). Revision 2 applied the first review and the first four decisions. Tasks that depend on a decision still open carry its tag, e.g. **[Q10]**; the plan assumes the recommended default of design §14.

**Goal:** the day a payment provider approves the account and the owner enters live keys and sets the sales switch to `on`, a visitor on `/en` can buy any of five readings or the set in US dollars, receive an English reading, see it again later, and get a refund under the same rules as Korean. Until that day nobody but the owner device and the review account can create an English order, and the lock spots show a launch-notify form.

**Design:** `docs/superpowers/specs/2026-12-07-starlog-english-paid-design.md` (Korean). Section numbers below (§) refer to it. Where this plan and the design disagree, the design wins; report the disagreement instead of picking.

**Branch / tree:** `feat/en-routes`. Another agent is editing the card-deck files right now. The uncommitted set on 2026-12-07 (`git status`), all under `apps/web/` unless a root folder is named: `lib/deck.ts`, `lib/deck.test.ts`, `lib/deck.assets.test.ts`, `lib/birthCard.en.ts`, `lib/decision.en.{db.test.ts,generated.json,test.ts}`, `lib/i18n/draft.test.ts`, `lib/share/{payload.ts,now.en.ts,now.en.test.ts}`, `components/tarot/TarotCard.tsx`, `app/(intl)/en/now/{page.tsx,NowOracleEn.tsx,NowOracleEn.test.tsx,EnNowShare.tsx,now.module.css}`, `app/(intl)/en/birth-card/{page.tsx,[card]/page.tsx,birthCard.en.page.test.tsx}`, `app/(intl)/en/s/[id]/{page.tsx,page.test.tsx}`, `app/api/og/birth-card/**`, `app/api/og/share/share-og.test.ts`, `app/api/share/now/**`; and at the root `content/kb/decision.en.json`, `content/i18n/review/en.json`, `scripts/{build-starlog-deck.mjs,build-og-cards.mjs,check-decision-db.mjs}`, `scripts/i18n/{units/decision.ts,count.test.ts,draft.mjs}`, `docs/superpowers/plans/2026-12-02-starlog-english-phase1.md`. No task here starts on one of those files until that work is committed; tasks that need them are marked **(after deck)**. Each task re-runs `git status` on its own files first.

**Sizes (agent effort, owner time excluded):** S ≈ up to a day, M ≈ two to four days, L ≈ a week or more.

**Paths:** app code is relative to `apps/web/` unless it starts with `scripts/`, `content/` or `docs/`. Commands run from the repo root. Line numbers were read on 2026-12-07; each task re-locates by symbol.

---

## Global constraints

- **Korean stays byte-identical.** Golden first, `scripts/i18n/ko-html-diff.mjs` (228 pages, 0 changed), `scripts/check-client-bundle.mjs`. Never change what an existing Korean test expects. The HTML diff cannot see ledger behaviour: tasks that touch shared SQL (2.x, 4.x) are guarded by the characterisation file of 2.1, which must pass untouched.
- **Import direction.** Korean pages (`app/(ko)/**`) never import `app/(intl)/**`, `lib/ai/prompts/intl/**` or `lib/ai/*Intl.ts` (task 0.2). English pages never import `lib/pay/**` or `lib/premium/**`: `lib/i18n/enLinks.test.tsx:77` stays as it is and is **not** narrowed. English pages ask the server through API routes.
- **Nothing sells before the owner says so.** The server switch `STARLOG_INTL_PAY` is a secret, `off` when unset. No task writes a value that opens sales into a committed file. While the Dodo keys are test keys, only the owner device (the `sl_owner` pass cookie, `lib/security/owner.ts:10`) and the review account can order on production, by the same expression the Korean order route uses (`app/api/pay/orders/route.ts:40`).
- **Fully separate by locale** (owner decision 1): an English order, lot or reading never appears on, or opens from, a Korean screen, and the reverse. No Korean UI change of any kind.
- **A commit that contains a migration file cannot be deployed until that migration is on production D1** (`scripts/ops/deploy.sh:22-26` stops with exit 2). Production migrations happen in exactly two tasks, 1.9 and 2.15; see "Deploy points".
- **Secrets.** Keys and switches are entered by the owner with `npx wrangler secret put <NAME>`. No key, token or password in chat, commits, logs, fixtures or screenshots. Tests use made-up values created in the test file.
- **Legal text** (owner decision 4). English terms, privacy, refund and the notify-consent line are drafted from the Korean ones with a Korean summary of every difference, under `docs/i18n/review/`. No task commits a legal body into `content/i18n/en/legal/` before O1. There is no lawyer step.
- **Copy rules (all English strings and prompts):** no fake counters, timers or struck-through prices; no predictions or outcome claims (design §6.3 rule); no scores; no vendor or model names; no "beta"; no gender guessing; plain word first with the term in brackets; "For entertainment and self-reflection." on pricing, checkout and reading screens. English values contain no Hangul.
- **English screens show errors by code**, never the server's Korean `message` (B12).
- **No paid API run without the owner's yes** (task 6.10).
- **Implementers** run only `pnpm exec vitest run <one path>` and `pnpm --filter @starlog/web typecheck` (repo root), one command at a time. The D drive is slow: never the whole suite. Test files live under `apps/web/` (the root `vitest.config.ts:24` includes nothing else); local-D1 tests are named `*.int.test.ts`. Builds, previews, Playwright, the gate, size checks, production D1 and deploys are controller steps, marked (controller).
- **Git:** `git add <paths>` then `git commit -m "<msg>" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>" -- <paths>`. Never `git add -A`, never push from a task.
- **No new dependencies** (B5).

## Rulings (planner)

- **R1 `amount_krw` keeps its name and means "amount in the minor unit of `currency_code`"** (B1). The new column and type are `currency_code` / `CurrencyCode`, because `Currency = "paid" | "free"` and `credit_lots.currency` already exist (`lib/pay/ledger.ts:24-25`).
- **R2 Dodo payments get their own `payments.mode` values `dodo_test` / `dodo_live`** (B2).
- **R3 The provider interface wraps, it does not rewrite.** `lib/pay/providers/toss.ts` calls today's `lib/pay/toss.ts` and `lib/pay/refunds.ts`. Play's paid path is not touched (it does not use `markPaid`: `lib/pay/playOrders.ts:203-220`); only its fake cancel record changes shape (`:295-297`).
- **R4 A webhook is a hint, never the source.** Handlers re-fetch from the provider before writing the ledger (Toss already does: `app/api/pay/webhook/route.ts:31`). A webhook event is skipped only when its `handled_at` is set.
- **R5 A refund is never sent twice.** Two guards, in this order: a database claim (one in-flight `provider_refunds` row per order; only the caller that inserted it sends), then the provider's refund total compared with the target (design §5.6). Toss has three guards of its own (`lib/pay/ledger.ts:490-510`, `lib/pay/refunds.ts:45`, `:57-63,116-129`).
- **R6 Language is the order's language**, enforced where lots are chosen and where orders and readings are listed (design §5.11). Account deletion and the cron read every locale.
- **R7 English result screens are new compositions** under `app/(intl)/en/`, sharing only components that are already locale-neutral.
- **R8 English generation and validation are new files.** `lib/ai/validate.ts` and the Korean prompts are not edited.
- **R9 This plan supersedes R3 of the 2026-12-02 plan** (1909 deck on English screens): the English Starlog deck lands separately.
- **R10 Whether a reading was really paid for is decided by the mode of the payment behind the lot it consumed**, not only by this deploy's Toss keys (task 2.10).
- **R11 No Dodo order exists on production before the Toss-only filters of 2.11 are deployed**, and none before 2.10's verdict is.

## Stage order and deploy points

| # | Stage | Size | Needs | Production deploy |
|---|---|---|---|---|
| 0 | Guards, price seam, flags, size estimate | S | — | any time (no migration) |
| 1 | Legal drafts, launch-notify, pricing skeletons | M | 0 | after **1.9** (migration 0027 on production) |
| 2 | Provider seam, currency, locale separation (Korean unchanged) | L | 0 | after **2.15** (0028–0030 on production); no deploy of a Stage 2 commit between 2.2 and 2.15 |
| 3 | Dodo adapter, webhook, mock | L | 2; O3 for measured answers | yes (switch off); the test-mode walk 3.9 needs 2.10 and 2.11 deployed |
| 4 | Refunds, disputes, deletion, cron | L | 3 | yes (switch off) |
| 5 | Server inputs for English | M | 0 | yes |
| 6a | English prompts, validators, mocks (pure modules) | L | 0.5, 0.6 | yes (unreachable) |
| 6b | Reading routes wired to English | M | 6a, 2.6, 2.8, 2.10, 5 | yes (unreachable without an English order) |
| 7 | English checkout and account screens | M | 2, 3, 4.5 | yes |
| 8 | English reading screens and locks | L | 6b, 7 | yes |
| 9 | Review login, analytics | S | 7 | yes |
| 10 | Toss overseas (KRW) as the alternate | S | 2, 7 | yes |
| 11 | Launch gate and switch-on | M | all; owner tasks | — |
| C | Pre-launch audience (drafts now, posting with the owner) | S | — | n/a |

Stages 0, 1, 2 are **Phase 1**: they ship with everything off and change no Korean behaviour. Stage 6a and Stage 5 run beside 2–4 (different files). Stage 6b does **not**: it needs the order locale, the English order route, the locale-aware lot choice and the lot-mode verdict.

Parallel marks: tasks tagged **∥A**, **∥B**… inside one stage touch disjoint files and may be dispatched together; untagged tasks run in order.

---

## OWNER tasks (not agent work)

- [ ] **O1 Approve the notify-consent line first, then the English legal drafts** (terms, privacy, refund) with the Korean summary of differences from 1.1 (decided 2026-12-07: the notify line goes ahead of the full terms). The notify line unblocks 1.9's deploy; the full drafts unblock 1.7 and O4.
- [ ] **O2 Decide the support email** shown on English pages **[Q8]**. Blocks: 1.6 going live, O4.
- [ ] **O3 Create the Dodo Payments account (test mode).** On the production worker, yourself: `npx wrangler secret put DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_ENV` (`test_mode`), `DODO_PRODUCT_IDS` (the six test product ids as JSON), `STARLOG_INTL_PROVIDER` (`dodo`), `STARLOG_INTL_PAY` (`owner`). Create the six products in the test dashboard with tax-inclusive prices and discount codes off. **Set `STARLOG_INTL_PAY` only after the controller confirms 2.10, 2.11 and 2.15 are deployed.** Blocks: 3.1's measured answers, 3.9.
- [ ] **O4 Apply to Dodo for live payments** once the §9.2 checklist (11.1) shows every box with evidence. Refusal allows one appeal.
- [ ] **O5 Send the Toss overseas inquiry** **[Q17]**. Blocks Stage 10 going live only.
- [ ] **O6 Approve the English evaluation sample and budget** after the five-call measurement of 6.10 **[Q10]**.
- [ ] **O7 Native review.** Sales open once product names, checkout copy and refund copy are reviewed; reading-sample review runs alongside sales (decided 2026-12-07).
- [ ] **O8 Go live** (design §10 steps 5–8): clean up test-mode orders with 4.8's runbook section, remove the review login secrets, live products and webhook URL in the Dodo dashboard, the four Dodo secrets with live values, one real purchase and refund of the 3.99 product while the switch is still `owner`, then `STARLOG_INTL_PAY` = `on` and a deploy with `EN_SALES=1`.
- [ ] **O9 Tax:** ask the accountant once before selling through Dodo **[Q14]**; required before selling through Toss.
- [ ] **O10 Decide how launch-notify emails get sent** **[Q11]** and their retention **[Q6]**.
- [ ] **O11 Create the English-only social account(s)** (D13; first step of the pre-launch order decided 2026-12-07) and sign in to them in the app browser. Blocks C.2.
- [x] **O12 Say yes to each production migration** (1.9, 2.15) after seeing the backup and the list of files.
- [ ] **O13 Open decisions of design §14:** Q6, Q8, Q10, Q11, Q12, Q14, Q15, Q16, Q17.

---

## Stage 0 — Guards, price seam, flags, size estimate (S)

- [x] **0.1 Price tables and money format.** New `lib/intlPrice.ts` (`CurrencyCode`, `INTL_USD_CENTS`; no import of `lib/pay` or `lib/config`), `lib/pay/price.ts` (`Market`, `ProviderId`, `Price`, `priceFor`, `unitPrice`; server side, imports the catalog), `lib/i18n/money.ts` (`formatMoney(amount, currencyCode, locale)`), as design §3.2. `formatKrw` (`lib/i18n/intl.ts:18`) is left alone.
  - Test first: `lib/pay/price.test.ts` (six products × four `priceFor` cases; cents 399/999/799/999/1299/1999; the set is 299 cheaper than its parts; the keys of `INTL_USD_CENTS` equal the catalog's product ids; `unitPrice("newyear-2027","USD")` = 1299 and `…,"KRW"` = today's `krw`), `lib/i18n/money.test.ts` (`$3.99`, `₩2,900`).
  - Verify: one `pnpm exec vitest run` per file, then typecheck.
  - Done: nothing imports the three files yet.
- [x] **0.2 Import-direction test.** Move the unexported walker `bannedReach` (`lib/i18n/enLinks.test.tsx:274`) into `lib/i18n/testing/importWalk.ts` without changing it, import it back, then add `lib/i18n/koImports.test.ts`: `app/(ko)/**` and what it reaches never touch `app/(intl)/`, `lib/ai/prompts/intl/`, `lib/ai/*Intl.ts`.
  - Verify: `pnpm exec vitest run apps/web/lib/i18n/enLinks.test.tsx`, then `…/koImports.test.ts`.
  - Done: both pass on today's tree; a fixture import of an intl module makes the new one fail.
- [x] **0.3 English build flags.** ∥A New `lib/enFlags.ts` (no `server-only`, outside `lib/pay`, like `lib/paymentsMode.ts:3-7`): `enCommercePages()`, `enNotify()`, `enSales()` reading `NEXT_PUBLIC_EN_COMMERCE_PAGES`, `NEXT_PUBLIC_EN_NOTIFY`, `NEXT_PUBLIC_EN_SALES`. `scripts/ops/deploy.sh:29-32`: add the three names to the `unset` line and accept `EN_COMMERCE_PAGES`, `EN_NOTIFY`, `EN_SALES` arguments the way `LOCALES_PREVIEW` is accepted. Births abroad: `NEXT_PUBLIC_SAJU_ABROAD` is exported today only together with `LOCALES_PREVIEW` (`:32`); the script also exports it whenever `EN_SALES` is set, and stops with a message when `EN_SALES` is set on a build that routes no English (design §7.1).
  - Test first: `lib/enFlags.test.ts`.
  - Verify: `pnpm exec vitest run apps/web/lib/enFlags.test.ts`; the controller runs `bash -n scripts/ops/deploy.sh`.
- [x] **0.4 Server switch.** ∥B `lib/pay/mode.ts` (server only; English pages reach it through an API route, never by import): `intlPayMode(env)` (`off|owner|on` from the secret `STARLOG_INTL_PAY`, anything else `off`), `intlProvider(env)` (`dodo|toss|null` from `STARLOG_INTL_PROVIDER`), `dodoMode(env)` (`dodo_test|dodo_live|null` from the key's presence and `DODO_ENV`), `intlSalesOpen(env, owner)` per the table of design §5.3 (`owner` is the caller's `ctx.owner || isReviewer(...)`, as at `app/api/pay/orders/route.ts:40`), and `paymentsUnbacked(env, mode)` (`:61-63`) also true for `mode === "dodo_test"` in production. Existing cases untouched. The call sites are changed in 2.10.
  - Test first: new cases in `lib/pay/mode.test.ts`: unset → closed; `owner` → owner only; `on` + live → everyone; `on` + test keys in production → owner only; `paymentsUnbacked(env, "dodo_test")` true in production and false outside it, `(env, "dodo_live")` false; every existing Toss case unchanged.
  - Verify: `pnpm exec vitest run apps/web/lib/pay/mode.test.ts`, typecheck.
- [x] **0.5 (controller) Worker-size estimate first.** Build today's tree, record `node scripts/check-worker-size.mjs` output. Estimate what Stages 3, 6a and 8 add by measuring the gzip size of the Korean counterparts (`lib/ai/prompts/*.ts`, the validators, the mocks, `lib/premium/**`). Report: current gzip, remaining growth budget (350 KiB over the 5,127.65 KiB baseline, of which 287.72 was used on 2026-12-06: `scripts/worker-size-baseline.json`), estimated addition.
  - Done: the three numbers are written into the commit message of 0.6.
- [x] **0.6 Raise our own growth ceiling** (owner decision 2026-12-07: measure, then estimate + margin, the total staying within 70% of the plan limit = 7,168 KiB of 10,240). `scripts/worker-size-baseline.json`: the growth budget becomes 0.5's estimate plus a stated margin, with the reason and the date in its `source` text. If baseline + new budget would exceed 7,168 KiB, change nothing and take the numbers to the owner.
  - Test first: none (a data file); the controller runs `node scripts/check-worker-size.mjs` before and after and pastes both lines.
  - Needs: 0.5.

## Stage 1 — Legal drafts, launch-notify, pricing skeletons (M; all behind flags)

- [x] **1.1 Legal drafts (documents only).** `docs/i18n/review/en-legal-2026-12-07.md`: the notify-consent line first (so O1 can approve it alone), then English terms, privacy, refund, drafted from the Korean pages (refund is not in `docs/i18n/review/en-legal-2026-12-05.html`: draft it from the Korean `/refund` page and design §5.6). Must state: one-time payments; 7-day refund before opening; what happens when generation fails **as it really works** (the reading comes back to be opened again; refunds outside the button are handled by support); entertainment and self-reflection, no predictions; the payment provider processes payments; launch-notify: one email, the unsubscribe link, retention **[Q6]**. At the top, in Korean: every sentence whose meaning differs from the Korean policy, and why.
  - Done: one file for O1. No commit into `content/i18n/en/legal/`.
- [x] **1.2 Migration 0027 (launch-notify only).** ∥A New `migrations/0027_launch_notify.sql`: `launch_notify` as design §4.6, with `UNIQUE(email, product_id)`.
  - Test first: `lib/notify/migrations.notify.int.test.ts` with `migratedTestD1()` (`lib/db/testing/migrate.ts:11`): one row inserts; the same email and product again is rejected; the same email with another product inserts.
  - Verify: `pnpm exec vitest run apps/web/lib/notify/migrations.notify.int.test.ts`.
- [x] **1.3 Notify API and unsubscribe.** New `lib/notify/store.ts`, `app/api/notify/route.ts` (POST `{ email, productId, locale, sourcePath, consent: true }`; zod; the existing rate limiter and Turnstile helpers of `lib/api/http.ts`; a duplicate answers 200 and writes nothing; a random `unsubscribe_token`; 404 when `enNotify()` is off) and `app/api/notify/unsubscribe/route.ts` (token → `unsubscribed_at`, same answer whether or not the token exists). The email appears in no log line, no response body and no analytics event.
  - Test first: `app/api/notify/notify.int.test.ts` (off → 404; missing consent → 400; duplicate → 200 and one row; malformed email → 400; rate limit; unsubscribe sets the stamp once; unknown token → same response; with `console` spied, no call carries the email).
  - Verify: `pnpm exec vitest run apps/web/app/api/notify/notify.int.test.ts`.
  - Needs: 1.2, 0.3.
- [x] **1.3b Unsubscribe page.** New `app/(intl)/en/notify/unsubscribe/page.tsx` and its island: reads `?t=` in the browser, a short explanation and one button; only the button POSTs `{ token }` to `/api/notify/unsubscribe` (never on load: mail scanners open links); one neutral result line whether or not the token existed; no token → the button stays off and a "link is incomplete" line. `noindex`, `referrer: no-referrer`, no tab bar or footer (no Korean page, so no 한국어 link), GA gets the path without the query (`lib/analytics.ts` `gaLocation`). Works with `enNotify()` off. `lib/i18n/scope.ts`: a third list `EN_ONLY_PATHS` (English pages with no Korean page by design), always in scope. Strings in `messages/en/notify.json`.
  - Test first: `app/(intl)/en/notify/unsubscribe/unsubscribe.en.page.test.tsx` (no POST on mount; the button posts the token; neutral result; no Hangul); `lib/i18n/scope.test.ts` (the list, English page present and Korean page absent, in scope whatever the flags).
  - Verify: one command per test file. Needs: 1.3.
- [x] **1.4 Notify retention in the cron.** `lib/pay/maintenance.ts`: delete `launch_notify` rows 30 days after `notified_at` or `unsubscribed_at`, or 12 months after `created_at` (values behind one constant each; **[Q6]**). No subrequest is added (D1 only).
  - Test first: `lib/notify/retention.int.test.ts` with a fake clock; the existing maintenance tests untouched.
  - Verify: `pnpm exec vitest run apps/web/lib/notify/retention.int.test.ts`.
  - Needs: 1.2.
- [x] **1.5 English-only message files.** ∥B `lib/i18n/messages/en/{products,pricing,pay,notify,api}.json`, read directly by English modules the way `lib/sajuGrade.en.ts:6` reads `grade.json`. No Korean namespace is created. Product names follow owner decision 2 (`newyear-2027`: "Your 2027: themes to watch", `match`: "Compatibility: how you two work together", both drafts for O7). `api.json` has one line per error code of `lib/api/http.ts` that an English screen can receive, plus a default.
  - Test first: `lib/i18n/messages/en/commerce.test.ts`: no Hangul; no "beta"; no vendor names; none of the prediction words of design §6.3; every error code used by the pay and reading routes has a line.
  - Verify: `pnpm exec vitest run apps/web/lib/i18n/messages/en/commerce.test.ts`.
- [x] **1.6 `/en/pricing`, `/en/refund`, `/en/contact` skeletons and footer links.** New pages under `app/(intl)/en/{pricing,refund,contact}/page.tsx`, `notFound()` unless `enCommercePages()`. Pricing: six rows from `INTL_USD_CENTS` through `formatMoney`, a sample anchor per product (8.1 fills them), the disclaimer, the notify form (`components/notify/NotifyForm.en.tsx`, only when `enNotify()`), never a buy button; the refund summary line renders only once the refund policy has a reviewed unit (1.7). Refund and contact render through `PolicyShell`, whose `path` union (`app/(intl)/en/PolicyShell.tsx:16`) gains `/refund`; contact shows the support email only once O2 gave one. `lib/i18n/scope.ts`: a second list `EN_COMMERCE_PATHS`, included by `inScope` only when the flag is on; `EN_PATHS` is not changed. English footer: three links, only when the flag is on.
  - Test first: `app/(intl)/en/pricing/pricing.en.page.test.tsx` (flag off → 404; on → six rows, `$19.99`, no `won(`, no Hangul, no countdown/"only"/"left" words; no refund summary while the legal unit is absent); `lib/i18n/scope.test.ts` gains flag-on cases and its existing lines `:43,70` pass unchanged with the flag off; `components/i18n/LangSwitch.test.tsx` still passes.
  - Verify: one command per test file.
  - Needs: 0.1, 0.3, 1.5.
- [ ] **1.7 Publish approved legal bodies.** **Waits for O1 (full drafts).** Approved text into `content/i18n/en/legal/<policy>.json`, units marked reviewed in the i18n ledger (`app/(intl)/en/PolicyShell.tsx:8-14` renders only those); `app/(intl)/en/legal.en.test.tsx:72-78` flips from "no body" to "body present, contains the refund window and the disclaimer".
  - Verify: `pnpm exec vitest run "apps/web/app/(intl)/en/legal.en.test.tsx"`.
- [ ] **1.8 (controller) Stage-1 gate.** Default build: `node scripts/i18n/ko-html-diff.mjs` 0 of 228; `node scripts/check-client-bundle.mjs`; `node scripts/check-worker-size.mjs`; `/en/pricing` 404 (`e2e/en.spec.ts:36-38` untouched and green). Then a preview build with `EN_COMMERCE_PAGES=1 EN_NOTIFY=1`: open the three pages, submit the notify form once, read the row back from local D1, follow the unsubscribe link.
- [x] **1.9 (controller + O12) Production migration 0027.** `scripts/ops/d1-backup.sh`; show the owner the one file and wait for the yes; apply 0027 from the deploy clone; `SELECT COUNT(*)` of every existing table before and after are equal; `wrangler d1 migrations list starlog --remote` says none pending. From here Stage 0–1 commits deploy; the notify form goes live with `EN_COMMERCE_PAGES=1 EN_NOTIFY=1` once O1 approved the notify line.
  - Done: the before/after counts and the "no migrations" line are in the release note. **Stage 2's first migration commit (2.2) starts only after this**, so 0027 is never pending together with 0028.

## Stage 2 — Provider seam, currency, locale separation (L; Korean behaviour unchanged)

- [x] **2.1 Characterisation first.** Read `app/api/pay/pay.test.ts`, `refund.test.ts`, `set.test.ts`, `play.test.ts` and the tests that exercise account deletion through its route (`app/api/account/deletion.test.ts`, `app/api/pay/play.test.ts` among them; `lib/account/account.test.ts` holds none). In the commit message list which existing test covers each of: confirm → paid → lot; duplicate confirm; webhook sync; a partial cancel made in the Toss dashboard arriving by webhook (recorded only: `lib/pay/refunds.ts:288-292`); refund unused; partial set refund (both directions); **a payment under other keys is never sent to Toss** (`paidUnderOtherKeys`, `lib/pay/refunds.ts:166-171`); an orphan payment for a deleted account refunded (`app/api/pay/confirm/route.ts:32-37`); Play verify and void; account deletion with a Toss refund, with a refund failure (`REFUND_FAILED`, `lib/account/deletion.ts:110-112`) and with a Play order set aside; a reading opened on production test keys is counted like a free one (`lib/api/unlock.ts:137`, `lib/premium/unlock.ts:81`); cron: abandon after 60 minutes, reconcile `confirming`, reconcile `refunding`. Add each missing one to `app/api/pay/pay.characterisation.int.test.ts` against today's code. No production change.
  - Verify: `pnpm exec vitest run apps/web/app/api/pay/pay.characterisation.int.test.ts`.
  - Done: passes on the unchanged tree; must pass **untouched** after every later task of Stages 2–4.
- [x] **2.2 Migration 0028 (currency).** **Starts after 1.9.** New `migrations/0028_order_currency.sql` per design §5.2: `orders` gains `currency_code`, `provider`, `market`, `locale`, `provider_ref` by `ADD COLUMN` (Play rows get `provider = 'play'` from `payments.mode`); `payments` is rebuilt as `0024_play_payments.sql` does, with the wider mode CHECK and `currency_code`. Nothing references `payments` and it has no index (`0024_play_payments.sql:3-4`).
  - Test first: `lib/pay/migrations.currency.int.test.ts`: `migratedTestD1({ without: "0028_order_currency.sql" })`, seed Toss, Play and mock rows, apply 0028's SQL; every old row reads back identical plus `KRW`/`toss` (or `play`)/`kr`/`ko`; a `dodo_live` payment inserts; an unknown mode is rejected.
  - Verify: `pnpm exec vitest run apps/web/lib/pay/migrations.currency.int.test.ts`.
- [x] **2.3 Migrations 0029 (provider events) and 0030 (reading locale), files only.** ∥A `migrations/0029_provider_events.sql`: `provider_events`, `provider_refunds` (own `id`, nullable unique `refund_ref`, `basis`, status including `sending`, `needs_review`, the partial unique index on `order_id` for the three in-flight statuses), `disputes` (seven statuses), exactly as design §5.2. `migrations/0030_reading_locale.sql`: `readings.locale` default `'ko'` (the only readings table: `readings_p5` was renamed at `migrations/0003_premium_readings.sql:24`). No code reads them yet; they are created here so production gets every schema change in one apply (2.15).
  - Test first: `lib/pay/migrations.events.int.test.ts`: one row per table; duplicate `(provider, event_id)` rejected; an unknown dispute or refund status rejected; **a second in-flight refund row for the same order is rejected, a second one after the first is `succeeded` inserts**; old readings read `ko`.
  - Verify: `pnpm exec vitest run apps/web/lib/pay/migrations.events.int.test.ts`.
  - Needs: 2.2.
- [x] **2.4 Audit every `amount_krw` reader.** Open the nine files (`lib/pay/{catalog,ledgerSetContract,refunds,ledgerContract,ledger,orders,playOrders}.ts`, `app/api/pay/orders/route.ts`, `app/api/pay/refund/route.ts`) and Grep `scripts/` for `amount_krw`. There is no revenue screen on the owner desk (`app/(ko)/owner/` holds `OwnerForm`, `ReadingReportDesk`, `ReviewDesk`). For each sum or comparison across orders add `currency_code = 'KRW'` or group by it; single-order reads get nothing. Document R1 in a comment on `OrderRow.amount_krw`.
  - Test first: `lib/pay/currencyAudit.int.test.ts`: one KRW and one USD paid order seeded; every aggregate found returns the KRW figure only (if none is found, the test asserts the Grep list is empty and says so).
  - Verify: that file, then the characterisation file.
  - Needs: 2.2.
- [x] **2.5 `PaidRecord` and `markPaid`.** ∥B New `lib/pay/providers/types.ts` (design §5.1). `lib/pay/orders.ts` `markPaid` takes a `PaidRecord`; `tossPaidRecord(payment, mode)` lives in new `lib/pay/providers/toss.ts`. Play's paid path is not edited.
  - Test first: `lib/pay/providers/toss.test.ts` (the converter: amount, `KRW`, mode, approved time).
  - Verify: that file, the characterisation file, `pnpm exec vitest run apps/web/app/api/pay/play.test.ts`, typecheck.
- [x] **2.6 `CancelRecord` and `applyCancel`.** `lib/pay/refunds.ts:83` `applyCancel` takes a provider-neutral `CancelRecord`; Toss converts from `TossPayment` (`canceledOf`), Play's `voidedAsCancel` (`lib/pay/playOrders.ts:295-297`) returns a `CancelRecord`. No behaviour change.
  - Test first: cases in `lib/pay/providers/toss.test.ts` (whole cancel, partial cancel at the target, partial short of it).
  - Verify: that file, the characterisation file, `play.test.ts`, `refund.test.ts`.
  - Needs: 2.5.
- [x] **2.7 Orders route takes a locale.** `app/api/pay/orders/route.ts` POST: optional `locale` (allow-list from `routedLocales()`); `market`; for `intl`: `intlSalesOpen(env, ctx.owner || isReviewer(...))` (the expression already on `:40`) or `NOT_AVAILABLE`, `priceFor` `null` → `PAY_UNAVAILABLE`; the row stores currency, provider, market, locale; `return_to` must carry the locale's prefix. A Korean body (no `locale`) writes the same row as before plus the defaults. No checkout session yet (3.5).
  - Test first: `app/api/pay/orders.intl.int.test.ts`: Korean body unchanged; `en` with the switch unset → `NOT_AVAILABLE`; `owner` without the owner pass and not the reviewer → `NOT_AVAILABLE`; `owner` with the pass → 399 `USD` `dodo` `intl` `en`; `owner` as the review account → the same; `on` + test keys in production as an ordinary account → `NOT_AVAILABLE`; `en` with a Korean `return_to` → 400; the set → 1999.
  - Verify: that file, the characterisation file.
  - Needs: 0.1, 0.4, 2.2.
- [x] **2.8 Refund maths by currency.** `lib/pay/catalog.ts:94-97` `refundAmount(price, kept, refunded, unit = krwUnit)` (its limitation note, `:90-92`, now names both price tables); the three callers read the order's `currency_code` and pass `unitPrice`: `lib/pay/ledger.ts:487` (the lock), `:556-562` (`refundTarget`, whose parameter gains `currency_code`), `:659` (the amount shown; its SQL selects `o.currency_code`).
  - Test first: `lib/pay/refundAmount.intl.int.test.ts`: the four rows of design §3.3 in cents through each of the three call sites; the same four in KRW equal today's numbers.
  - Verify: that file, `pnpm exec vitest run apps/web/app/api/pay/set.test.ts`, the characterisation file.
  - Needs: 2.2.
- [x] **2.9 Lots, orders and entitlements by locale.** `lib/pay/ledger.ts:259-281` `reserveUnlock` takes `locale` (default `"ko"`) and adds: a lot with an order is chosen only when that order's `locale` matches; a lot without an order (the signup gift) only for `ko`. `orderHistory` (`lib/pay/orders.ts:314`) and `entitlements` (`lib/pay/ledger.ts:626`) take `locale: "ko" | "en" | "all"` (default `"ko"`); every Korean caller passes nothing. **Account deletion passes `"all"`** at `lib/account/deletion.ts:85`; the cron reads all.
  - Test first: `lib/pay/localeSeparation.int.test.ts`: one account with a KRW tarot order and a USD tarot order; a Korean request spends the Korean lot and never the English one, and the reverse; with only the English lot a Korean request gets `NO_CREDIT`; Korean `orderHistory` and `entitlements` do not list the USD order; English ones list only it; `"all"` lists both; **deleting the account refunds both** (an English-only account is refunded too, not erased unrefunded).
  - Verify: that file, `pnpm exec vitest run apps/web/lib/pay/ledger.test.ts`, the characterisation file.
  - Needs: 2.2.
- [x] **2.10 The paid verdict follows the lot's payment mode (R10).** `reserveUnlock` returns the consumed lot's `payments.mode` (null for a lot without a payment). Verdict everywhere: `paymentsUnbacked(env) || paymentsUnbacked(env, lotMode)`; the left half is today's expression, so Korean results are identical. Sites: `lib/api/unlock.ts:137` (after the reservation it already makes); `lib/premium/unlock.ts:81` keeps today's check where it is and adds the lot-mode check after the reservation at `:107`, releasing that reservation when the free limits refuse; `lib/premium/routes.ts:87` (`unusedBuyer`, `lib/premium/unlock.ts:197`, also returns the unused purchase's mode); the reading routes sign `chapter.ctx.paid` from this verdict. `app/api/followup/route.ts:62` is left as it is: only tokens signed before that rule reach it (`:58-61`), and no English token can be one; a test pins that.
  - Test first: `lib/pay/unbackedByLot.int.test.ts`: **Toss live keys + a `dodo_test` lot → treated as free and the free daily cap applies** (standard reading, premium reading, buyer preview); the cap refusing a premium opening leaves the lot unspent and unreserved; Toss live + a Toss live lot → paid, as today; a follow-up on a reading opened with a `dodo_test` lot is booked like a free one; a token carrying `paid` never takes the `:62` fallback. The characterisation file untouched.
  - Verify: that file, the characterisation file, `pnpm exec vitest run apps/web/app/api/premium-draw.test.ts`.
  - Needs: 0.4, 2.2, 2.9. **Required before 3.9.**
- [x] **2.11 Toss-only filters before any Dodo order exists (R11).** Today the cron sends every `confirming` order to Toss (`lib/pay/maintenance.ts:266-278`, and the refund query after it), deletion sends every non-Play in-flight order to Toss (`lib/account/deletion.ts:73-80`), and the order GET reconciles every non-Play order with Toss (`app/api/pay/orders/route.ts:96-99`). Add `provider = 'toss'` to those four queries/branches. A non-Toss, non-Play order is left alone here (4.5 and 4.6 give it its own path).
  - Test first: `lib/pay/tossOnly.int.test.ts` with a Toss client that fails the test when called: a `dodo` order in `confirming`, in `refunding`, and under a deleting account never reaches it; the Toss and Play cases of the characterisation file untouched.
  - Verify: that file, the characterisation file.
  - Needs: 2.2. **Required before 3.9.**
- [x] **2.12 Mode list and provider registry.** New `lib/pay/providers/index.ts` (`providerFor(order, env)`). `lib/pay/ledger.ts:276`: `p.mode IN (?, 'play')` becomes a bound list from `backedModes(env)` = the Toss mode, `'play'`, the Dodo mode when configured. `lib/pay/mode.ts:35` `PayProvider` gains `"dodo"`.
  - Test first: cases in `lib/pay/ledger.test.ts`: Dodo unconfigured → a `dodo_live` payment does not unlock; configured live → it does; a `dodo_test` payment never unlocks under `dodo_live`; under `dodo_test` it unlocks and 2.10 books it as free.
  - Verify: that file, the characterisation file.
  - Needs: 2.10.
- [x] **2.13 Locale through the two account routes.** `GET /api/pay/orders` (the order history: `app/api/pay/orders/route.ts:117`) and `GET /api/me` (`app/api/me/route.ts:75-81,111`: unused lots, readings being opened, `paymentRecords`) take a `locale` query, default `ko`. For an English request `/api/me` also returns `otherLocaleRecords: true` when orders exist in another locale. Korean responses are byte-identical.
  - Test first: `app/api/me/me.locale.int.test.ts`, `app/api/pay/orders.history.int.test.ts`: an account with both; `ko` and no query list only Korean; `en` lists only English and sets `otherLocaleRecords`; an English-only account asked as `ko` shows no payment records.
  - Verify: one command per file, then `pnpm exec vitest run apps/web/app/api/account/deletion.test.ts`.
  - Needs: 2.9.
- [ ] **2.14 (controller) Stage gate.** Local D1: apply 0028–0030 to a copy of production data (`scripts/ops/d1-backup.sh` first), row counts equal. **Run the previous production build against the migrated copy**: a mock Korean purchase and refund by hand in the browser (launch config `starlog-web`), Korean `/me` unchanged — the new columns must not break the code that is live while the migration lands. Then the same with the new build. `node scripts/i18n/ko-html-diff.mjs` 0 changed. `node scripts/check-worker-size.mjs`.
- [x] **2.15 (controller + O12) Production migrations 0028–0030.** Backup; show the owner the three files and wait for the yes; apply from the deploy clone; per-table row counts before and after are equal (`payments` is rebuilt: compare `COUNT(*)` and `SUM(amount_krw)`); `migrations list --remote` says none pending. Then deploy with everything off and walk the Korean purchase page read-only.
  - Done: counts and the "no migrations" line in the release note. From here every later stage deploys without another migration.

## Stage 3 — Dodo adapter in test mode (L)

- [x] **3.1 Close the "확인 필요" list (design §5.10).** Read the current pages (context7, or docs.dodopayments.com) and, where O3 is done, measure in test mode. Write `docs/ops/dodo-integration-notes.md`, each answer with the page URL or the request/response observed (secrets and emails removed): the nine items of §5.10, plus the original text for the seven dispute events and the two refund events and what `challenged` and `expired` mean. Items **1** (required fields), **4** (which field is the pre-tax USD amount; tax-inclusive price; discount codes and adaptive currency off) and **5** (refund API: idempotency key, partial amount field, how to list a payment's refunds, **whether a just-sent pending refund shows in that list**) **block** 3.3, 3.4 and 4.2: if one is still unknown, those tasks stop and the question goes to the owner (who can ask Dodo support).
  - Done: every item "confirmed (URL or observation)" or "still unknown — blocks task N".
- [x] **3.2 Signature verification.** ∥A New `lib/pay/providers/dodoSignature.ts`: `verifyDodoWebhook(rawBody, headers, secret, now)` with WebCrypto per https://docs.dodopayments.com/developer-resources/webhooks (signed content `{id}.{timestamp}.{body}`, strip `whsec_`, base64 key, HMAC-SHA256, any space-separated `v1,<sig>` matches, constant-time compare, 5-minute tolerance).
  - Test first: `lib/pay/providers/dodoSignature.test.ts`, secret generated in the test: valid; wrong secret; one byte changed; second of two signatures valid; timestamp 6 minutes old; missing header; no `v1,` prefix.
  - Verify: `pnpm exec vitest run apps/web/lib/pay/providers/dodoSignature.test.ts`.
- [x] **3.3 Dodo client.** ∥B New `lib/pay/providers/dodoClient.ts`: `createDodoClient(apiKey, env, fetchImpl)` with `createCheckout`, `getPayment`, `listRefunds(paymentId)`, `createRefund` (sending the claim row's id as the idempotency key if 3.1 found one), `getDispute`; host from `DODO_ENV`; bearer auth; timeouts like `createTossClient`.
  - Test first: `lib/pay/providers/dodoClient.test.ts` with a fake `fetch`: `POST /checkouts` body (`product_cart`, `return_url`, `cancel_url`, `metadata.order_id`, `billing_currency: "USD"`, no name or email), host switch, error mapping, timeout.
  - Verify: that file. Needs: 3.1 items 1, 5.
- [x] **3.4 Dodo adapter and mock.** New `lib/pay/providers/dodo.ts` implementing `PaymentProvider` (`fetchPaid`, `refunded`, `refund`) and `lib/pay/providers/dodoMock.ts` (deterministic; only with `STARLOG_PAY=mock`, which production refuses: `lib/pay/mode.ts:47-51,76`). Registered in `providers/index.ts`.
  - Test first: `lib/pay/providers/dodo.test.ts`: missing product id → config error; paid 399 USD → record with `dodo_test` under `test_mode`; pending and failed states; `refunded` sums succeeded and in-flight refunds.
  - Verify: that file. Needs: 3.3, 2.12.
- [x] **3.5 Checkout session on order creation.** `app/api/pay/orders/route.ts` POST: for a Dodo order, right after the insert, create the session, store its id in `orders.provider_ref`, answer `{ orderId, redirectUrl }`; if the session fails, close the order `failed` and answer `PAY_FAILED`. Return URL `/en/pay/success?order=<id>`, cancel `/en/pay/fail?order=<id>`. The GET `app/api/pay/checkout/route.ts` is not edited (it has no order: `:20,29`).
  - Test first: cases in `app/api/pay/orders.intl.int.test.ts`: USD order → redirect URL from the mock and `provider_ref` set; session error → order `failed`, no redirect; Korean order → today's response exactly.
  - Verify: that file, the characterisation file. Needs: 2.7, 3.4.
- [x] **3.6 Paying an order.** New `lib/pay/dodoOrders.ts` `settleDodoOrder(db, provider, order, paymentRef, now)`: claim `created|failed → confirming` (a late payment for a closed order is accepted, as Play does: `lib/pay/playOrders.ts:209`), `fetchPaid`, then: paid and amount and currency equal → `markPaid`; **paid but different (B13) → no lot; insert a `provider_refunds` row with the Dodo payment id, the amount and currency actually paid and `basis = 'payment'`; order `refunding` with `fail_code = 'AMOUNT_MISMATCH'`; ops alert** (4.2 sends it; `refundTarget` is not used: it is computed from the order, `lib/pay/ledger.ts:556-562`); paid for a deleted account → the same `basis = 'payment'` row (as `refundOrphan`); failed → `failed`; pending → stays.
  - Test first: `lib/pay/dodoOrders.int.test.ts`: each branch above; the mismatch row carries what was paid (e.g. order 399 USD, paid 450 USD → row amount 450; paid in EUR → row currency EUR), not the order's figures; two concurrent calls → one payment; the paid order unlocks an English lot and not a Korean request (2.9).
  - Verify: that file. Needs: 3.4, 2.5, 2.9, 2.3.
- [x] **3.7 Confirm route and webhook.** New `app/api/pay/dodo/confirm/route.ts` (the order's owner; `settleDodoOrder`) and `app/api/pay/dodo/webhook/route.ts`: `request.text()`; verify (401); insert-or-find `(dodo, webhook-id)` in `provider_events` with `type`, `payment_ref`, `object_id`; **200 without work only when `handled_at` is set**; `payment.succeeded`/`payment.failed` → `settleDodoOrder`; refund and dispute events are recorded and left unhandled for Stage 4; set `handled_at` after the handler returns. `WEBHOOK_LIMITER`.
  - Test first: `app/api/pay/dodo/dodo.int.test.ts`: bad signature → 401, no row; valid paid event → paid once; the same event again → 200, no second payment; an event whose first handling threw → handled on redelivery; confirm and webhook racing → one payment; unknown order → 200.
  - Verify: that file. Needs: 3.2, 3.6.
- [x] **3.8 Config checks.** `lib/pay/mode.ts` `payConfigProblems` (`:75`): switch `on` without a Dodo key; `on` with `DODO_ENV=test_mode` in production; any of six product ids missing; switch not `off` with no provider. By name only, never a value.
  - Test first: new cases in `lib/pay/mode.test.ts`, one per problem; the Toss cases unchanged.
  - Verify: `pnpm exec vitest run apps/web/lib/pay/mode.test.ts`.
- [ ] **3.9 (controller) Test-mode walk on production, owner device and review account only. Waits for O3; 2.10, 2.11 and 2.15 deployed.** With `STARLOG_INTL_PAY=owner` and test keys: a browser without the owner pass and not the reviewer cannot create an English order (POST the orders API directly: `NOT_AVAILABLE`); with the pass, order → Dodo test checkout → success → the lot; replay the webhook from the dashboard → one payment; `SELECT mode FROM payments` shows `dodo_test`; **opening a reading with that lot is counted against the free daily budget** (read the counter before and after); Korean purchase page unchanged; the next cron run leaves the Dodo order alone. No refund is attempted before Stage 4 is deployed. Record what 3.1 left unknown. Never paste keys or the buyer email into notes.

## Stage 4 — Refunds, disputes, deletion, cron (L)

- [x] **4.1 Refund through the provider (Toss unchanged).** `lib/pay/refunds.ts` `refundUnusedOrder` and `app/api/pay/refund/route.ts` pick the provider from the order; the Toss branch is today's code moved behind `providers/toss.ts` `refund`/`refunded`. A Dodo order answers `PAY_UNAVAILABLE` until 4.2.
  - Test first: `lib/pay/providers/registry.int.test.ts`: a Toss order's refund reaches the Toss client with today's `cancelKey` and amount; a Dodo order's refund never reaches it; a payment under other Toss keys still goes to the operator (`paidUnderOtherKeys`).
  - Verify: that file, then the characterisation file, `refund.test.ts`, `set.test.ts`, `play.test.ts`, one command each.
- [x] **4.2 Dodo refund: claim, look, then send (R5).** New `lib/pay/dodoRefunds.ts` implementing the eight rules of design §5.6 on top of `provider.refunded` and `provider.refund`. The claim is the insert of a `sending` row (2.3's partial unique index makes a second one fail); only the caller whose insert succeeded goes on; the target comes from the row's `basis` (`order` → `refundTarget`, `payment` → the whole of what was paid). Wire 3.6's mismatch and orphan rows to it.
  - Test first: `lib/pay/dodoRefunds.int.test.ts`: **two simultaneous calls send once** (the provider mock counts sends); nothing refunded → sends the amount, row `pending` with the refund id; total equal to the target already at the provider → sends nothing, claim row removed, ledger applied when all succeeded; one in flight at the provider → sends nothing; total above the target → nothing sent, alert; look-up fails → nothing sent, claim row removed; **the answer to a send is lost → the row stays `sending`, the next run looks and adopts the refund it finds, and sends nothing; if none is found it alerts and still sends nothing**; a retry after a successful 700-cent partial refund sends no second 700; `PARTIAL_REFUND_NOT_ALLOWED`, insufficient balance → `refunding` + alert (retried every run, the alert at most once a day per refund row); `REFUND_WINDOW_EXPIRED` (no retry lifts it; docs/ops/dodo-api-notes.md F17) → the row `failed` with `needs_review = 1`, held for the operator, never sent again; a `basis = 'payment'` row refunds the paid amount in the paid currency; USD single 399; set 700 / 1000.
  - Verify: that file. Needs: 4.1, 3.1 item 5 (blocker).
- [x] **4.3 Refund events and provider-made refunds.** The webhook handles `refund.succeeded` (update `provider_refunds`, apply through 4.2's rules: whole → `refunded`; our own partial of a set → back to `paid` with the cancelled total) and `refund.failed` (lots restored, order back to `paid`, alert). A refund id we never sent is recorded with `origin = 'provider'`: **whole → applied as refunded; partial → not applied: `needs_review = 1`, the order's unused lots locked (the dispute lock of 4.4), alert; the owner decides** (design §5.6; Toss too only records a dashboard partial, `lib/pay/refunds.ts:288-292`).
  - Test first: `lib/pay/dodoRefundEvents.int.test.ts`: succeeded whole; succeeded partial of a set that we sent; failed; a dashboard whole refund we did not send → `refunded`, unused lots gone; **a dashboard partial refund → `needs_review`, lots locked and not revoked, order still `paid`, opened readings readable**; the same event twice.
  - Verify: that file. Needs: 4.2, 4.4 (the lock), 3.7.
- [x] **4.4 Disputes.** New `lib/pay/disputes.ts` (the lot lock and unlock used here and by 4.3); the webhook maps all seven events per the table of design §5.7 (`opened` locks unused lots and alerts with the 10-day deadline; `won`/`cancelled` unlock; `lost`/`accepted` ledger as refunded, delivered readings kept; `challenged` status only; `expired` keeps the lock and alerts until 3.1 settles its meaning). A user with an open, lost or accepted dispute cannot create an order **[Q15]** (one check in the orders route, behind a constant; the owner clears it in D1 per the runbook).
  - Test first: `lib/pay/disputes.int.test.ts`: each of seven events; replay safety; a locked lot is not chosen by `reserveUnlock` and not refundable by the button; the new-order block; readings still readable.
  - Verify: that file. Needs: 3.7.
- [x] **4.5 Account deletion.** `lib/account/deletion.ts`: a Dodo branch **before** the other-keys check (`:104`), and `IN_FLIGHT` (`:46-48`) no longer excludes Dodo modes. In flight (a `sending`/`pending`/`review` row) → `PENDING`; balance short or window expired → `setAsideForOperator` and the deletion completes (Play's rule, `:98-101`); any other failure → `REFUND_FAILED` (Toss's rule, `:110-112`). Unused orders are read with `"all"` (2.9).
  - Test first: `lib/account/deletion.intl.int.test.ts`: unused USD order refunded; refund in flight → `PENDING`; balance short → set aside, deletion completes; an account with a Korean and an English unused order → both refunded; an English-only account → refunded. `app/api/account/deletion.test.ts` and the characterisation file untouched.
  - Verify: one command per file. Needs: 4.2.
- [x] **4.6 Cron: the Dodo steps and their budget.** `lib/pay/maintenance.ts`. The run already counts 46 of the Worker's 50 subrequests (Toss 30 + Play 16, `:25-41`), so Dodo gets no budget of its own: **Dodo calls draw on the same `room()` counter as Toss, capped at `DODO_CALLS_PER_RUN = 8`** (Toss keeps all 30 when there is no Dodo work; the total stays 46; update the comment at `:36-41`). The abandon query (`:164-172`) keeps 60 minutes for non-Dodo orders and uses 25 hours for Dodo. Steps, in this order, each stopping when the cap or `TOSS_DEADLINE_MS` is reached: Dodo `confirming` → `settleDodoOrder` (1 call each); Dodo `refunding` and stale `sending` rows → 4.2 (up to 2 each); unhandled `provider_events` → handle again; disputes open 8 days → alert again (no call); `provider_events` older than 90 days → delete (no call). `disputes` and `provider_refunds` join `purgeStatements` (`:84-99`). The order GET (`app/api/pay/orders/route.ts:96-99`) reconciles a Dodo order through `settleDodoOrder`.
  - Test first: `lib/pay/maintenance.intl.int.test.ts` with a fake clock and counting clients: one case per step; a Dodo `created` order of 2 hours is not abandoned, one of 26 hours is; **with 20 Dodo orders waiting, at most 8 Dodo calls are made and Toss + Dodo calls together never exceed 30**; with no Dodo work the Toss count equals today's; a Dodo order is never sent to the Toss client; purge removes a deleted account's dispute and refund rows after the record period and not before.
  - Verify: that file, the characterisation file. Needs: 4.2, 4.3, 4.4.
- [x] **4.7 Dispute evidence.** `lib/pay/disputeEvidence.ts` (`evidenceFor(db, orderId)`: paid, generated, opened and consent times, read-only) and a thin `scripts/ops/dispute-evidence.mjs <orderId>`.
  - Test first: `lib/pay/disputeEvidence.int.test.ts` on a seeded DB.
  - Verify: that file.
- [x] **4.8 Runbook.** `docs/runbook-payments.md`, new section for Dodo: the secrets and how to set them; product ids; webhook URL; **test → live cleanup** mirroring section 5 (`:66-73`: refund or revoke every `dodo_test` order before the live keys go in, the three SQL checks, remove the review login); manual refund when the balance is short or past 30 days; **a partial refund made in the Dodo dashboard**: how to find the `needs_review` row, and the two outcomes written out as SQL in the style of `:118` (keep the reading: unlock the lots and clear the flag; take it back: revoke the unused lots and clear the flag); a `sending` row that never resolved (look in the dashboard, then mark it); finding an order from a Dodo receipt (`SELECT order_id FROM payments WHERE payment_key = '<payment_id>'`); dispute evidence and the 10-day deadline; clearing a disputed account; never change a USD single price while a set is inside its refund window (as `:142` says for KRW); what to do on an account hold.
  - Done: the controller walks the cleanup SQL and both partial-refund outcomes on a local copy with seeded rows and pastes the output into the commit message. Walked 2026-12-17 on an in-memory SQLite built from the 31 migrations (not wrangler's local D1): `docs/ops/runbook-4.8-walk-2026-12-17.md` (.py, .out.txt).

## Stage 5 — Server inputs for English (M; beside Stages 2–4)

- [x] **5.1 English input schemas.** ∥A New `lib/api/inputsIntl.ts`: `BirthBodyIntl`, the English twin of `BirthBody` (`lib/api/inputs.ts:84`), validating `placeId` with `findAnyPlace` (`lib/birthPlacesIntl.ts:66`) and carrying the English name and question limits (values stated in the commit). New `lib/premium/inputsIntl.ts`: `MatchBodyIntl` (both people), `NewYearBodyIntl`, their reading bodies, and the match-chapter body, each the twin of `lib/premium/inputs.ts:22-34` and `app/api/premium/match/chapter/route.ts:30` with `BirthBodyIntl` in place of `BirthBody`. The Korean schemas are not edited; routes and adapters load these files lazily in their English branch (6.12a wires `teaserBody`, `lib/premium/adapters.ts:90,140`).
  - Test first: `lib/api/inputsIntl.test.ts`, `lib/premium/inputsIntl.test.ts`: a Singapore id → ok for birth, for each person of a match, for new year and for the chapter body; a Korean id → ok; unknown id → rejected; over-long name → rejected; the Korean `MatchBody` still rejects the Singapore id (unchanged).
  - Verify: one command per file.
- [x] **5.2 Charts abroad on the server.** `lib/sajuForm.ts:234` `checkSajuForm(form, today, toInput = toSajuInput)`; the six **calculation** call sites pass `toSajuInputIntl` (`lib/birthPlacesIntl.ts`) when the request locale is English: `lib/api/sajuRequest.ts:28,38`, `lib/premium/adapters.ts:46`, `lib/premium/followup.ts:111,112,124`. (The four validation schemas are 5.1's; both layers must change, or a birth abroad is refused with 400 before any calculation.) Korean calls pass nothing. Update the comment at `lib/birthPlacesIntl.ts:16-19`.
  - Test first: `lib/sajuForm.intl.test.ts`: a Singapore birth through each of the six paths returns a chart (not the `NaN` rejection of `lib/sajuForm.ts:178-179`); the same form on the Korean path is rejected as today; Korean forms give identical charts.
  - Verify: that file, then the existing `lib/sajuForm.test.ts`. Needs: 5.1.
- [x] **5.3 English crisis check.** ∥B New `lib/api/crisisIntl.ts`: `crisisCheckIntl(route, locale, ...texts)` and `crisisResponseIntl(locale, ...texts)` with `crisisTierIntl` (`lib/i18n/crisis.ts:195`) and `isCrisisAnyLanguage` (`:19`), the **same tier rule** as `crisisCheck` (`lib/api/http.ts:387-404`): `passive` → `{ refusal: null, care: true }`; `active`/`urgent` → refusal with the care flag, `urgent` with the emergency lines first. `crisisCheck` and its five Korean call sites (`lib/api/tarotRequest.ts:35`, `lib/premium/routes.ts:81,133`, `app/api/followup/route.ts:40`, `lib/api/http.ts:408` `crisisResponse` for chips) are not edited; Stage 6b uses the English twins at all five. Fix the stale comment at `lib/i18n/crisis.ts:7`.
  - Test first: `lib/api/crisisIntl.test.ts`: English, Malay and Chinese phrases from the existing lists at each tier; passive continues with care; a neutral sentence → none; the chips form returns the refusal alone.
  - Verify: that file.

## Stage 6a — English prompts, validators, mocks (L; pure modules, beside Stages 2–4)

Order follows D1: tarot, saju, new year, compatibility, deep tarot, follow-up. Nothing here is imported by a route yet. 0.6 must be done before the first prompt file is committed.

- [x] **6.1 Rule inventory.** Read `lib/ai/validate.ts` and the saju and premium validators; write `docs/ops/en-validator-parity.md`: every Korean rule with an id, one line each, marked "ported as …" or "not applicable because …". Must include card-image fact fidelity (factIds), undrawn card names, card misdescription, bracketed Han characters for stems and branches, code-owned titles, length ranges.
  - Done: the table. Its check is 6.3: `lib/ai/validatorParity.test.ts` reads the table and fails when a "ported" id has no test case named after it.
- [x] **6.2 English core, style, lengths.** ∥A New `lib/ai/prompts/intl/{style,core,lengths}.ts` from `content/i18n/style/en.md`, with the English care block and the no-prediction rule in words the model can follow (conditions and things to try, never events).
  - Test first: `lib/ai/prompts/intl/core.test.ts` (no Hangul outside brackets; no vendor or model names; contains the no-prediction, no-score and care blocks).
  - Verify: that file.
- [x] **6.3 English validators and schemas.** ∥B New `lib/ai/schemasIntl.ts`, `validateIntl.ts`, `validateSajuIntl.ts`, `validatePremiumIntl.ts` using `PROFILES.en` (`lib/ai/locale/index.ts:37-41`): every "ported" line of 6.1, plus no Hangul, `tells.ts`, `safety.ts`, score patterns, and the **no-prediction rule** of design §6.3 (event certainty, guarantees, prophecy words, dated events; conditions and suggestions allowed). `lib/ai/validate.ts` is not edited.
  - Test first: one test file per validator: a passing fixture, and one failing and one passing example **per rule**, each case named with the rule id of 6.1, including each no-prediction pattern; then `lib/ai/validatorParity.test.ts`.
  - Verify: one command per file. Needs: 6.1.
- [x] **6.4 Tarot and saju prompts and generator.** New `prompts/intl/tarot.ts`, `prompts/intl/saju.ts`, `lib/ai/generateIntl.ts`, with mock outputs in `lib/ai/mockIntl.ts`.
  - Test first: `lib/ai/generateIntl.test.ts` (mock provider): outputs validate; the prompt carries the facts the Korean one does (card positions; pillars); the prompt never says "today" (design §7.1).
  - Verify: that file. Needs: 6.2, 6.3.
- [x] **6.5 New-year reading, designed anew** (owner decision 2). New `prompts/intl/newyear.ts`: per month one theme to watch and one thing to try, from the same computed facts; no event statements, no good/bad months, no dates. Structure check in `validatePremiumIntl.ts` (every month section has a theme and a step). Parts follow `lib/premium/run.ts:23` `PART_COUNTS`.
  - Test first: `lib/ai/newyearIntl.test.ts`: the mock passes; "In March you will meet…" fails; a month without a step fails.
  - Verify: that file. Needs: 6.3.
- [x] **6.6 Compatibility reading, designed anew** (owner decision 2). New `prompts/intl/match.ts`: where the two tend to clash and how to treat each other, as themes for the year; no verdicts, no outcome statements.
  - Test first: `lib/ai/matchIntl.test.ts`: the mock passes; "You two will break up…" fails; a section without a "how to treat each other" step fails.
  - Verify: that file. Needs: 6.3.
- [x] **6.7 Deep tarot and follow-up prompts.** New `prompts/intl/{deepTarot,followup}.ts`; `lib/ai/generatePremiumIntl.ts` ties 6.5–6.7 together; `lib/ai/mockPremiumIntl.ts`.
  - Test first: `lib/ai/generatePremiumIntl.test.ts`: every part of every product validates with the mock; a follow-up answer with a prediction fails.
  - Verify: that file. Needs: 6.5, 6.6.
- [x] **6.8 Golden inputs.** `content/eval/intl/golden.en.json`: three inputs per product, invented birth data, no real people; every saju-based product has one Singapore birth.
  - Test first: `lib/ai/goldenIntl.test.ts`: every input parses with 5.1's schemas; every mock output for it validates.
  - Verify: that file. Needs: 5.1, 6.7.

## Stage 6b — Reading routes wired to English (M)

- [x] **6.9 Readings by locale.** `lib/readings/store.ts` (the column exists since 2.3 and 2.15): write `locale`; `listReadings` (`:128-144`) and the single read take a locale and filter (Korean callers get `ko`).
  - Test first: `lib/readings/store.locale.int.test.ts`: old rows read `ko`; an `en` reading round-trips; the Korean list does not show it; opening it by id from the other locale → not found.
  - Verify: that file, then the existing store tests.
- [ ] **6.10 Evaluation with a cost gate (controller + O6).** `scripts/` wrapper around `apps/web/lib/ai/intlSmoke.eval.ts` (never in the default suite; hard stops `INTL_MAX_CALLS`, `INTL_MAX_TOKENS`; usage logged per call; outputs to `content/eval/intl/runs/`). Steps: (1) state `calls × tokens per call = total` (premium readings are several calls each: `PART_COUNTS`); (2) five real calls only after the owner OKs those five; (3) report measured tokens and cost per product and the projection for the sample of design §6.5 **[Q10]**; (4) **no full run without O6**; (5) judge against the pass criteria of §6.5: validator pass rate ≥ 90% first try and 100% with retry, zero no-prediction violations by rule and by a human read of every output, English median cost ≤ 1.3 × Korean per product.
  - Test first: `lib/ai/intlSmoke.guard.test.ts` (the default suite): the eval refuses to start without `INTL_MAX_CALLS`, and stops at the cap with a mock provider.
  - Done: the report is with the owner; a product that fails is not sold; a cost that does not fit the price is raised as a pricing question, never fixed by lowering quality.
- [x] **6.11 Tarot and saju routes.** `app/api/tarot/reading/route.ts`, `app/api/saju/reading/route.ts`: `locale` in the body; English branch: 5.1's schema, `crisisCheckIntl` / `crisisResponseIntl`, `reserveUnlock(…, locale)` and 2.10's verdict, `await import("@/lib/ai/generateIntl")`, stored with `locale`.
  - Test first: `app/api/tarot/reading.intl.int.test.ts`, `app/api/saju/reading.intl.int.test.ts` (mock): English order → English reading that validates; only a Korean lot + `locale: "en"` → `NO_CREDIT`; a Singapore birth generates; active crisis text (in a question and in chips) → care response, lot unspent; passive → reading with care; a `dodo_test` lot under Toss live keys → counted as free; `app/api/streaming.test.ts` untouched.
  - Verify: one command per file. Needs: 6.4, 6.9, 2.7, 2.9, 2.10, 5.1–5.3.
- [x] **6.12a Premium teasers.** `lib/premium/routes.ts` (`:81`) and `adapters.ts`: by request locale, `teaserBody` from `lib/premium/inputsIntl.ts` (5.1), `crisisCheckIntl`, the adapter context through 5.2, a lazy import of `generatePremiumIntl`.
  - Test first: `app/api/premium/premium.teaser.intl.int.test.ts`: three products; a Singapore birth for each person of a match and for new year; crisis text refused; a Korean body on the Korean path unchanged.
  - Verify: that file, then `pnpm exec vitest run apps/web/app/api/premium-draw.test.ts`. Needs: 6.7, 6.11.
- [x] **6.12b Premium readings, parts and resume.** `lib/premium/routes.ts` (`:133`), `run.ts`, `lib/premium/unlock.ts`: English reading bodies, `reserveUnlock(…, locale)`, all parts, resume of a multi-part reading keeps its locale; the match-chapter route (`app/api/premium/match/chapter/route.ts:30`) takes the English chapter body.
  - Test first: `app/api/premium/premium.reading.intl.int.test.ts`: three products × (all parts, resume after a dropped part, Singapore birth); a resume token of one locale presented with the other → refused; the match chapter with a Singapore partner.
  - Verify: that file. Needs: 6.12a.
- [x] **6.12c Premium lots: the set and the wrong locale.** No new production code expected; this task is the test that 2.9, 2.10 and 6.12b hold together.
  - Test first: `app/api/premium/premium.lots.intl.int.test.ts`: the English set's two lots open both products; a Korean lot never opens an English premium reading and the reverse; a `dodo_test` set under Toss live keys is counted as free for both; the cap refusing leaves both lots unspent.
  - Verify: that file. Needs: 6.12b.
- [x] **6.13 Follow-up.** `app/api/followup/route.ts` (`:40`): the stored reading's locale picks the generator and the crisis check; `paid` comes signed in the chapter (2.10).
  - Test first: `app/api/followup/followup.intl.int.test.ts`: an English reading gets an English answer that validates; crisis text refused; a follow-up on a free-counted reading is booked as free.
  - Verify: that file. Needs: 6.12b.
- [ ] **6.14 (controller) Size and direction.** `node scripts/check-worker-size.mjs` against the ceiling set in 0.6 (if it fails, stop and report: the estimate was wrong; the owner decides again); `pnpm exec vitest run apps/web/lib/i18n/koImports.test.ts`.

## Stage 7 — English checkout and account screens (M)

- [x] **7.1 Checkout page.** New `app/(intl)/en/pay/checkout/page.tsx` + `EnCheckoutView.tsx`, `notFound()` unless `enCommercePages()`. The page cannot ask `lib/pay/mode.ts` itself (the import ban), so the client view asks `GET /api/pay/intl/status` → `{ open }` (new route; `intlSalesOpen` with the caller's owner pass or reviewer session). Closed → no pay button: "Not on sale yet" and the notify form. The real gate is the orders API (`NOT_AVAILABLE`). Sign-in required to pay. Open: product, price from `INTL_USD_CENTS`, "One-time payment. Not a subscription.", the refund summary, the disclaimer, links to terms and refund, the consent checkbox (`withdrawal_ack_at`), one button that POSTs `/api/pay/orders` with `locale: "en"` and follows `redirectUrl`. Errors shown by code from `api.json`.
  - Test first: `app/(intl)/en/pay/checkout/EnCheckoutView.test.tsx` (status closed → no button, notify form; open → button disabled until consent; no `won(`; no timer or counter text; the set shows `$19.99` and what it includes; a Korean `message` in an error response is not rendered); `app/api/pay/intl/status.int.test.ts` (unset → closed for everyone; `owner` → open only with the pass or as the reviewer; `on` + live → open).
  - Verify: one command per file, then `enLinks.test.tsx`. Needs: 3.5, 1.5.
- [x] **7.2 Success and fail pages.** New `app/(intl)/en/pay/{success,fail}/page.tsx`: success keeps only `order`, replaces the URL on mount (drops `email`, `payment_id`, `status`), calls `/api/pay/dodo/confirm`, polls while pending, then goes to `return_to`.
  - Test first: `app/(intl)/en/pay/success/EnPaySuccess.test.tsx` (the email query is gone before any tracker call; pending → paid → navigate; a tampered `status=succeeded` with an unpaid order is not shown as paid).
  - Verify: that folder.
- [x] **7.3 Mock checkout page.** ∥A `app/(intl)/en/pay/mock/page.tsx`, only with `STARLOG_PAY=mock` (never production): "Pay" and "Cancel" driving `dodoMock`, for e2e and local work. It is not in either scope list (no Korean twin); check that `lib/i18n/scope.test.ts` and `LangSwitch.test.tsx` accept an unlisted dev-only route, and if they do not, serve it under `/api/pay/dodo/mock` instead.
  - Test first: `app/(intl)/en/pay/mock/mock.en.page.test.tsx` (404 without the mock provider; two buttons with it).
  - Verify: that file.
- [x] **7.4 Order history on `/en/me`.** ∥B New `app/(intl)/en/me/EnOrderHistory.tsx` fed by `GET /api/pay/orders?locale=en` (2.13; the history is served there, not by `/api/me`): date, product, amount with currency, status, refund button with its amount, dispute and review states. It reads only the API answer and the English message files: `lib/i18n/enLinks.test.tsx:142-150` (nothing reachable from `EnAccountView.tsx` may bring in `lib/reading/validate`, `lib/sajuTopics`, `lib/sajuPrologue` or `@starlog/core` values) and the `lib/pay` ban (`:77`) both stay as they are.
  - Test first: `app/(intl)/en/me/EnOrderHistory.test.tsx` (USD rows; refund button only inside 7 days and unopened; set partial shows `$7.00`; a locked order shows no refund button; the request carries `locale=en`).
  - Verify: that folder, then `enLinks.test.tsx`.
- [x] **7.5 Scope.** `/pay/checkout`, `/pay/success`, `/pay/fail` into `EN_COMMERCE_PATHS`.
  - Verify: `pnpm exec vitest run apps/web/lib/i18n/scope.test.ts`, then `LangSwitch.test.tsx`.
- [x] **7.6 Deleting an account from the English screen.** Today `EnAccountView.tsx:38` (`deletableHere`) sends anyone with payment records, unused purchases, a reading being opened or an unused gift to the Korean `/me` (`:142`), where an English order is not shown (2.9) yet would be refunded and erased. Change: `EnAccountView` asks `/api/me?locale=en` (2.13); a Google account deletes here after an English explanation (`EnDeleteNotice.tsx`: the unused English orders and what each refunds, wait while a reading is opening, how long payment records are kept); when `otherLocaleRecords` is set, one more line says purchases made on the Korean site are closed and refunded too, with the existing `data-locale-exit` link to the Korean page for their amounts. The delete call is today's API (4.5 makes it refund every locale). A non-Google account keeps today's way out. No Korean screen changes.
  - Test first: `app/(intl)/en/me/EnAccountView.delete.test.tsx`: an account with an unused USD order sees the refund amount and can delete here; English-only records → no Korean link; records in both → the extra line and the link; a reading being opened → delete disabled with the wait text; the existing `EnAccountView` tests updated only where they assert the old redirect for Google accounts with orders (list each changed assertion in the commit message).
  - Verify: that folder, then `enLinks.test.tsx`. Needs: 2.13, 4.5.

## Stage 8 — English reading screens and entry-point locks (L)

- [x] **8.1 Sample readings.** `content/i18n/en/samples.json`: one per product, from `mockIntl` on the golden inputs then hand-edited; shown at `/en/pricing#sample-<product>` and at each lock, labelled "Sample reading".
  - Test first: `lib/i18n/samples.en.test.ts` (five samples; each passes its validator including the no-prediction rule; each carries the label; no real name).
  - Verify: that file.
- [x] **8.2 Tarot flow and result.** New `app/(intl)/en/tarot/{new,draw,result}/page.tsx` (read `app/(ko)/tarot/` first; mirror only the paid 3-card path), English Starlog deck faces. Result per design §8. **(after deck)**
  - Test first: `app/(intl)/en/tarot/tarot.en.page.test.tsx` (no Hangul, scoped links, one next offer, no score, errors by code).
  - Verify: that folder.
- [x] **8.3 Chapter shell and saju reading.** New `app/(intl)/en/chapter/[id]/` (page, shell, saju view; a new composition, R7). Reads only `en` readings (6.9). Next offer: compatibility.
  - Test first: `app/(intl)/en/chapter/chapter.en.page.test.tsx` (an `en` saju reading renders; a `ko` reading id → 404; no Hangul; one offer).
  - Verify: that folder.
- [x] **8.4 Premium readings in the chapter.** In the same route as 8.3 (Korean keeps both in `app/(ko)/chapter/[id]/`: `SajuChapterView.tsx`, `PremiumChapterView.tsx`), so **after 8.3, not beside it**: the English views for new year, compatibility and deep tarot. No PDF, share or partner screen in v1.
  - Test first: `app/(intl)/en/chapter/premium.en.test.tsx` (three products render from mock payloads; the new-year view shows theme and step per month; no Hangul).
  - Verify: that file. Needs: 8.3. **(deep tarot after deck)**
- [x] **8.5 Premium landings and inputs.** `app/(intl)/en/premium/{newyear-2027,match,deep-tarot}/` (landing with sample and price, input form with the English birth form). An English copy-ban test mirroring `app/(ko)/premium/copyBans.test.tsx`, with the no-prediction words added.
  - Test first: `app/(intl)/en/premium/copyBans.en.test.tsx`, `premium.en.page.test.tsx`.
  - Verify: one command per file.
- [x] **8.6 Locks at the five entry points.** One component `components/pay/EnLock.tsx` (contents list, sample paragraph, price, one button when `enSales()`, the notify form otherwise), placed once each per the table of design §4: `/en` home, `/en/saju/chart`, `/en/saju/grade`, `/en/now` **(after deck)**, `/en/birth-card/[card]` **(after deck)**. Existing "no paid prompt" assertions become two-sided (flag off: today's assertion; flag on: exactly one lock): `home.en.test.tsx:43-44,135-140`, `grade.en.page.test.tsx:89-90,129,158,277`, `how.en.page.test.tsx:66,98`. `NowOracleEn.test.tsx:477-484` keeps its file list and import ban: the lock lives outside that folder and imports nothing banned.
  - Test first: `components/pay/EnLock.test.tsx` (sales flag on → one button and no form; off → the form and no button; no Hangul), then the two-sided assertions.
  - Verify: one command per touched test file.
- [x] **8.7 Scope and catch-all.** The tarot, chapter and premium routes into `EN_COMMERCE_PATHS`; `app/(intl)/en/[...rest]/page.tsx` still 404s everything else.
  - Verify: `scope.test.ts`, `LangSwitch.test.tsx`.

## Stage 9 — Review login, analytics (S)

- [x] **9.1 English review login.** ∥A `app/(intl)/en/login/review/page.tsx` over `lib/account/review.ts` (same `REVIEW_LOGIN_*` secrets). Decided 2026-12-07: the review account may pay in test mode and receives real English readings, inside the free daily cost cap. Nothing new on the server: 2.7 already treats the reviewer like the owner pass, and 2.10 books a `dodo_test` reading as free. No mock provider and no mock reading on production. Once the keys are live the reviewer is never treated as owner for orders (the review secrets are removed in O8; a reviewer without them opens nothing: `lib/api/unlock.ts:134`).
  - Test first: `app/(intl)/en/login/review.en.test.tsx` (wrong code → refused; right code → session); cases in `orders.intl.int.test.ts`: the reviewer under `owner` + test keys orders; under `on` + live keys the reviewer is an ordinary buyer; with the review secrets removed the account opens nothing.
  - Verify: one command per file.
- [x] **9.2 Analytics.** ∥B New `lib/analytics.en.ts` (the shared `lib/analytics.ts` is not edited): `lock_view`, `sample_open`, `checkout_start`, `purchase` (`value`, `currency`, `item_id` from the order), `reading_open`, `next_offer_click`, `notify_submit` (never the email), each with `locale`; nothing before consent; the Meta pixel stays off. `components/layout/RouteTracker.en.test.tsx:62` (no `lib/premium` import) is not changed.
  - Test first: `lib/analytics.en.test.ts` (purchase carries `USD` and 3.99 for a 399 order; no event without consent; no URL with an `email` query is ever sent; `notify_submit` carries no email).
  - Verify: that file, then `RouteTracker.en.test.tsx`, then `node scripts/check-client-bundle.mjs` (controller).

## Stage 10 — Toss overseas as the alternate (S)

- [x] **10.1 `STARLOG_INTL_PROVIDER=toss`.** English orders are KRW at the Korean price through the existing Toss path; the English checkout renders a Toss widget variant and prices as `₩` only (B6) with "Charged in Korean won." The order's `locale` is still `en`, so separation (2.9) holds. No schema change.
  - Test first: `toss` cases in `app/api/pay/orders.intl.int.test.ts`; the widget variant in `EnCheckoutView.test.tsx`.
  - Verify: one command per file.
  - Going live waits for O5 and O9.
  - Note (from Stage 7): the English delete notice (`app/(intl)/en/me/EnDeleteNotice.tsx`) formats its amounts as USD, because `/api/me` unused items carry no currency (the `/en/me` order list uses each order's own `currencyCode`); fix when Toss KRW is added.

## Stage 11 — Launch gate and switch-on (M; controller and owner)

- [ ] **11.1 Dodo application checklist with evidence.** Walk design §9.2 on the deployed site (`EN_COMMERCE_PAGES=1`, legal bodies published): for each box the URL and what was seen. Grep every `messages/en/*.json` and `content/i18n/en/**/*.json` for the prediction words of §6.3 and for health or outcome claims; list hits. The business description is the sentence of **[Q12]** and matches the site. Hand the filled checklist to the owner for O4; any unchecked box is reported first.
- [x] **11.2 e2e on a flagged build.** Build flags are baked in at build time, so `scripts/ops/gate3-lite.sh` gains a third mode (`LOCALES_PREVIEW=en` + the three English flags + the mock provider with the owner pass, as today's pay e2e does: `playwright.config.ts:92-102`). New `e2e/en-commerce.spec.ts`, run only in that mode: each of five products lock → sample → checkout → mock pay → reading → next offer; the set; a Singapore birth through saju, new year and compatibility; refund from `/en/me`; partial set refund; account deletion from `/en/me` with an unused order; a browser without the owner pass under `owner` cannot order; no Hangul and no banned phrase on any English page visited; a Korean account's `/me` shows no English order. `e2e/en.spec.ts` is not edited and stays green on the default English build.
- [ ] **11.3 Gate.** `gate3-lite.sh` in its three modes, one at a time; `ko-html-diff.mjs` 0 of 228; `check-client-bundle.mjs`; `check-worker-size.mjs` (ceiling of 0.6); `check-worker-env.mjs` (it checks only that no secret rides in the build); typecheck; `I18N_GATE=en pnpm i18n:status` for product names, checkout copy and refund copy (decided: these three gate the sale; reading samples do not).
- [ ] **11.4 Production schema check.** `wrangler d1 migrations list starlog --remote` says none pending (0027 landed in 1.9, 0028–0030 in 2.15). If a later task added a migration, stop: it needs its own backup, owner yes and count check before any deploy. 0031 (Stage 4) is such a migration. Also show `PRAGMA table_info(readings)` on production lists `locale`: since Stage 6b the Korean list/followup/chapter queries filter `locale = ?`, so a deploy without 0030 breaks Korean readings and `deploy.sh` would not catch it (6b/7 review S3). And check whether Cloudflare Web Analytics records the `/en/pay/success` query string (it carries the buyer email until the page strips it); if it does, strip it server-side before the page loads.
- [x] **11.5 Deploy with everything off**, push the branch. On the live site: Korean purchase page walked read-only, `/en/pay/checkout` shows no pay button, `POST /api/pay/orders` with `locale: "en"` → `NOT_AVAILABLE`.
- [ ] **11.6 Switch-on (O8).** After the test-mode cleanup, the live keys and the owner's own live purchase and refund under `owner`, and O7's three reviews: the owner sets `on`; the controller deploys with `LOCALES_PREVIEW=en EN_COMMERCE_PAGES=1 EN_NOTIFY=1 EN_SALES=1` (English stays in preview and noindex until the full native review, D11; `NEXT_PUBLIC_SAJU_ABROAD` is on in that build by 0.3), confirms from the deploy log that the abroad flag was exported, walks one English purchase with a Singapore birth up to the provider's checkout without paying, checks `payConfigProblems` is empty, watches the first orders (`payments.mode = 'dodo_live'`).
- [ ] **11.7 After launch.** Report: lock views → checkout starts → purchases, refunds, disputes, `needs_review` rows, measured AI cost per product against net price, notify list size. No targets are set; the owner sets them after the first data. Hand over the notify list per **[Q11]**.

### Gate / deploy checklist (copy into the release note)

- [ ] Korean HTML diff 0 of 228; the characterisation file untouched and passing
- [ ] `koImports.test.ts`, `enLinks.test.tsx` (not narrowed), `scope.test.ts`, `LangSwitch.test.tsx`, `localeSeparation.int.test.ts`, `unbackedByLot.int.test.ts`, `tossOnly.int.test.ts` pass
- [ ] Worker size within the ceiling of 0.6 (total ≤ 7,168 KiB); client bundle check passes
- [x] No migration pending on production (0027 in 1.9, 0028–0030 in 2.15, each after backup and owner OK)
- [x] `STARLOG_INTL_PAY` unset or `off` unless the owner set it; no sales value in any committed file
- [x] Legal bodies present only if O1 is done; the notify form on only if its line is approved
- [ ] Dodo: six product ids, webhook URL registered, a tampered replay answers 401
- [ ] No `dodo_test` order left paid or refunding, no `sending` or `needs_review` refund row open, before the live keys (runbook section of 4.8)
- [ ] One live purchase and one live refund done by the owner under `owner`
- [ ] The sale build exported `NEXT_PUBLIC_SAJU_ABROAD=1`
- [x] English pages noindex until the full native review
- [x] Branch pushed

---

## Stage C — Pre-launch audience (S; owner request of 2026-12-07)

Order decided by the owner (2026-12-07): English-only social accounts (the owner creates them) and the notify-consent line approved first so the form can go on before the full terms; then build-in-public posts on our own channels.

Honest limits (design §2.4): the English site is noindex; no English account exists until O11; Hacker News and Product Hunt forbid AI-written posts or comments; HardwareZone and Lowyat forbid promotion; Reddit's rules could not be read. Nothing here evades bot detection or breaks a venue's rules.

- [x] **C.1 Drafts (now).** `docs/marketing/en-prelaunch-2026-12.md`: account name candidates and bio; three first posts for our own channels (how it is made, the English card art, a request for feedback); a Product Hunt listing draft; an Indie Hackers build-log draft; Reddit and Hacker News notes marked "owner rewrites and posts". Links are written out as addresses (never "link in profile"): `/en` free features until the notify form is on, `/en/pricing` after. No post targets Malaysia.
- [ ] **C.2 Posting. Waits for O11 and, per post, the owner's OK on the exact text.** On our own channels only, through the app browser signed in by the owner; AI-made realistic images carry the platform's AI label. The first post is always confirmed.
- [ ] **C.3 Reading the response.** Weekly while the launch waits: `notify_submit` count and source paths (9.2; before 9.2 lands, the row count per `source_path` in `launch_notify`, never the addresses), and the channel's own numbers read in the app browser. Report to the owner; feedback that changes the product goes into this plan as tasks.

---

## Decisions

**Decided by the owner on 2026-12-07** (design §14): (1) fully separate by locale, Korean screens untouched; (2) new year and compatibility are in, redesigned as reflective readings, the set stays, with a no-prediction validator rule and evaluation criterion; (3) test payments on the production worker, no separate worker or D1, the M1 rule extended to `dodo_test`, test → live cleanup kept; (4) English legal texts drafted from the Korean ones with a Korean summary of differences, published only after the owner approves, no lawyer step; (5, was Q4) the review account may pay in test mode and receive real English readings within the daily free-cost cap, so test payments = the owner device + the review account; (6, was Q9) measure the size increase first, then raise our own growth ceiling to estimate + margin within 70% of the plan limit; (7, was Q13) sales open once product names, checkout copy and refund copy have native review, reading-sample review alongside; (8, was Q5) English-only social accounts + the notify line approved first, then build-in-public posts.

**Still open** (recommended default assumed; tag on each dependent task): Q6 notify retention (1.1, 1.4); Q8 support email (1.6); Q10 evaluation sample and budget (6.10); Q11 how notify mail is sent (11.7); Q12 Dodo business description (11.1); Q14 tax (O9); Q15 block orders from disputed accounts (4.4); Q16 an English "why this grade" product (out of v1); Q17 the Toss inquiry (Stage 10).

## Still to confirm about Dodo (task 3.1)

The nine items of design §5.10. Items 1, 4 and 5 block later tasks; item 5 now includes the idempotency key and whether a pending refund shows in the refund list. The dispute and refund event names and the refund-list call were confirmed by the first independent reviewer from Dodo's pages, not re-read by the author of this plan: 3.1 re-reads them.

## Where this deviates from earlier documents, and why

| Earlier | Now | Why |
|---|---|---|
| October D15: premium readings Korean only | all five products and the set in English | owner decision 2026-12-07 |
| 2026-12-02 Global constraint: English screens never render prices, premium rows, the 3-card tarot flow or request-time AI | they do, behind the English flags and the server switch | same; the import ban itself is unchanged |
| 2026-12-02 R3: English uses the 1909 deck | English Starlog deck | owner decision; assets land separately |
| 2026-12-02 R4/R6: server crisis check and API locale untouched | English text reaches the server: a separate English check, routes take a locale | paid readings send free text |
| October Task 31: `formatKrw` + `pay.krwNote` | `formatMoney` beside `formatKrw` | two currencies |
| Revision 1: narrow `enLinks.test.tsx`, flags in `lib/pay/mode.ts`, `STARLOG_INTL_PAY` a worker var | ban untouched, flags in `lib/enFlags.ts`, the switch a secret with `off|owner|on` | review M8, M9; `wrangler.jsonc:56` |
| Revision 1: validation by locale profile inside `lib/ai/validate.ts` | dropped; English validators are separate files | review M16: there is no Korean profile |
| Revision 1: review account on mock payments and mock readings | test-mode checkout and real readings | review M20: mock is refused in production; owner decision 5 |
| Revision 1: "refund on failed generation" as an automatic refund | the lot returns; other refunds by hand | review M19: that is what the code does |
| Revision 2: `paymentsUnbacked` widened, call sites untouched | the verdict follows the lot's payment mode at every site (2.10) | second review 1: four of five call sites pass no mode |
| Revision 2: six sites for births abroad | six calculation sites and four validation schemas (5.1, 5.2) | second review 2: `lib/premium/inputs.ts:23,24,33` |
| Revision 2: migrations 0028 in Stage 1, 0027 in Stage 2, production apply only at 11.4 | 0027 notify (1.2), 0028–0030 in Stage 2, production applies at 1.9 and 2.15 | second review 3: `deploy.sh:22-26` stops on a pending migration |
| Revision 2: look first, then send | claim row, then look, then send (4.2) | second review 4: two simultaneous callers both see "nothing refunded" |
| Revision 2: a mismatched payment refunded "in full" through the order's target | the amount and currency actually paid, on a `basis = 'payment'` row (3.6) | second review 5: `refundTarget` is order-based |
| Revision 2: a refund made in the Dodo dashboard applied "like Toss" | whole applied; partial held for review with the lots locked (4.3, 4.8) | second review 6: Toss only records a dashboard partial |
| Revision 2: order history from `/api/me`; deletion on the Korean page | history from `GET /api/pay/orders?locale=`; English deletion screen; `entitlements(..., "all")` for deletion (2.9, 2.13, 7.4, 7.6) | second review 8 |
| Revision 2: `/en/pay/checkout` "404 unless the server says open" | the page asks a status route and shows no pay button when closed | the page cannot import `lib/pay` (`enLinks.test.tsx:77`) |
| Revision 2: Dodo cron steps "inside the existing budget" | Dodo draws on the Toss counter, capped at 8 (4.6) | 46 of 50 subrequests are already counted (`lib/pay/maintenance.ts:25-41`) |

## Risks I could not assess by reading

- Whether Dodo approves a tarot/saju site at all, and whether the reflective redesign of the two yearly products satisfies "no claims or predictions"; one appeal if refused. Paddle, Polar and Stripe are closed to this business (design §2.1), so the fallback is Toss overseas, itself unconfirmed for this category.
- Real cost of an English reading per product; only 6.10 measures it. The 3.99 tarot nets about 3.37 after a 4% + 0.40 + 1.5% fee.
- Whether English generation fits the worker within 70% of the plan limit (0.5 estimates; the true number comes at 6.14).
- Whether Dodo's refund API takes an idempotency key and lists a pending refund at once. If neither holds, a send whose answer is lost can only be resolved by a person (4.2's last rule), and that is how the plan leaves it.
- Dodo account holds and the "balance must cover the refund" rule in the first weeks.
- A buyer who pays and neither returns nor triggers a delivered webhook: recoverable only if a payment can be looked up by session id (3.1 item 9).
- How the lot lock of 4.4 is best stored (a lot status or a flag): the task reads `LOT_UNTOUCHED_SQL` and the lot statuses first; the design names the behaviour, not the column.
- Whether a Korean account still holds unspent signup-gift lots that an English request could reach: 2.9 closes the path either way (gift lots open Korean only), but the count on production was not read.
- Whether the mirrored Korean routes have sub-routes needing English twins beyond those named in Stage 8 (each task reads the Korean folder first; `LangSwitch.test.tsx` and `scope.test.ts` catch a mismatch).
- How long `payments`' rebuild takes on production D1 at today's size (2.14 measures on a backup first).
- Which existing `EnAccountView` assertions 7.6 has to change; they were not read line by line for this plan.
