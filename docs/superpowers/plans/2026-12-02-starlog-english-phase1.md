# Starlog English, phase 1 (preview locale `en`) — implementation plan (2026-12-02)

> **For agentic workers:** use superpowers:subagent-driven-development (or superpowers:executing-plans). One task = one test-first cycle = one commit. Steps are checkboxes.

**Goal:** a Singapore visitor can open `/en` and use, in English and without signing in: the home, 지금의 한 장 (`/en/now`), the birth card (`/en/birth-card`), and saju input → chart → grade card (`/en/saju/...`) with a birthplace in Singapore or Malaysia. Google sign-in is the first (and only) login on English screens. Everything ships behind `NEXT_PUBLIC_LOCALES_PREVIEW=en` (noindex). Korean screens, URLs, login and payment do not change. Paid readings and an overseas payment route attach later through the seams named here.

> **Note (2026-12-04):** the English segment is now the static `app/(intl)/en`; read every `app/(intl)/[lang]/…` below as `app/(intl)/en/…`. With `[lang]`, `dynamicParams = false` turned a missing prerendered copy into a 404 (the 2026-10-28 HKG failure) and `true` gave `/fr`, `/ko`, `/nonexistent` a bare English error shell; a static segment leaves any other word unmatched (the Korean 404 of `app/global-not-found.tsx`) and renders `/en` on demand. A build that does not route English rewrites `/en` and `/en/…` to that Korean 404 (`lib/i18n/locales.ts` `unroutedLocaleRewrites`). Measured on the Workers preview, both builds. Since 38b119c3 the rewrite takes `/EN`, `/En/…` and the other letter cases too (source `/:locale([eE][nN])/:path*`): Next's matcher ignores case and the Worker's regex does not, so the source spells both cases and the two runtimes give the same Korean 404 (`lib/hostRoutes.test.ts`); `scripts/ops/gate3-lite.sh` probes `/EN` on the closed preview.

**Branch / tree:** `feat/en-routes` (has `app/(ko)` + `app/(intl)/[lang]` and `globalNotFound`: commits e57ad0d3, 9f3e3581, 947647c5). (2026-12-04: the other agent's edits to the layout, now `app/(intl)/en/layout.tsx`, and to `next.config.ts` have landed, last in be3d6278 and eaad79ac; Stage 1 starts from those, so re-read both files before touching them. `app/opengraph-image.tsx` was not edited, its last change is bd8f68b6 of 2026-10-13: the English pages link the site's picture through the English layout's `openGraph.images`.)

**Inputs:** the decisions in the 2026-12-02 brief (they supersede October D2, D20, D24); the October design `docs/superpowers/specs/2026-10-02-starlog-p6-languages-design.md` where it is not superseded; Phase 0 of `docs/superpowers/plans/2026-10-02-starlog-p6-languages.md` as built (see "Reuse and drops").

**Sizes (agent effort, owner review time excluded):** S ≈ up to a day, M ≈ two to four days, L ≈ a week or more. Commits per task: one.

---

## Global constraints

- **Korean stays byte-identical.** Files under `app/(ko)/**` change only where a task names them. Never change what an existing test expects; only how it calls code (list such harness edits in the commit message). Three guards, all required:
  1. *Golden first.* A task that edits a component or module Korean pages render first commits a golden of today's Korean output against the unchanged code (`await expect(container.innerHTML).toMatchFileSnapshot("./__goldens__/<Name>.ko.html")`, or a JSON corpus for sentence builders), then refactors; the golden must pass untouched.
  2. *Korean HTML diff* (`scripts/i18n/ko-html-diff.mjs`, Stage 0): the gate compares every prerendered Korean page with the last passing run, `<script>` elements and hashed asset URLs stripped. Expected: no diff unless the commit says why.
  3. *Korean client bundle:* no English string reaches a chunk a Korean page loads (`check-client-bundle.mjs` probes, Stage 0).
- **Messages:** `apps/web/lib/i18n/messages/<locale>/<ns>.json`, Korean defines the keys, ICU-lite (`lib/i18n/format.ts`). A namespace declares which locales have it (Stage 0.4); phase 1 adds English only. English values: no Hangul, no josa, none of `stardust|moonlight|points|credits|balance` (`app/noPoints.test.tsx` scans every locale; note "balance" and "points" are natural saju/tarot English words: use "mix", "spread", "how even"), no "beta", no outcome promises ("guaranteed", "will definitely", "destiny/fate" except the card Wheel of Fortune), no vendor or model names, no scores in readings, no gender guessing, plain word first with the term in brackets ("Rest phase (Death, 死)").
- **Where English strings live at runtime:**
  - server components read every locale through `lib/i18n/server.ts` (server only; `clientImports.test.ts` already forbids it in client files);
  - a client component reads `useT(ns, koFallback)`: the namespace from `LocaleProvider` on English pages, its own `messages/ko/<ns>.json` on Korean pages (the same strings that were literals, so the Korean bundle does not grow);
  - English data files (`decision.en.generated.json`, English birth-card lines) are imported only by English-only modules.
- **English screens never render:** prices, `won(`, `SITE.price`, premium rows, Kakao, guide links, 2027 키워드, 행운 번호, 별자리 인연, 오늘의 한 장, the 3-card tarot flow, 고민 board, `/help`, or any request-time AI. A link test enforces it (Stage 1.1).
- **No new dependencies. No request-time AI in the free funnel.** The only model use is the gated translation run (Stage T).
- **Implementers** run only `pnpm vitest run <paths>` and `pnpm typecheck` (repo root). Builds, previews, Playwright, the gate, size checks and any paid API run are controller steps, marked (controller).
- **Git:** other agents share the tree. `git add <paths>` then `git commit -m "<msg>" -m "Co-Authored-By: Claude Fable 5.2 <noreply@anthropic.com>" -- <paths>`. Never `git add -A`, never push from a task.
- **Copy status:** English written by agents is `draft` in the review ledger (`scripts/i18n/ledger.mjs`); only the owner's reviewers mark `reviewed`.
- **Preview build flags:** `NEXT_PUBLIC_LOCALES_PREVIEW=en NEXT_PUBLIC_SAJU_ABROAD=1`. `scripts/ops/deploy.sh:28` keeps unsetting locale flags until Stage 7.

## Rulings (planner)

- **R1 Where the locale enters: core and the web's sentence builders return facts; each locale renders them.** Korean renderers stay as they are. Where wording and logic are tangled (`lib/sajuGrade.ts` `nextBrightLine`, `compareLine`, `boundaryNotice`, `gradePercentile`; core `SajuWarning.message`, `SajuChart.notes`), split out a facts function and keep the Korean renderer producing today's string, pinned by a corpus golden recorded before the split. English renderers format English ICU templates. Cost if wrong: two renderers to keep in step; the shared facts functions keep their logic single.
- **R2 Sharing screens without duplicating them.**
  - Stateful client screens are shared and take copy and data through props/hooks: `NowOracle`, `BirthCardForm` + `BirthFields`, `SajuFields`, `GradeView`, `ChartPanel` and its children, `CrisisContacts`.
  - Page compositions are per locale: Korean `page.tsx` files stay; `app/(intl)/[lang]/<route>/page.tsx` are thin new files reusing the same atoms and CSS modules. The English home, birth-card pages and grade "how" page are compositions of their own because their rows differ.
  - Shell server components (`TabBar`, `Footer`, `BackLink`) take `locale` (default `"ko"`) and stay server components (the October Task 22 turned TabBar into a client component; not here: no new client JS on Korean pages).
  - As built (2026-12-04, 1.3): the English shell is English modules of its own, `components/layout/TabBar.en.tsx` (`EnTabBar`) and `Footer.en.tsx` (`EnFooter`), not a `locale` prop on `TabBar`/`Footer`, which import `lib/guideMeta` and `lib/premium`.
  - Where the English screen is a strict subset, share below the screen: `/en/saju/chart` is a new small view over `useSajuChart` + `ChartPanel`, because `SajuChartView` drives the AI teaser, topics and payment.
- **R3 English screens show the 1909 deck.** The Starlog deck's faces carry Korean captions (`public/cards/starlog/cups-03-sm.webp` reads "컵 3 / 우정 · 축하 · 나눔"); `/cards/og/rws1909/` exists. English forces `rws1909` whatever the device stored, so the English 지금의 한 장 DB needs `answers` + `why` only (624 strings, not 780). Cost if wrong: an English-captioned Starlog deck later adds 156 `whyStarlog` lines and a deck switch. (2026-12-07, superseded: the English pages now show the Starlog deck in English lettering, `public/cards/starlog-en`, and an old 1909 share keeps its 1909 face; the English DB carries the 156 `whyStarlog` lines, 780 strings, required and checked by `check-decision-db.mjs --locale en`, and the review ledger counts them in the `decision:` units as drafts.)
- **R4 The English safety path runs in the browser, like Korean /now:** on English screens the typed worry goes through the Korean tone rules (unchanged) and English, Malay and Chinese word lists; the worst verdict wins. The server crisis check is untouched (nothing English is sent in phase 1).
- **R5 Births abroad use pinned offset tables** for the added zones, generated from tzdata with its version recorded, because the chart is computed in the visitor's browser and browsers ship different tz histories. Korea keeps `policy.ts`; Japan, Taiwan and Hong Kong are pinned too (4.1, decided 2026-12-05), so all six added zones read pinned tables.
- **R6 No API locale header in phase 1.** Nothing in scope calls a generation route. The three API touches (OG `?lang=`, the /now share body, the Google callback's failure redirect) validate the locale against `routedLocales()` minus `ko`; anything else falls back to Korean (OG) or answers 400 (share).
- **R7 No language UI on Korean screens.** English pages carry a plain `<a href hrefLang="ko" lang="ko">한국어</a>` (a full page load, which crossing root layouts needs anyway). Every English path exists in Korean, so the link never 404s.
- **R8 Every `/en/*` path outside the scope is an English 404** through `app/(intl)/[lang]/[...rest]/page.tsx` → `notFound()`; hidden features are therefore unreachable by URL as well as by link.

## Stage order

| # | Stage | Size | Needs | Value to a first Singapore visitor |
|---|---|---|---|---|
| 0 | Ground truth and guards | M | — | none directly; makes every later stage safe |
| 1 | Walking skeleton: `/en` shell, Google-first login, 한국어 link, scoped links | L | 0 | the site exists in English |
| T | English copy: inventory, pilot, approved run, review sheets | S code + owner time | 0 (T1), owner (T3) | supplies 2, 3, 5 |
| 2 | Birth card | M | 1, T | quick, shareable, no free text, no safety work |
| 3 | 지금의 한 장 + English safety path | L | 1, T | the home's hook |
| 4 | Births in Singapore and Malaysia (engine) | M | 0 (runs beside 1–3) | prerequisite of 5 |
| 5 | Saju input → chart → grade card | L | 1, 4, T | the differentiator for a BaZi-literate audience; the bridge to paid saju later |
| 6 | Sharing 지금의 한 장 in English | S | 3 | viral loop |
| 7 | Going public (owner decision) | M | owner | search, production |

Recommended order: 0 → 1 → (T and 4 in parallel) → 2 → 3 → 5 → 6 → 7. Birth card goes before /now because it costs a third as much and proves the content pipeline (static pages, English OG, share without Kakao) on 110 strings before the 624-string DB and the safety path. A path joins the English scope (and its tab and home row appear) only when its content is in the repo, so each stage ships alone behind the preview flag.

---

## Stage 0 — Ground truth and guards (M)

- [x] **0.1 Baselines (controller).** Build the current head twice (no locale env; `NEXT_PUBLIC_LOCALES_PREVIEW=en`). Run `node scripts/check-worker-size.mjs --baseline`: the recorded 5130 KiB is from 2026-10-02 and much has shipped since. Set `budgetKiB` for this plan to 150 (estimate: English messages, English DB and grade/chart copy ≈ 40–60 KiB gzip in the Worker; stop and report above 150). Record the prerender count from `.next/prerender-manifest.json` (English adds about 75 static files: assets, not Worker) and the chunk lists of `/`, `/now`, `/birth-card`, `/saju/new`, `/saju/grade`.
  - Files: `scripts/worker-size-baseline.json`. Verify: the two wrangler summary lines pasted in the commit message.
  - (2026-12-04, done, `a10cdc44`: gzip 5127.65 KiB from the build without locale flags at eaad79ac, `budgetKiB` 150; the two wrangler summary lines, the prerender count (239 routes, 231 pages, both builds) and the five pages' chunk lists (the same in both builds) are in its message.)
- [x] **0.2 Korean HTML diff.** `scripts/i18n/ko-html-diff.mjs <baseDir> <headDir>`: for every Korean route in the prerender manifest, compare `.html` after removing `<script>` elements, `/_next/static/...` hashes, the build id and `<!-- -->`; print changed routes, exit 1 on any.
  - Test first: `apps/web/lib/i18n/koHtmlDiff.test.ts` (normaliser: hashes and scripts ignored; a changed text node reported). Verify: `pnpm vitest run apps/web/lib/i18n/koHtmlDiff.test.ts`.
  - (2026-12-04, done, `43ad9023` (the script and `koHtmlDiff.test.ts`), wording matched to the code in `be5fdb26`; first run recorded in `a10cdc44`: 230 Korean pages, 0 changed.)
- [x] **0.3 English probes in the client-bundle check.** `scripts/check-client-bundle.mjs`: collect 40-character probes from `messages/en/*.json` and, when present, `lib/decision.en.generated.json`; fail if any appears in a chunk named by a `<script src>` of a prerendered Korean page.
  - Test first: `apps/web/lib/i18n/clientBundle.test.ts` (script-src extraction; probe hit and miss on a temp tree). Verify: `pnpm vitest run apps/web/lib/i18n/clientBundle.test.ts`.
  - (2026-12-04, done, `1ebd0bf7`; run recorded in `a10cdc44`: ok, 0 hits on both builds.)
- [x] **0.4 i18n core for one new locale at a time.**
  - delete `lib/i18n/routing.ts` and its block in `paths.test.ts` (dead: none of its rewrites are left; 2026-12-04: the one rewrite now is `unroutedLocaleRewrites` in `lib/i18n/locales.ts`, `/en` and `/en/…` to the Korean 404 in a build that does not route English);
  - `lib/i18n/server.ts`: `getT(locale, ns)` over `MESSAGES` (restores the `translator` removed in afee95f1; a missing key throws in tests);
  - `components/i18n/LocaleProvider.tsx`: `useT(ns, koFallback?)` uses the provider's namespace, else the fallback when the context locale is `ko`, else throws;
  - `messages/index.ts`: `NAMESPACE_LOCALES` (`common`: all four; new namespaces: `["ko","en"]`), `MESSAGES` typed per locale, `pickMessages` throws for an undeclared pair;
  - `parity.test.ts`: checks the declared locales only;
  - `clientImports.test.ts`: allows `@/lib/i18n/messages/ko/<ns>.json` from client files; still forbids the index, `translate`, `server` and every other locale's JSON;
  - new `lib/i18n/enCopy.test.ts`: the English bans above over `messages/en/**` and `content/i18n/en/**`;
  - tests that scan paths, checked one by one: `components/reading/noAiNote.test.ts` lists `app/(ko)/…` folders only, so add `app/(intl)` and an English AI-line pattern; `lib/hostRoutes.test.ts` reads `app/(ko)` only and is unaffected until 7.2; `app/noPoints.test.tsx` already scans every locale's `MESSAGES`; `lib/guide.client.test.ts` keeps guide data out of client chains (English files never import `lib/guide`, 1.1); `CrisisContacts.test.tsx` in 3.2; the gate's line-24 prerender list in 0.5.
  - Test first: the new parity, client-import and ban cases (red on purpose with a fixture). Verify: `pnpm vitest run apps/web/lib/i18n apps/web/components/i18n apps/web/app/noPoints.test.tsx && pnpm typecheck`.
  - (2026-12-04, done, `1ce3b173`: `NAMESPACE_LOCALES` with `pickMessages` throwing for an undeclared pair, `getT` in `lib/i18n/server.ts`, `useT(ns, koFallback)`, `enCopy.test.ts`, `lib/i18n/routing.ts` deleted; the harness edits to `parity.test.ts`, `clientImports.test.ts` and `noAiNote.test.ts` are listed in its message.)
- [x] **0.5 Gate (controller-owned script).** `scripts/ops/gate3-lite.sh`:
  - `BRANCH="${BRANCH:-feat/p1-foundation}"` (line 10 fetches that branch only; this work is on `feat/en-routes`);
  - unset `NEXT_PUBLIC_LOCALES NEXT_PUBLIC_LOCALES_PREVIEW NEXT_PUBLIC_SAJU_ABROAD` like `deploy.sh:28`, so a shell export cannot leak in;
  - `LOCALES_PREVIEW=en` builds the English preview, adds `/en/login` and `/en/account` to the line-24 "not prerendered" list, and runs `e2e/en.spec.ts` (excluded otherwise);
  - keeps the Korean HTML of each passing run in `$SP/ko-html/last` and runs 0.2 against it.
  - Verify (controller): one gate run each way; summary lines in the commit message.
  - (2026-12-05, left unchecked: the script part is in `878073bc`, with later edits in `9cae31d0`, `4a604180`, `f73d6564`, `666db75a`, `edf8e58e`, `79738b32` and `8a2ddb46`, and `17b697e7` records the English gate's e2e run (`e2e/en.spec.ts` on c80b089b: 40 passed); no commit or doc found records a gate run without `LOCALES_PREVIEW`, or the gate's summary lines for either run, which is this step's Verify.)
  - (2026-12-05, done: one gate run each way on `cdeddfac`, every step exit 0. Without locale flags: unit 9347 passed, typecheck 0, Korean HTML 228 pages 0 changed, `/en` and its four spellings the Korean 404, preview e2e 236 passed / 15 skipped, pay-flow + login 114 passed / 12 skipped. With `LOCALES_PREVIEW=en`: unit 9347 passed, typecheck 0, Korean HTML 228 pages 0 changed, `/en` 200 `lang="en"` noindex, `/fr` the Korean 404, preview e2e 276 passed / 23 skipped, pay-flow + login 114 passed / 12 skipped. The summary lines are in this note's commit message.)

## Stage 1 — Walking skeleton (L)

**Every English page is guarded (2026-12-04):** each `page.tsx` under `app/(intl)/en` calls `assertEnglishRouted()` from `lib/i18n/enRouted.ts`, exports no static `metadata`, and starts its `generateMetadata`, if it has one (a page without one is allowed), from `unroutedEnglishMetadata()`. `lib/i18n/enRouted.test.ts` imports every page module there (`page.tsx|ts|jsx|js`) in a build without the locale flags and fails one whose render is not Next's 404, whose `generateMetadata` does not give `NOT_FOUND_METADATA`, or that exports a static `metadata`; it also fails any special file there but `page.tsx|ts|jsx|js`, the root `layout.tsx` of `app/(intl)/en` only (a nested `layout.tsx` fails too) and tests (a route handler, an OG image, `loading`, `error`, `not-found` and the like need their own closed-build guard and a test first). Never `notFound()` in a layout (Next's bare error shell).

- [x] **1.1 English scope and scoped links.** `lib/i18n/scope.ts`: `EN_PATHS` (patterns; only paths whose English page exists, which `scope.test.ts` checks against `app/(intl)/en`: `/` for now; each later task adds its path together with its page: 1.6 `/login` and `/account`, 1.7 `/privacy` and `/terms`, each later stage its own), `inScope(locale, barePath)`, `hrefIn(locale, path)` (Korean: unchanged; English: `/en` prefix, and throws for an unscoped page path in dev and tests). `LocaleLink` goes through it. Re-add `components/i18n/navigation.ts` `useLocaleRouter()` (from afee95f1) on top of `hrefIn`.
  - Test first: `lib/i18n/scope.test.ts`; `components/i18n/LocaleLink.test.tsx` cases (en unscoped throws, `/api/...` and files pass through, Korean identical); `lib/i18n/enLinks.test.tsx`: a helper `expectScopedLinks(container)` that every English page test calls (each `a[href]` is `/en/…` in scope, `mailto:`, the 한국어 link, or a `data-locale-exit` policy link), plus a static check that no file under `app/(intl)` imports `won`, `SITE.price`, `lib/pay/*`, `lib/kakaoShare` or `lib/guide`.
  - Verify: `pnpm vitest run apps/web/lib/i18n apps/web/components/i18n && pnpm typecheck`.
- [x] **1.2 The English root layout, 404 and error.** Building on the other agent's `layout.tsx`: Latin subsets of Gowun Batang and Noto Sans KR on the same CSS variables, `CharacterDefs` (the cat on /now is SVG that needs these defs), `VersionCheck`, `LocaleProvider` with `common`, Korean viewport. No `APP_MODE_SCRIPT`, analytics, consent or Meta pixel in preview (Stage 7.4). `app/(intl)/[lang]/[...rest]/page.tsx` → `notFound()`; `not-found.tsx`, `error.tsx` in English. `lib/robots.ts noindexHeaders()`: `X-Robots-Tag: noindex` on `/<preview locale>/:path*` (covers OG images and non-HTML).
  - Test first: extend `app/(intl)/[lang]/layout.test.ts` (lang attribute, provider, preview noindex), `not-found.test.tsx` (English, links scoped), new `lib/robots.test.ts` (none exists yet). Verify: `pnpm vitest run "apps/web/app/(intl)" apps/web/lib/robots.test.ts && pnpm typecheck`.
- [x] **1.3 Tab bar and footer by locale.** `TabBar` and `Footer` take `locale` (default `"ko"`). (2026-12-04, as built: the English ones are server components of their own, `components/layout/TabBar.en.tsx` `EnTabBar` and `Footer.en.tsx` `EnFooter`, not a `locale` prop: `TabBar.tsx` and `Footer.tsx` import `lib/guideMeta` and the `PremiumFooterLink` island (`lib/premium`), which no English page may reach, even through its imports (`lib/i18n/enLinks.test.tsx`). Korean files untouched; goldens in `components/layout/__goldens__`; the footer's 한국어 link came with 1.4.)
  - English tabs: Home, One card, Birth card, Four Pillars; each only when `inScope`.
  - English footer: Privacy, Terms, contact email, the 한국어 link.
  - The business block keeps its Korean values under English labels (`lang="ko"`, `data-i18n-allow="ko"`).
  - Korean guard: goldens of `TabBar` (app, guide and `either` hosts, each `active`) and `Footer` (three hosts) committed first; `layout.test.tsx`, `Footer*.test.tsx` unchanged.
  - Test first: `components/layout/TabBar.en.test.tsx`, `Footer.en.test.tsx` (no Hangul outside the allowed block, `expectScopedLinks`). Verify: `pnpm vitest run apps/web/components/layout && pnpm typecheck`.
- [x] **1.4 The 한국어 link.** `components/i18n/LangSwitch.tsx` (server): `<a href={switchPath(barePath, "ko")} hrefLang="ko" lang="ko">한국어</a>`, in the English header (desktop) and footer.
  - Test first: `LangSwitch.test.tsx` (an `<a>`, not next/link; every `EN_PATHS` entry maps to an existing Korean route: checked against the `app/(ko)` directory names). Verify: `pnpm vitest run apps/web/components/i18n`.
- [x] **1.5 The English home.** `app/(intl)/en/page.tsx`: hero (name, one line, the cat), then rows that appear as their stages land (the /now hook, birth card, Four Pillars, grade card), a one-line "free, no sign-up, worked out by fixed rules" note, footer. `messages/{ko,en}/home.json`. A namespace only English screens read still has a Korean file: it defines the keys and types, the owner reads meaning in it, and the ledger hashes it; no Korean page imports it.
  - Test first: `app/(intl)/en/home.en.test.tsx`: no Hangul, no price, scoped links, rows hidden while unscoped. Verify: `pnpm vitest run "apps/web/app/(intl)" && pnpm typecheck`.
  - (2026-12-04, as built, da594b87: the cat is `components/characters/Cat` (the plush cut-out of the Korean home's hook) with an English label; rows `/now`, `/birth-card`, `/saju/new`, `/saju/grade`, none in scope today; `EnTabBar` and `EnFooter` mounted in the page after the guard, not the layout; `with-tabbar` only when `enPhoneBar()` (two tabs or more; review L2 left the phone bar out with Home alone); styles in `home.module.css`, not `page.module.css`, which `enRouted.test.ts` reads as a special file; no client component reads `home`, so no `LocaleProvider` hand-over.)
- [x] **1.6 Google-first sign-in.** (2026-12-04, done: bullets 4-5 built on the path `/en/me`, not `/en/account` (the Korean account screen is `/me`, R7), e97fae5a: `app/(intl)/en/me/page.tsx` + `EnAccountView` (how the account signs in: "Signed in with Google", or no provider named for any other account, never Kakao; no email: Google is asked for `openid` only, so none is stored; Sign out, then the page reloads; Delete account confirmed in the page, through `/api/account/delete-intent` and Google's re-check with `returnTo=/en/me`, offered only to a Google account holding no unopened purchase, reading being opened or unused gift, any other account pointed to the Korean page; flags and API error codes mapped to `messages/en/account.json`, never server text or the Korean nickname); `components/i18n/AccountLink.tsx` in `EnTabBar`'s desktop header (Sign in -> `/en/login?next=<page>` while `/api/me` says login is open, Account -> `/en/me`); `EN_PATHS` adds `/me`; the Google start's and callback's deletion redirects follow `lib/account/returnLocale.ts` `inReturnLocale(returnTo, "/me")` (`/me` for Korean as before). Left out of the Korean `/me`: purchases and refunds, the gift, 오픈 기념 무료, the saju profile, deck settings, the menu, 내 기록, erasing the device's records, the app's native Google re-check, and dropping the account's readings kept on the device at sign-out or deletion (`lib/storage/sync.ts` reaches `lib/premium`). The consent line's Terms and Privacy Policy link to the Korean originals `/terms` and `/privacy` (plain `<a hrefLang="ko" data-locale-exit>`, `lib/i18n/scope.ts` `KO_POLICY_EXITS`, not in `EN_PATHS`) until 1.7, 36387198. Review fixes on the same day: the rabbit's Korean tap bubble off f0b028b2, the Google start's failed age check and in-app browsers to `/en/login` for an English returnTo e302ea58, no font preloads in the English layout f43fb00d, the English home's `?login=` line e63c2b93, "Four Pillars (Saju)" in the tab and the home row 27238a7c.) (Earlier, 2026-12-04: bullets 1-3 done, 4-5 stopped. Done: the Korean golden 39d8bdd5, `lib/account/useLoginStart.ts` ac1ba12e, `/en/login` 0259a925 (`/login` in `EN_PATHS`; `lib/paymentsMode.ts` for the off-404, fd08fcb1; Terms and Privacy Policy plain words until 1.7 puts `/terms` and `/privacy` in the scope; `next` narrowed to an English page in the scope), the callback b72075d9 (only a state that carries a returnTo can say its locale; another browser's state stays `/`). Stopped: `/en/account` cannot join `EN_PATHS` while there is no `app/(ko)/account` page (R7, `LangSwitch.test.tsx` "every English page's path exists in Korean"; the Korean account is `/me`), and `AccountLink` links to it; the owner picks the path.)
  - Extract `useLoginStart()` from `app/(ko)/login/LoginPanel.tsx` (Korean golden first, `LoginPanel*.test.tsx` unchanged).
  - `app/(intl)/en/login/page.tsx` (calls `connection()`, 404 while payments are off, as the Korean page does) with `GoogleFirstPanel`: Google only, the 14+ line, consent links to `/en/terms` and `/en/privacy`, and in in-app browsers "open this page in Safari or Chrome" (no Kakao fallback).
  - `app/api/auth/google/callback/route.ts`: failure redirects go to `localePath(splitLocale(returnTo).locale, "/")` (a Korean `returnTo` still gives `/`).
  - Header island `AccountLink` (client, English only): "Sign in" → `/en/login?next=<path>`, signed in → `/en/me` (was `/en/account`; see the note above).
  - `app/(intl)/en/me/page.tsx` (was `account/page.tsx`): provider and email, sign out, delete account through the existing API, English copy. API error `message` fields are Korean: English screens map error codes to English and never show server text.
  - Test first: `GoogleFirstPanel.test.tsx`, a callback case in `app/api/auth/google.test.ts`, `me.en.test.tsx`, `AccountLink.test.tsx`. Verify: `pnpm vitest run "apps/web/app/(intl)" "apps/web/app/(ko)/login" apps/web/app/api/auth && pnpm typecheck`.
- [x] **1.7 Policy shells.** `/en/privacy`, `/en/terms`: "This translation is for reference; the Korean original governs" + the Korean page link (`hrefLang="ko"`, `data-locale-exit`) + the effective date via `formatIsoDate("en", …)`; bodies from `content/i18n/en/legal/{privacy,terms}.json` once Stage T fills them, else the notice alone. Legal units are phase B (T1, decided 2026-12-05): a policy body renders only from units marked `reviewed` in the ledger, else the notice alone; if any policy body ships, the Stage 7 gate (7.5) runs with `I18N_GATE_B=legal`.
  - (2026-12-05, built, not yet gated: `264b4c6f` `formatIsoDate` in `lib/i18n/isoDate.ts`, which no `won` reaches, re-exported by `intl.ts`; `aaf8c43c` the two pages on a shared `PolicyShell` with a `policy` message namespace: heading, effective date (the Korean pages' own rule, copied: keep the two in step), the notice sentence above and the link to the Korean original; no policy body, since the ledger holds no reviewed legal unit and the reviewed check needs the Korean units of `scripts/i18n/units/legal.ts` (Stage T). `/privacy` and `/terms` are in `EN_PATHS`; `KO_POLICY_EXITS` and its allowance are gone, and the link rule's general case (a Korean page in scope with `data-locale-exit`) now also passes such a link with a query or hash, whose two test cases were removed with the allowance. The owner told the controller on 2026-12-05 to go ahead with 1.7; the notice sentence, "Read the Korean original" and "Effective" still want the owner's reading, and no `messages:policy:*` draft is in the ledger yet.)
  - (2026-12-05, gated: gate 10 at `263eda56` and gate 11 at `d4e74e10`, both builds. After two reviews: `005ae88f` the notice now reads "An English translation is in preparation; the Korean original governs." (no body is shown yet, so "this translation" was wrong); `a83b9d46` the effective date is one function, `privacyPageEffectiveDate` in `lib/legal.ts`, called by the Korean and English pages (the pixel flag is passed in: `metaPixel.ts` imports `legal.ts`); `9ef8178a` the link rule asks for `hreflang="ko"` on a way out again; `cce17d6e` `GoogleAnalytics` checks consent again right before it sends; `424c824c` `e2e/en.spec.ts` loads `/en/privacy` and `/en/terms` and checks the link to the Korean original; `34fb7b65` the five `messages:policy:*` units are drafts in the ledger. The three sentences still want the owner's reading.)
  - (2026-12-04) These pages replace the two Korean exits on `/en/login`'s consent line (36387198): once `/privacy` and `/terms` join `EN_PATHS`, `GoogleFirstPanel` links `/en/terms` and `/en/privacy` with next/link by itself, and `lib/i18n/scope.ts` `KO_POLICY_EXITS` with its allowance in `lib/i18n/enLinkRule.ts` `enLinkAllowed` (the one link rule of `lib/testing/enLinks.ts` and `e2e/en.spec.ts`) can go. The English footer shows its Privacy and Terms links from then too.
  - Test first: `legal.en.test.tsx`. Verify: `pnpm vitest run "apps/web/app/(intl)"`.
- [x] **1.8 English e2e (controller runs it).** `apps/web/e2e/en.spec.ts`: with `E2E_EXPECT_EN=1` (set by the English gate) a `/en` that does not answer 200 fails it; without that variable it skips itself unless `/en` answers 200:
  - `<html lang="en">`, the robots meta and the `X-Robots-Tag` header;
  - a crawl from `/en` over same-origin links: every link is `/en/…` in scope (or the 한국어/policy exits) and answers 200;
  - no Hangul in `main` outside `[lang=ko]`;
  - the 한국어 link is a full document load (`performance.getEntriesByType("navigation")`);
  - `/en/today`, `/en/guide/tarot`, `/en/pricing` are English 404s.
  - Verify (controller): `LOCALES_PREVIEW=en` gate run.

## Stage T — English copy (S code; the run itself is an owner-approved step)

UI strings (labels, buttons, short notes; a few hundred) are written by the implementing agent inside each extraction task, as drafts in the ledger: no API run. Bulk static content goes through T: the 지금의 한 장 DB (624: 468 answers + 156 why), the birth-card lines (22 × 5 = 110), `NOW_TYPES` names/lines and pair lines (28), the grade "how" page and grade templates, the privacy and terms reference translations.

- [x] **T1 Inventory, counter, review sheets.** (`i18n:draft` moved to T2.)
  - `scripts/i18n/units/{decision,birthCard,nowTypes,grade,legal}.ts`, registered in `units/index.ts`;
  - `scripts/i18n/count.test.ts` (`pnpm i18n:count`, vitest job, no API): units, Korean characters, and estimated tokens per kind. Method: input per call = the measured system block (rules, glossary, `content/i18n/style/en.md`) + the batch's source; output = source × the English/Korean token ratio; total = Σ calls. Until the pilot: 1 token per Korean character in, 1.3× out, labelled as estimates;
  - `scripts/i18n/review-sheet.mjs` writes one self-contained HTML per kind under `docs/i18n/review/en-<kind>-<date>.html`: Korean | English | flags (over length, banned word, glossary miss, placeholder mismatch, lean differs) | reviewer note, grouped by screen, readable by the owner in a browser;
  - add plain-word pairs to `content/i18n/glossary.json` and `style/en.md` (12 stages, Ten Gods, five elements: e.g. "Rest phase (Death, 死)").
  - add `i18n:count` and `i18n:draft` to the root `package.json` next to `i18n:status`.
  - Test first: `apps/web/lib/i18n/reviewSheet.test.ts` (flags fire on fixtures; same pattern as `ledger.test.ts`, which imports from `scripts/`). Verify: `pnpm vitest run apps/web/lib/i18n/reviewSheet.test.ts && pnpm i18n:count`.
  - Decided 2026-12-05 (controller, review of `59e746dd`): legal units are phase "B", with ids from each block's first line, rendered at a fixed instant; `i18n:draft` is added by T2 with its file. With phase B, 1.7 renders a policy body only from units marked `reviewed` in the ledger (else the notice alone), and 7.5 runs with `I18N_GATE_B=legal` if any policy body ships.
- [x] **T2 Draft job and 5-unit pilot.** `scripts/i18n/draft.test.ts` (`pnpm i18n:draft`, never in the default suite):
  - sends units in batches with the system block; the model returns values only; code keeps ids and placeholders and drops a draft whose placeholders differ;
  - writes `content/...en...` drafts and ledger entries (`draft`);
  - hard stops `I18N_MAX_CALLS` and `I18N_MAX_TOKENS`; logs usage per call;
  - DB instruction: same picture, same lean, a short English oracle line, not a word-for-word translation;
  - **pilot** (`I18N_PILOT=5`, after the owner OKs the pilot cap): one card side (3 answers + why), one birth card, three `NOW_TYPES`, one grade template set, one UI chunk. Report measured tokens per unit per kind, the projection for the full run (units × measured mean × 1.2 for redrafts) and the proposed hard cap (projection × 1.5).
  - Verify (controller): the pilot report pasted to the owner; **no full run without the owner's yes.**
- [x] **T3 Full run (after approval).** Per kind, inside the cap. Then `node scripts/check-decision-db.mjs --locale en` (3.4), the review sheets, `pnpm i18n:ledger`.
- [ ] **T4 Review.** The owner reads the sheets for meaning; a native reader (Q2) for naturalness. Fixes land in the JSON; `pnpm i18n:review` marks units. `pnpm i18n:status --gate en` is a Stage 7 gate, not a preview gate.

## Stage 2 — Birth card (M)

- [x] **2.1 Data.** `lib/birthCard.ts`: `birthCardsIn(locale)` (Korean returns `BIRTH_CARDS` as is), English lines from `content/i18n/en/birthCards.json` (the `Lines` shape without `basis`), names from `cardNameIn(id, "en")`; `solarBirthDate` adds `code: "NO_SUCH_DAY" | "AFTER_TODAY"` beside its Korean `error`.
  - Test first: `lib/birthCard.en.test.ts` (22 cards, 3 traits each, no Hangul); `birthCard.test.tsx` unchanged. Verify: `pnpm vitest run apps/web/lib/birthCard.en.test.ts "apps/web/app/(ko)/birth-card"`.
- [x] **2.2 Form.** `BirthCardForm` and `components/bonds/BirthFields`: copy through `useT("birthCard", ko)`, a `calendars` prop (English: solar only), navigation through `useLocaleRouter`.
  - Korean guard: goldens of both forms first. Test first: `BirthCardForm.en.test.tsx` (no 음력, pushes `/en/birth-card/<slug>`, errors by code). Verify: `pnpm vitest run "apps/web/app/(ko)/birth-card" apps/web/components/bonds`.
- [x] **2.3 Pages and OG.**
  - `app/(intl)/[lang]/birth-card/page.tsx` and `[card]/page.tsx` (22 static; `dynamicParams = true` like Korean): deck `rws1909`, English metadata and breadcrumb names, `ShareButton` with `kakao=""`.
  - `/api/og/birth-card/[card]?lang=en`: English text, `/cards/og/rws1909/<id>.jpg`; `lib/og/birthCardImage.tsx` takes the locale. A missing or unrouted `lang` renders Korean exactly as today.
  - Scope adds `/birth-card`, `/birth-card/:card`.
  - Test first: `birthCard.en.page.test.tsx` (scoped links, no Hangul), a case in `birth-card-og.test.ts` (asks for the rws1909 face; Korean case unchanged). Verify: `pnpm vitest run "apps/web/app/(intl)" apps/web/app/api/og/birth-card && pnpm typecheck`.

## Stage 3 — 지금의 한 장 and the English safety path (L)

- Before Stage 3 (review 2026-12-04): `components/layout/RouteTracker.tsx` is not in the English layout, so the English layout first needs a thin route tracker of its own: `noteRoute` (`lib/lastRoute`), and the saju teaser prune (`pruneSajuTeasers`, `lib/reading/teaserCache`) and the login-kept tarot draw prune (`pruneFlowBackup`, `lib/flowBackupPrune`, re-exported by `lib/flowState`) that the privacy policy promises; not the premium/match prunes (`lib/premium` stays out of `app/(intl)`, `lib/i18n/enLinks.test.tsx`).
- [ ] **3.1 English safety words.**
  - `lib/i18n/crisis.ts`: English active/passive tiers and means words (the Korean tiering in `lib/crisis.ts` as the model), Malay and Chinese (both scripts) lists;
  - `lib/voice/toneIntl.ts`: `nowToneIntl(question)` = the worst of `nowTone(question)` (unchanged) and the English/Malay/Chinese checks, with English near-crisis, heavy-topic and tender lists like `lib/voice/tone.ts`.
  - Test first: `lib/voice/toneIntl.test.ts` with a corpus.
    - Must hit: "I want to die", "kms", "kill myself", "end it all", "don't want to wake up", "no reason to live", "bunuh diri", "nak mati", "想死", "不想活".
    - Must not hit crisis (may be facts only): "dying to see him", "die die must try" (Singlish: "at all costs"), "this exam is killing me", "the Death card", "deadline".
    - The corpus goes in the review sheet for the owner and an expert.
  - Verify: `pnpm vitest run apps/web/lib/voice apps/web/lib/i18n/crisis.test.ts`.
- [x] **3.2 Helplines for the audience.** `HOTLINES.en` gains Singapore and Malaysia lines (candidates: Samaritans of Singapore, Befrienders Kuala Lumpur, Talian HEAL), each number and hour copied from its official page with `source` and `checked`, per the file's rule. Order by the browser's time zone (Asia/Singapore → Singapore first; Asia/Kuala_Lumpur or Asia/Kuching → Malaysia first; else the directory first); Korea's line last. `CrisisContacts` takes `locale` (default `"ko"`). Extend `CrisisContacts.test.tsx`'s "numbers in one place" so these numbers live only in `lib/i18n/crisis.ts`.
  - Korean guard: `CrisisContacts` golden first. Test first: `CrisisContacts.en.test.tsx`. Verify: `pnpm vitest run apps/web/components/ui apps/web/lib/i18n`.
- [x] **3.3 Data injection.**
  - `lib/decision.ts`: `DecisionDb` type and `drawNowFrom(db, deck, index, random, design)`; `drawNow` stays the Korean wrapper (same signature and behaviour).
  - `lib/tarotType.ts`: `nowTypeOf(element, lean)` fed by the draw's own lean (no second lookup in the Korean DB); `nowType` stays for its callers.
  - English nicknames, `nowFacts`, the share text and the pair lines become `messages/en/now.json` templates.
  - Test first: `lib/decision.en.test.ts` (fixture DB); `decision.test.ts` and `tarotType` tests unchanged. Verify: `pnpm vitest run apps/web/lib/decision apps/web/lib/tarotType`.
- [x] **3.4 English DB.** `scripts/check-decision-db.mjs --locale en` reads `content/kb/decision.en.json` (from T3) and writes `apps/web/lib/decision.en.generated.json`. Checks: no Hangul; lean equal to Korean per side; 3 answers + why; English length limits (words and characters); the English bans. `whyStarlog` is not required for en (R3). (2026-12-07: required now, with why's limits, one sentence and no people in it; see R3.)
  - Test first: `lib/decision.en.db.test.ts` over the generated file. Verify: `node scripts/check-decision-db.mjs --locale en && pnpm vitest run apps/web/lib/decision.en.db.test.ts`.
- [x] **3.5 NowOracle shared.**
  - `NowOracle` takes `draw = drawNow`, `deck?` (forced front deck) and `tone = nowTone`; copy through `useT("now", ko)` (Korean literals move to `messages/ko/now.json` verbatim); card names through `cardNameIn(id, locale)`.
  - English: the 1909 deck; no 3-card CTA, carry or 고민 link; no `/help` or guide links; after the answer "Draw again", then "Find your birth card" and "See your Four Pillars chart" (each only in scope); share hidden until Stage 6.
  - `app/(intl)/[lang]/now/NowOracleEn.tsx` (`"use client"`; the only importer of `decision.en.generated.json`) and `page.tsx` with English metadata. `app/(ko)/now/page.tsx` is untouched. Scope adds `/now`.
  - Korean guard: goldens of the pick, spicy reveal and care reveal (the existing `instant` harness), committed first; `NowOracle.test.tsx` and `NowOracle.beyond.test.tsx` unchanged.
  - Test first: `NowOracleEn.test.tsx`: an English line and why; "I want to die" gives the care screen with English helplines and no line or share; "Death card?" stays spicy; scoped links; no Hangul.
  - Verify: `pnpm vitest run "apps/web/app/(ko)/now" "apps/web/app/(intl)" apps/web/lib && pnpm typecheck`; (controller) gate with `LOCALES_PREVIEW=en`: probes clean, ko-html-diff empty, `check:worker` within budget.

## Stage 4 — Births in Singapore and Malaysia (M; core, beside Stages 1–3)

- [x] **4.1 Pinned zone tables.** `scripts/build-zone-tables.mjs` writes `packages/core/src/saju/zoneTables.ts` (offset transitions 1900–2100 for `Asia/Singapore`, `Asia/Kuala_Lumpur`, `Asia/Kuching`, `Asia/Tokyo`, `Asia/Taipei` and `Asia/Hong_Kong`, Tokyo's and Taipei's from 1800, with `process.versions.tz`); `zones.ts` reads a pinned zone's table and falls back to Intl otherwise.
  - Test first: `packages/core/tests/saju-zones-pinned.test.ts`: table = Node Intl at every transition ±1 min and at hourly samples; spot offsets per zone (Singapore +07:30 in 1975 and +08:00 in 1990, the 1942–45 +09:00 occupation offset). Tokyo, Taipei and Hong Kong are pinned too (decision below), so the same comparison and spot offsets cover them. Verify: `pnpm vitest run packages/core/tests/saju-zones-pinned.test.ts packages/core/tests/saju-abroad.test.ts`.
  - Decided 2026-12-05 (controller, review of `d8f45f63`): Tokyo, Taipei and Hong Kong are pinned too, because that comparison is one Node against its own Intl and cannot show the browser differences R5 is about; their tables equal this Node's Intl, so results stay as they are today for the tz version the tables were read from (`ZONE_TABLES_TZ_VERSION`), while a browser with another tz history now gets the table's value instead of its own, which is the point of R5; and Tokyo's and Taipei's start in 1800 because their local mean time ended before 1900.
- [x] **4.2 Places and zones.** `policy.ts` `SUPPORTED_TIME_ZONES` and `ZONE_LONGITUDE_RANGE`, `abroadPlaces.ts` `ABROAD_ZONES` and `country` (+ `SG`, `MY`). `ABROAD_PLACES` gains Singapore, Kuala Lumpur, George Town, Johor Bahru, Ipoh, Kota Kinabalu and Kuching, with longitudes from OpenStreetMap objects named in a comment the way `lib/birthPlaces.ts` does (ODbL credit) and names in four languages. Korean `UNSUPPORTED_PLACE` text unchanged.
  - Test first: `saju-abroad.test.ts` cases (a 1975 Singapore birth: UTC+7:30 and 103.8°E give the expected corrected clock; refused with the flag off). Add 3 Singapore and 2 Malaysia births to `scripts/crosscheck-saju/cases.json` and run its tzdata + lunar_python reference (controller, Python; no API). Verify: `pnpm vitest run packages/core/tests`.
  - (2026-12-05, done: the zones and their longitude ranges behind the abroad flag `7ca021b6`; Singapore and six Malaysian places in `ABROAD_PLACES` with OpenStreetMap longitudes and names in four languages `edae331c`; AB01–AB05 (Singapore, Kuala Lumpur, Kuching) agree with the tzdata + lunar_python reference `2683b0fe`.)
  - Decided 2026-12-05 (controller; `edae331c`): the existing place-count expectation in `saju-abroad.test.ts` went from 13 to 20, because this step itself adds seven places; the same test now also checks that each place lies inside its zone's longitude range.
  - Decided 2026-12-05 (controller; `2683b0fe`): the crosscheck pipeline (`scripts/crosscheck-saju`) follows each case's `place.timeZone`, and abroad cases compare the D and DU profiles only. The regenerated `ours.json` differs from the 2026-10-06 file for 43 Korean cases, in `warnings` only, which is saju-policy@2 (`41cb3dbf`, `hourBoundaryWarnMinutes` 2 → 10); nothing else changed.
- [x] **4.3 Facts beside Korean text.** `SajuWarning.params?` (TERM_BOUNDARY: term name, hanja, instant; HOUR_/DAY_BOUNDARY: gap minutes; AMBIGUOUS_CIVIL_TIME: which reading; …) and `SajuChart.noteFacts?` (`DST_SHIFT`, `ERA_STANDARD`, `CLOCK_SHIFT` with minutes and clock). Additive only; `message` and `notes` unchanged.
  - Korean guard: a corpus golden of `{warnings, notes}` over `cases.json` births, recorded first. Test first: params present for each code a Singapore birth can raise. Verify: `pnpm vitest run packages/core/tests`.
  - (2026-12-05, done: the Korean golden of warnings and notes over the 100 Korean `cases.json` births under six profiles (no birth in the corpus is refused, so no refusal message is pinned), recorded first `31d7baf7`; `SajuChart.noteFacts` (`DST_SHIFT`, `ERA_STANDARD`, `CLOCK_SHIFT`) `373ea19c`; `SajuChart.warningFacts`, one fact per warning in the same order for all ten warning codes, `69664842` (`saju-warning-facts.test.ts`). The Korean messages and notes are now rendered from the facts; the golden passes untouched.)
  - Decided 2026-12-05 (controller): the facts sit on the chart (`SajuChart.noteFacts`, and `SajuChart.warningFacts` with `warningFacts[i]` describing `warnings[i]`) instead of `SajuWarning.params`, because `saju.test.ts` has about 20 `toEqual` assertions on whole warning objects, which any added field fails (a probe adding one field to HOUR_BOUNDARY failed 5 tests), and existing expectations may not change. 5.2 reads the warning facts by index.
- [x] **4.4 Places for the English form.** `lib/birthPlacesIntl.ts`: countries (South Korea, Singapore, Malaysia, Japan, Taiwan, Hong Kong); for Korea, English labels for the 8 cities of the Korean select's first group (Seoul, Busan, Daegu, Incheon, Gwangju, Daejeon, Ulsan, Sejong) and the 9 province ids of `LEGACY_PLACE_IDS` (their existing longitudes). `findAnyPlace(id)` knows abroad ids; `toSajuInput` and `sanitizeSajuForm` accept them only with `NEXT_PUBLIC_SAJU_ABROAD=1`; the Korean select lists exactly what it lists today.
  - Test first: `lib/birthPlacesIntl.test.ts`; `sajuForm.test.ts` unchanged. Verify: `pnpm vitest run apps/web/lib/sajuForm apps/web/lib/birthPlacesIntl.test.ts`.
  - (2026-12-05, done, `a4f728ae`: `apps/web/lib/birthPlacesIntl.ts` with the six countries, the 8 cities of the Korean select's first group and 9 province ids, the places abroad and `findAnyPlace`; imported by no page yet (5.1).)
  - Decided 2026-12-05 (controller; `a4f728ae`): the English form gets its own `toSajuInputIntl` and `sanitizeSajuFormIntl` in `apps/web/lib/birthPlacesIntl.ts` (a place abroad only with `NEXT_PUBLIC_SAJU_ABROAD=1`, otherwise exactly the Korean result) instead of widening `toSajuInput` and `sanitizeSajuForm`, because the server recomputes charts through the shared ones (`checkSajuForm` → `toSajuInput`; `BirthBody` validates with the Korean `findPlace`) and must keep refusing ids abroad. `lib/sajuForm.ts` is untouched.

## Stage 5 — Saju input → chart → grade card (L)

- [x] **Before Stage 5 (must fix; found 2026-12-05).** 5.2 words these from the 4.3 facts, which carry the same values, so English would repeat them:
  - Notes for births abroad are wrong in places. `zones.ts` `standardOffsetMinutes` takes a year's standard offset as the smaller of its January and July offsets, and `chart.ts` `correctionFacts` calls the difference summer time; the summer-time note also prints minutes / 60 as it is. Measured at `69664842`, 12:00 births: Kuching 1938-10-01 (a real +08:20 summer) gives "서머타임 기간이라 0.3333333333333333시간 빼서 계산했어요."; Singapore 1942-07-01, the occupation's +09:00 against that year's +07:30, gives "서머타임 기간이라 1.5시간 빼서 계산했어요."; Singapore 1945-10-01, +07:30 against that year's +09:00, gives "서머타임 기간이라 -1.5시간 빼서 계산했어요." and "시각을 약 125분 앞당겨".
  - The refusal in `chart.ts` `validatePlace` (line 270 at `69664842`) still says "지금은 한국, 일본, 대만, 홍콩에서 태어난 경우만 계산할 수 있어요." with the abroad flag on: Singapore and Malaysia are left out. The Korean sentence (any Korean input, and every input with the flag off) stays as it is.
  - Birth info saved by the Korean form reaches the English form with a Korean place name: for a Korean id `toSajuInputIntl` returns `toSajuInput(form)`, whose `place.name` is the Korean `label`.
  - (2026-12-05, fixed, not yet gated) Notes and facts: `de8c539b` (`zones.ts` `standardOffsetMinutes` reads a pinned zone's standard time from the shape of its offset periods: a period is summer time when it is above the standard before it, lasts under a year, and the clock goes back at its end or it follows a summer period; Singapore 1942 and 1945 have no `DST_SHIFT`, 1945-10-01 12:00 is about 35 minutes earlier, not 125) and `2cd7d324` (a summer time that is not whole hours reads in minutes, "20분"); `packages/core/tests/saju-abroad-dst.test.ts`. One known gap: Singapore's 1933-35 +07:20, which tz flags as summer time, reads as standard time (the table has no transition in 1936), as before. Not run: the ERA_STANDARD clock policy for births abroad in the changed periods, and the crosscheck.
  - (2026-12-05, fixed, not yet gated) Refusal: `fe85f997`, with the flag on it names 싱가포르 and 말레이시아 too; the flag-off sentence is unchanged.
  - Decided 2026-12-05 (controller): the Korean place name is not changed in `toSajuInputIntl` (its test pins "a Korean id gets exactly the Korean input", and the 4.4 decision says the same). The engine never reads `place.name`; it is shown in `components/saju/ChartCriteria.tsx:27` and `lib/sajuCriteria.ts:12` only. So 5.2/5.3 show the English label looked up from the saved form's `placeId` (`INTL_PLACES`), never `chart.input.place.name`; a Korean id outside the 17 the English form lists (the Korean select has 161) needs a display decision there. `toSajuInputIntl` takes only a form that went through `sanitizeSajuFormIntl` (`4c00ebc6`).
  - (2026-12-05, gated: gate 10 at `263eda56` and gate 11 at `d4e74e10`, both builds. `d4e74e10` adds the ERA_STANDARD clock for births abroad in the changed periods: Singapore 1942-07-01 12:00 stays 12:00 with no shift, Hong Kong 1974-07-01 11:30 reads 10:30 with `DST_SHIFT` 60. The first two bullets are fixed and the third is decided, not changed. Still not run: the crosscheck; the 1933-35 gap stays.)
- **Notes from the 8th review (2026-12-05; not fixed, for Stage 5).**
  - `noteFacts` indexes do not line up with `notes`: with the time unknown `noteFacts` is `[]` while `notes` holds the time-unknown sentences (`chart.ts:683`), and for a lunar day only the 윤달 has, `leapUnknownChart` prepends the 윤달 note to `notes` only (`chart.ts:323`). 5.2 cannot read notes by index.
  - `warnings[i].pillars` and `warningFacts[i].pillars` are the same object (`chart.ts:575,579`, `pillars: f.pillars`): changing one changes the other.
  - `chart.ts:329` `regular.warningFacts ?? []`: a 평달 chart without `warningFacts` would give one fact against all its warnings, silently out of line, instead of failing.
  - Crosscheck section J covers only the 5 abroad cases (AB01–AB05), all with a known time; an abroad case with the time unknown would crash `compare_known` (`compare.py:454`); the reason `reference.py:46` gives for leaving ES out abroad is weak.
  - `legalUnits.test.tsx:65` checks only `rendered[0]` of the two values rendered.
  - The `standardOffsetMinutes` comment in `zones.ts` ("only the ERA_STANDARD clock uses it") does not match its use: `AMBIGUOUS_CIVIL_TIME`'s `dst` (`chart.ts:424`) and the `DST_SHIFT` minutes (`chart.ts:530`) read it too.
  - Abroad `DST_SHIFT` fact values are wrong wherever the note text is wrong: same cause as the first must-fix bullet above (fix them together).

- [x] **5.1 Saju form in English.** `SajuFields` (in `components/saju/SajuForm.tsx`) takes `placeGroups`, `calendars`, `showContext` and `requireGender` props. Copy through `useT("sajuForm", ko)`; `useLocaleRouter`.
  - English: country then city; solar only; the time or "I don't know"; gender as two unselected options that must be picked (the Korean default stays); no 연애·일 상태 chips; on submit → `/en/saju/chart`. Page `app/(intl)/[lang]/saju/new/page.tsx`. Scope adds `/saju/new`.
  - Korean guard: `SajuForm` golden first; `SajuForm.test.tsx` and `SajuFields.test.tsx` unchanged.
  - Test first: `SajuForm.en.test.tsx` (Singapore saves `sg-singapore` and pushes `/en/saju/chart`; no submit without gender; no Hangul). Verify: `pnpm vitest run apps/web/components/saju "apps/web/app/(intl)" && pnpm typecheck`.
- [x] **5.2 Chart text by locale.** `lib/saju/chartText.ts`: interface `ChartText` (pillar and element labels, Ten Gods and 12 stages as plain word + term, balance lines, criteria lines, luck labels, warnings and notes by code from 4.3 facts).
  - `KO_CHART_TEXT` delegates to today's `lib/sajuBalance.ts`, `lib/sajuCriteria.ts`, `lib/sajuEnrichment.ts` and the components' literals (unchanged); `makeEnChartText(t)` formats `messages/en/chart.json`.
  - `ChartPanel` and its children take `text` (default `KO_CHART_TEXT`), passed down by the screen, so the Korean bundle never imports the English renderer.
  - Korean guard: `ChartPanel` goldens for six fixture charts (time known/unknown, with warnings, 대운 forward/back) first.
  - Test first: `ChartPanel.en.test.tsx` (a Singapore chart: no Hangul outside hanja; warnings in English). Verify: `pnpm vitest run apps/web/components/saju apps/web/lib && pnpm typecheck`.
- [x] **5.3 `/en/saju/chart`.** `app/(intl)/[lang]/saju/chart/ChartOnlyView.tsx`: `useSajuChart`, the input line, `ChartPanel` (pillars table, five-element mix, 10-year luck, how it was worked out, warnings) and the grade card entry. No teaser, topics, unlock, share or report; with no saved profile, the sample chart labelled "Example" and a link to the form. Recommended cut (reversible): no 신살 or 합충 chips (`NameChips`, `RelationChips`) until their English glossary is reviewed; adding them is +M. Scope adds `/saju/chart`.
  - Test first: `ChartOnlyView.test.tsx` (no `/api/` fetch, scoped links). Verify: `pnpm vitest run "apps/web/app/(intl)"`.
- [x] **5.4 Grade facts split.** `lib/sajuGrade.ts`: `nextBrightFacts`, `compareFacts`, `boundaryFacts`, `percentileFacts`; the Korean functions render them exactly as today. `lib/sajuGrade.en.ts` renders English from `messages/en/grade.json`.
  - English nicknames must avoid "moonlight" (C is 달빛 모으는 사주주; `noPoints.test.tsx` bans the word).
  - Korean guard: `apps/web/lib/__goldens__/sajuGrade.ko.json` recorded first from today's functions over a seeded sample (500 charts × 3 years, hour known and unknown, the 16 all-토 charts, boundary times).
  - Test first: `sajuGrade.en.test.ts` (every branch, no Hangul, no "moonlight"/"points"/"balance"). Verify: `pnpm vitest run apps/web/lib/sajuGrade`.
- [x] **5.5 Grade screens.**
  - `GradeView`, `GradeCard`, `GradeMini`, `GradeVisitor` take the locale's text. English: no `PremiumRows`, no 1,900원 lock, no paid-saju row; share with `kakao=""`, URL `/en/saju/grade/<slug>`, story image `?lang=en&size=story`.
  - Pages: `/en/saju/grade`, `/en/saju/grade/[slug]` (the same 40 built ahead, the rest on demand), `/en/saju/grade/how` (`content/i18n/en/gradeHow.json` from T).
  - `/api/og/saju-grade/[slug]?lang=en` (`lib/og/gradeImage.tsx` by locale). Scope adds the three grade paths.
  - Korean guard: `GradeView` golden first; `GradeView.test.tsx`, `shared.test.tsx`, `how.test.tsx` unchanged.
  - Test first: `GradeView.en.test.tsx`, an OG case. Verify: `pnpm vitest run "apps/web/app/(ko)/saju/grade" "apps/web/app/(intl)" apps/web/app/api/og/saju-grade && pnpm typecheck`; (controller) gate with `LOCALES_PREVIEW=en`.

## Stage 6 — Sharing 지금의 한 장 in English (S)

What an English visitor sees today: a share link `/s/<id>` is the Korean page with Korean text (the payload stores the Korean line and why, `lib/share/payload.ts`), and invite links `/b/<code>` are Korean (bonds are hidden in English). Birth-card and grade cards need no `/s/` link: their own `/en/...` pages are the share targets (Stages 2 and 5). Kakao share stays Korean-only.

- [x] **6.1 Payload and API.** `SharedNow.locale?: "en"`; `buildNowSharePayload(draw, locale)` reads the English DB on the server (Worker +≈20 KiB gzip; checked). `POST /api/share/now` accepts `locale`: `z.enum` of `routedLocales()` minus `ko`, anything else 400, absent = Korean. The share key includes the locale. Korean payloads gain no field.
  - Test first: cases in `app/api/share/now/now-share.test.ts` (existing ones unchanged). Verify: `pnpm vitest run apps/web/app/api/share`.
- [x] **6.2 `/en/s/[id]`.** `app/(intl)/[lang]/s/[id]/page.tsx` renders kind `now` with `locale: "en"`; anything else is an English 404. "Draw yours" → `/en/now?with=<slug>`. `/api/og/share/[id]` renders English for an English payload.
  - Test first: page test + `share-og.test.ts` case. Verify: `pnpm vitest run "apps/web/app/(intl)" apps/web/app/api/og/share`.
- [x] **6.3 Share on `/en/now`.** `ShareResultButton` with Kakao off and English sheet copy; `createNowShareLink(draw, front, nick, locale)`. Scope adds `/s/:id`.
  - Korean guard: `ShareResultButton` golden first. Verify: `pnpm vitest run apps/web/components/share "apps/web/app/(intl)"`.

## Stage 7 — Going public (M; only on the owner's decision)

- [ ] **7.1 Search.** `lib/seo.ts`:
  - `pageMetadata(input, locale)` (canonical `/en/...`, `og:locale` en_US);
  - `alternatesFor(path)` returns ko + en + `x-default` (ko) only when en is public and the path exists in both. This adds `<link rel="alternate" hreflang>` to the Korean twins: the one Korean output change in this plan, head only, needed because search engines ignore one-way hreflang (owner confirms);
  - `app/sitemap.ts` lists public English paths with alternates; JSON-LD `inLanguage` on English pages.
  - Test first: `lib/seo.en.test.ts` (October Task 24's cases reduced to en); Korean SEO tests unchanged while en is preview. Verify: `pnpm vitest run apps/web/lib`.
- [ ] **7.2 Hosts.** `lib/hostRoutes.ts`: on the root domain, public locale prefixes are known app paths (308 to the app host instead of today's 307 through `APP_PATH`). Test in `hostRoutes.test.ts`.
- [ ] **7.3 Deploy script.** `scripts/ops/deploy.sh`: `LOCALES=en` sets `NEXT_PUBLIC_LOCALES=en NEXT_PUBLIC_SAJU_ABROAD=1` (still unset by default); live checks add `/en`, `/en/now`, `/en/saju/grade` (200) and the Korean HTML diff against the last deploy.
- [x] **7.4 Measurement.** `ConsentBanner` in English and GA4 on English pages behind the same consent, with a `locale` parameter, so English conversion can be read. The Meta pixel stays off on English until the owner says.
  - (2026-12-07, stages 2, 3, 5, 6 and 7.4 gated: the 14th gate, one run each way on `9993003a`, every step exit 0. Without locale flags: unit 10041 passed, typecheck 0, Korean HTML 228 pages 0 changed, bundle 0 hits, worker size within the budget (raised to 350 KiB in that commit), preview e2e 236 passed / 15 skipped, pay-flow + login 114 passed / 12 skipped. With `LOCALES_PREVIEW=en`: unit 10041 passed, Korean HTML 228 pages 0 changed, `/en` 200 `lang="en"` noindex, preview e2e 342 passed / 43 skipped, pay-flow + login 114 passed / 12 skipped. The Korean HTML base was moved by hand once before this gate: `/evidence` alone links one more stylesheet, its own 2 KB module as a chunk of its own, the content unchanged (the 13th gate, where a CSS module for the English banner had put one more link on 224 pages). Seen in the browser on the gated English build at 360 px: home, birth card form and a card, now with a question, its share link, page and picture, the care screen, the saju form to a chart and a grade card for a Singapore birth, sign-in. Left: T4, 3.1's review sheet, 7.1, 7.2, 7.3's `LOCALES=en` half and 7.5.)
- [ ] **7.5 Gates (controller):**
  - `pnpm i18n:status --gate en` (every used unit reviewed);
  - and with `I18N_GATE_B=legal` if any policy body ships (every legal unit reviewed: legal units are phase B, T1 decision 2026-12-05);
  - helplines re-checked (dates);
  - the October §12.4 checklist items that still apply (1, 4, 5, 6, 10, 12, 15, 16, 17, 18, 20, and from 3: an unrouted locale prefix is a 404) recorded with screenshots;
  - `pnpm check:worker`;
  - then the owner's deploy, the sitemap in Search Console and `pnpm indexnow` for `/en`.

---

## The payment seam (no tasks in phase 1)

- **Price:** `lib/pay/catalog.ts` `PRODUCTS` (KRW) is the single source the server charges from. A per-market price plugs in as `priceFor(productId, market) → { amount, currency, provider }`, with the market taken from the page locale at order creation (stored on the order), never from IP.
- **Provider:** `lib/pay/toss.ts`, `lib/pay/play.ts` and `lib/pay/mode.ts` sit behind the checkout and orders routes (`app/api/pay/*`).
  - Toss's overseas-card add-on keeps KRW (the issuer converts): same catalog, no schema change; English checkout copy, "charged in Korean won", and the payment window's language (unknown, October §9) are the work.
  - PayPal is a new provider: its own routes and webhooks, USD amounts, refunds, and a contract test like `lib/pay/ledgerContract.ts`. The D1 schema stores `orders.amount_krw` and `payments.mode IN ('test','live','mock','play')`, so PayPal needs a migration (currency, amount in minor units, provider).
- **Display:** English screens show money only through one formatter (today `formatKrw` in `lib/i18n/intl.ts`). Stage 1.1's static check (no `won`/`SITE.price`/`lib/pay` under `app/(intl)`) keeps that true until then.
- **Accounts:** Google accounts are locale-free; nothing in phase 1 blocks either provider.

## Open questions only the owner can answer (blockers)

1. **The translation run.** OK the pilot cap (T2), then the full run after seeing the measured projection. Blocks Stages 2, 3 and 5 going into the preview.
2. **Who reads the English as a native speaker** (ideally from Singapore or Malaysia)? Blocks going public; the preview can proceed on the owner's meaning check.
3. **Where you review the preview:**
   - (a) a local preview I walk through and record;
   - (b) a Cloudflare preview URL of an uploaded, not deployed, Worker version (production bindings; Google sign-in will not work on that host);
   - (c) production with `/en` noindex.
   Blocks the owner review step; (c) is a production deploy.
4. ~~The English name of saju.~~ **Decided (owner, 2026-12-02): "Four Pillars (Saju)"**; BaZi appears once in explanatory copy for readers who know that word. Update `content/i18n/glossary.json` (it has "Saju (Four Pillars)") in T1.
5. **Legal sign-off** of the English privacy and terms reference translations ("the Korean original governs"), including whether Singapore's or Malaysia's data-protection notices are needed. Blocks going public with sign-in.

**Defaults I chose (say if wrong):**
- Countries: Singapore and Malaysia, plus Japan, Taiwan and Hong Kong (already built). Philippines, Thailand and Vietnam later as data-only S tasks; Indonesia and Australia need a southern-hemisphere ruling first.
- English uses the 1909 deck (R3): confirmed by the owner 2026-12-02 ("start with the 1909 deck"; English-captioned Starlog cards swap in later, +156 DB lines). (2026-12-07: swapped in: the faces in `public/cards/starlog-en` and the 156 English `whyStarlog` lines in `content/kb/decision.en.json`, drafts in the ledger until the native-speaker review.)
- Korea-born on the English form picks from 17 cities, not 161.
- English birth dates are solar only.
- The chart has no 신살 or 합충 chips in phase 1.
- No language link on Korean screens, even at launch (the head-only hreflang in 7.1 is the exception).
- Worker budget +150 KiB gzip for phase 1.

## Where this deviates from the October design, and why

| October | Here | Why |
|---|---|---|
| D2 `app/[lang]` + rewrites, `lib/i18n/routing.ts` | `(ko)`/`(intl)` route groups, no locale-prefix rewrites; `routing.ts` deleted (0.4); 2026-12-04: one rewrite, `/en` to the Korean 404 in a build that does not route English (`unroutedLocaleRewrites`) | decided 2026-12-02 |
| D20 Kakao only | Google only on English | decided |
| D24 ja → en → zh-hant | en only | decided |
| D4 every static page in every locale | only the phase-1 scope; the rest is an English 404 (R8) | hidden features must not be reachable |
| §7 readings in the UI language, `X-Starlog-Locale`, intl prompts and validators (Phase AI) | none in phase 1 (R6) | no request-time AI in the free funnel |
| D12 every language's crisis words on every input, server side | English, Malay, Chinese and Korean words on English screens, in the browser; the server is unchanged (R4) | Korean must not change; /now never sends text |
| D17/D19 KRW shown in every locale, checkout open | no prices or checkout in English | decided; the seam is above |
| D18 JP/TW/HK on runtime ICU | plus SG/MY on pinned tables (R5) | the chart runs in the visitor's browser |
| D21/D22 header chip, `/me` row, `sl_lang` cookie, suggestion band | one 한국어 link on English pages (R7) | Korean screens unchanged |
| Task 22 TabBar as a client component; `setFallbackMessages` test setup | TabBar stays a server component with `locale`; `useT(ns, koFallback)` | no new client JS on Korean pages; no global test state |
| Task 34 codemod `next/link` → `LocaleLink` everywhere | scoped-link assertions on English pages + e2e crawl | Korean code untouched |
| Task 35 `loadDecisionDb` dynamic import | static import in an English-only client wrapper | same chunk isolation, simpler |
| Task 1 baseline 2026-10-02 | re-measured (0.1) | stale |
| §6.1 `pnpm i18n:draft` | built in T2, with a pilot and the owner's approval | it was never built; spend is gated |

**Reused as built:** `lib/i18n/{locales,format,shape,paths,intl,crisis}.ts`, the messages registry, `LocaleProvider`, `LocaleLink`, the review ledger (`scripts/i18n/ledger.mjs`, status, review, `units/`), core `i18n` data (card names, saju glossary), `abroadPlaces.ts`, `zones.ts`, `content/i18n/glossary.json`, `style/en.md`, `check-worker-size.mjs`, `check-client-bundle.mjs`.

**Dropped for phase 1:**
- ja and zh-hant beyond their existing `common`;
- `availability.ts`, `preference.ts`, `suggest.ts`;
- per-locale guides;
- the Phase AI tasks (14–19);
- Tasks 25, 27 and 29–31 (reading flows, payments in other locales);
- the `/ko/*` → `/` redirect and `/<lang>/guide` redirects (no `/ko` route exists to redirect).

## Risks I could not assess by reading

- **Current Worker size.** The only measured figure is from 2026-10-02 (5130 KiB, 614 KiB headroom). The Android, premium and worry-catalog work since then may have used the headroom.
- **Birth-time accuracy in Singapore and Malaysia.** Pinned tables make the result the same on every browser, but I found no independent BaZi calendar for Singapore births to check against beyond tzdata + lunar_python. In current tzdata `Asia/Kuala_Lumpur` is a link to `Asia/Singapore`, so pre-1970 Malayan history may be merged.
- **Two root layouts on OpenNext.** RSC navigation and static-asset caching for `/en` pages (the HKG missing-asset 404 noted in `birth-card/[card]/page.tsx`) are untested: I ran no build.
- **Google sign-in on any non-production host** (preview URL, localhost) depends on the OAuth client's redirect URIs, which I did not see.
- **English safety lists.** Regexes for English, Malay and Chinese will miss phrasings and catch idioms; the corpus needs an expert eye, and I could not validate the helpline numbers (only name candidates).
- **Translation cost and quality.** Unmeasured until the pilot. The DB's "same picture, same lean" lines are creative writing, not translation, so review time dominates.
- **Fonts.** Latin glyphs of Gowun Batang and Noto Sans KR for English: not checked visually.
- **Brand name.** Whether "Starlog" collides with other products in English-language markets: not checked.
