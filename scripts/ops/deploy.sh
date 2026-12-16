#!/usr/bin/env bash
# Production deploy of ONE gated commit, from the isolated clone (committed code only).
# usage: bash deploy.sh <full-or-short-sha-that-gate3-passed>
set -u
SHA="${1:?gated commit sha required}"
BRANCH="${BRANCH:-feat/p1-foundation}"   # the branch the gated commit is on
SP="${DEPLOY_SP:-/c/starlog-ops}"   # folder holding the isolated clone ./deploy: on the SSD (D: is a USB disk, 10x slower) and out of %TEMP% (Windows cleaned files out of the old one, 10/16 and 10/17)
D="$SP/deploy"
LOG="${OPS_LOG:-$HOME/starlog-ops}/deploy-run"
mkdir -p "$LOG"; rm -f "$LOG"/*.log
step() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$LOG/summary.log"; }
source "$(dirname "$0")/preclean.sh"; preclean
for port in ${PREVIEW_PORT:-8787} 3100; do for p in $(netstat -ano | grep -E "[:.]$port[[:space:]].*LISTENING" | awk '{print $NF}' | sort -u); do [ "$p" != "0" ] && taskkill //F //T //PID $p > /dev/null 2>&1; done; done

cd "$D" || exit 1
git checkout -q -- . && { git fetch -q /d/Money/apps/saju-tarot "$BRANCH" || git -c fetch.negotiationAlgorithm=noop fetch -q /d/Money/apps/saju-tarot "$BRANCH"; } && git checkout -q --detach "$SHA" || { step "checkout $SHA failed"; exit 1; }
BUILD_ID="$(git rev-parse --short=12 HEAD)"
step "HEAD $(git log --oneline -1)"
pnpm install --frozen-lockfile > "$LOG/install.log" 2>&1; step "install exit=$?"

cd apps/web
npx wrangler d1 migrations list starlog --remote > "$LOG/migrations.log" 2>&1
# The API now and then refuses one call while the OAuth token refreshes (7403 on 10-17 and 10-21, 10000 on 10-20): ask once more.
grep -qE "code: (7403|10000)" "$LOG/migrations.log" && { sleep 10; npx wrangler d1 migrations list starlog --remote > "$LOG/migrations.log" 2>&1; }
step "remote D1 pending migrations: $(grep -cE '^[│| ]*[0-9]{4}_' "$LOG/migrations.log") (see migrations.log; 'No migrations' means none)"
grep -qi "no migrations" "$LOG/migrations.log" || { step "STOP: pending migrations or unknown state — apply them first"; exit 2; }

rm -rf .open-next .next/dev; [ -e .open-next ] && { step "STOP: .open-next still locked"; exit 9; }
unset STARLOG_AI STARLOG_PAY STARLOG_INTL_PROVIDER NEXT_PUBLIC_INTL_PRICE_CURRENCY NEXT_PUBLIC_SAJU_TOPICS NEXT_PUBLIC_LOCALES NEXT_PUBLIC_LOCALES_PREVIEW NEXT_PUBLIC_SAJU_ABROAD NEXT_PUBLIC_EN_COMMERCE_PAGES NEXT_PUBLIC_EN_NOTIFY NEXT_PUBLIC_EN_SALES NEXT_PUBLIC_EN_HOST NEXT_PUBLIC_EN_ADS
# LOCALES_PREVIEW=en routes the English preview (noindex, out of the sitemap) with the birthplaces abroad, as gate3-lite.sh
# does (plan 2026-12-02); without it English stays closed. Never from a shell export: only from this variable.
if [ -n "${LOCALES_PREVIEW:-}" ]; then export NEXT_PUBLIC_LOCALES_PREVIEW="$LOCALES_PREVIEW" NEXT_PUBLIC_SAJU_ABROAD=1; fi
step "locales preview: ${LOCALES_PREVIEW:-none}"
# The English launch's build flags (lib/enFlags.ts; on when "1"), the same way: EN_COMMERCE_PAGES=1 (/en/pricing, /en/refund,
# /en/contact), EN_NOTIFY=1 (the launch-notify form), EN_SALES=1 (buy buttons; who may buy is the STARLOG_INTL_PAY secret).
# A sales build always carries the birthplaces abroad, and stops when it routes no English (plan 2026-12-07 0.3, design 7.1).
# The app reads "1" only, so any other value stops here instead of building a flag that looks on and is off; and the buy
# buttons lead to pages the commerce flag routes, so sales without it stops too.
for flag in "${EN_COMMERCE_PAGES:-}" "${EN_NOTIFY:-}" "${EN_SALES:-}"; do case "$flag" in ""|1) ;; *) step "STOP: EN_COMMERCE_PAGES, EN_NOTIFY and EN_SALES take 1 or nothing (got '$flag')"; exit 7;; esac; done
if [ -n "${EN_SALES:-}" ] && [ -z "${EN_COMMERCE_PAGES:-}" ]; then step "STOP: EN_SALES needs EN_COMMERCE_PAGES=1 (the checkout pages)"; exit 7; fi
if [ -n "${EN_COMMERCE_PAGES:-}" ]; then export NEXT_PUBLIC_EN_COMMERCE_PAGES="$EN_COMMERCE_PAGES"; fi
if [ -n "${EN_NOTIFY:-}" ]; then export NEXT_PUBLIC_EN_NOTIFY="$EN_NOTIFY"; fi
if [ -n "${EN_SALES:-}" ]; then
  case ",$(printf %s "${LOCALES_PREVIEW:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')," in *,en,*) ;; *) step "STOP: EN_SALES on a build that routes no English (LOCALES_PREVIEW must name en)"; exit 7;; esac
  export NEXT_PUBLIC_EN_SALES="$EN_SALES" NEXT_PUBLIC_SAJU_ABROAD=1
fi
# Who takes English payments shapes the prices the English pages show (lib/intlShownPrice.ts, design B6: won only with Toss):
# INTL_PROVIDER=dodo|toss, the same value as the Worker's STARLOG_INTL_PROVIDER secret. next.config.ts bakes it into the
# build as NEXT_PUBLIC_INTL_PRICE_CURRENCY (KRW|USD); a secret of the other currency closes English sales at run time
# (lib/pay/mode.ts intlSalesOpen, logged pay.intl_currency_mismatch). Never from a shell export.
case "${INTL_PROVIDER:-}" in ""|dodo|toss) ;; *) step "STOP: INTL_PROVIDER takes dodo, toss or nothing (got '${INTL_PROVIDER}')"; exit 7;; esac
if [ -n "${INTL_PROVIDER:-}" ]; then export STARLOG_INTL_PROVIDER="$INTL_PROVIDER"; fi
step "english prices shown for: ${INTL_PROVIDER:-dodo or none (dollars)} (a STARLOG_INTL_PROVIDER secret of the other currency closes english sales)"
step "english flags: commerce pages=${EN_COMMERCE_PAGES:-off} notify=${EN_NOTIFY:-off} sales=${EN_SALES:-off} births abroad=${NEXT_PUBLIC_SAJU_ABROAD:-off}"
# The English host (owner decision 2026-12-15, lib/i18n/enHost.ts): EN_HOST=starlog.studioyeolmae.com serves the English
# pages at bare paths there, and starlog's /en and /en/* go to it (307 while English is a preview). A lowercase subdomain of
# three labels or more, never a Korean host or the apex (the owner's portfolio), and only on a build that routes English.
# The Worker route for it is not added here (wrangler.jsonc, by hand once the DNS is ready). Never from a shell export.
# EN_ADS=1 lets AdSense load on the English pages (lib/enFlags.ts enAds, read by the English guide articles); without it the English host loads none.
case "${EN_ADS:-}" in ""|1) ;; *) step "STOP: EN_ADS takes 1 or nothing (got '${EN_ADS}')"; exit 7;; esac
if [ -n "${EN_HOST:-}" ]; then
  printf %s "$EN_HOST" | grep -qE '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.){2,}[a-z]{2,}$' || { step "STOP: EN_HOST must be a lowercase subdomain like starlog.studioyeolmae.com, no scheme, port or path (got '$EN_HOST')"; exit 7; }
  case "$EN_HOST" in *yeolmaeapps.kr) step "STOP: EN_HOST is a Korean host (got '$EN_HOST')"; exit 7;; esac
  case ",$(printf %s "${LOCALES_PREVIEW:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')," in *,en,*) ;; *) step "STOP: EN_HOST on a build that routes no English (LOCALES_PREVIEW must name en)"; exit 7;; esac
  export NEXT_PUBLIC_EN_HOST="$EN_HOST"
fi
if [ -n "${EN_ADS:-}" ]; then
  [ -n "${EN_HOST:-}" ] || { step "STOP: EN_ADS without EN_HOST"; exit 7; }
  export NEXT_PUBLIC_EN_ADS=1
fi
step "english host: ${EN_HOST:-none} (english ads: ${EN_ADS:-off})"
# A Worker host in the config outside the Korean ones is the English host's (added by hand once its DNS was ready, 2026-12-16):
# a build for it must name it in EN_HOST, or that host would serve the Korean pages.
for r in $(grep -oE '"pattern": "[^"]+"' wrangler.jsonc | cut -d'"' -f4 | grep -vE '(^|\.)yeolmaeapps\.kr$'); do [ "$r" = "${EN_HOST:-}" ] || { step "STOP: $r is a Worker host in the config, but EN_HOST is '${EN_HOST:-}' (that host would serve the Korean pages)"; exit 7; }; done
export NEXT_PUBLIC_SPLIT_HOSTS=1 NEXT_PUBLIC_FEATURE_BONDS=1 NEXT_PUBLIC_BUILD_ID="$BUILD_ID"
# 주제별 사주 is live (saju starts with the topic list): on unless TOPICS says otherwise. A build without it
# falls back to lib/config.ts's production default (off), which redirects /saju/start and refuses topic requests.
export NEXT_PUBLIC_SAJU_TOPICS="${TOPICS:-on}"   # on (default) | owner | off
step "saju topics: $NEXT_PUBLIC_SAJU_TOPICS"
# AdSense publisher id (public): read at build time; /ads.txt, /privacy, /faq and the guides are static
unset ADSENSE_CLIENT; export ADSENSE_CLIENT="${ADSENSE:-ca-pub-2460558039875296}"   # applied 2026-10-08; ADSENSE=off-by-empty is not supported on purpose
step "adsense: ${ADSENSE_CLIENT:-off}"
# search-engine ownership codes (public, build time): NAVER=<content> GOOGLE=<content> BING=<content>
export NEXT_PUBLIC_NAVER_SITE_VERIFICATION="${NAVER:-13fb39cf72bf1a51ed4bd136f5c7d78d3a96d608,3be267814e5e3e1fe10641c4304bc55928634208}"   # app + guide ownership (public, 2026-10-08)
export NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION="${GOOGLE:-MqMj7Z-R0z8mE55r8l_PfFoFxb8lIkpUv4czOhVWuIA}"   # studioyeolmae.com@gmail.com, https://yeolmaeapps.kr/ (2026-10-08)
[ -n "${BING:-}" ] && export NEXT_PUBLIC_BING_SITE_VERIFICATION="$BING"
step "verification: naver=${NEXT_PUBLIC_NAVER_SITE_VERIFICATION:-none} google=${NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION:-none} bing=${NEXT_PUBLIC_BING_SITE_VERIFICATION:-none}"
export NEXT_PUBLIC_KAKAO_JS_KEY="$(grep -E '^NEXT_PUBLIC_KAKAO_JS_KEY=' /d/Money/apps/saju-tarot/apps/web/.env.local | cut -d= -f2- | tr -d '\r"')"
pnpm cf:build > "$LOG/build.log" 2>&1; rc=$?; step "cf:build exit=$rc"; [ $rc -eq 0 ] || exit 3
if [ -f ../../scripts/check-worker-env.mjs ]; then (cd ../.. && node scripts/check-worker-env.mjs) > "$LOG/worker-env.log" 2>&1; rc=$?; step "worker env secret-name check exit=$rc $(tail -1 "$LOG/worker-env.log")"; [ $rc -eq 0 ] || exit 5; else step "STOP: scripts/check-worker-env.mjs missing in this commit"; exit 5; fi
(cd ../.. && node scripts/check-client-bundle.mjs) > "$LOG/bundle.log" 2>&1; rc=$?; step "client bundle check exit=$rc"; [ $rc -eq 0 ] || exit 6
pnpm --filter @starlog/web cf:deploy > "$LOG/deploy.log" 2>&1; rc=$?; step "cf:deploy exit=$rc $(grep -oE 'Current Version ID: [0-9a-f-]+' "$LOG/deploy.log")"; [ $rc -eq 0 ] || exit 4

for i in $(seq 1 30); do v=$(curl -s https://starlog.yeolmaeapps.kr/api/version); echo "$v" | grep -q "$BUILD_ID" && break; sleep 4; done
step "live /api/version: $v (want $BUILD_ID)"
for u in https://starlog.yeolmaeapps.kr/ https://starlog.yeolmaeapps.kr/pricing https://starlog.yeolmaeapps.kr/refund https://starlog.yeolmaeapps.kr/now https://starlog.yeolmaeapps.kr/today https://starlog.yeolmaeapps.kr/login/review https://starlog.yeolmaeapps.kr/login https://yeolmaeapps.kr/; do
  step "$(curl -s -o /dev/null -w '%{http_code}' "$u") $u"
done
# Saju step 1 is the topic list (200 with its rows); a build with the topics off answers 307 to /saju/new instead.
rm -f "$LOG/saju-start.html"   # a failed curl must not read the last run's page
step "saju topics live: $(curl -s -o "$LOG/saju-start.html" -w '%{http_code}' https://starlog.yeolmaeapps.kr/saju/start) $(grep -q '재회운' "$LOG/saju-start.html" && echo 'topic list shown' || echo 'NO topic list') (want 200 topic list shown)"
# English: closed (/en is the Korean 404) unless LOCALES_PREVIEW names en; then /en is English and noindex.
rm -f "$LOG/en.html"   # a failed curl must not read the last run's page
if [ -n "${EN_HOST:-}" ]; then
  # English on its own host (lib/i18n/enHost.ts). Until the Worker route for EN_HOST exists, the EN_HOST lines fail (000 or another site): that is expected then.
  E="https://$EN_HOST"
  step "english host live: $(curl -s -o "$LOG/en.html" -w '%{http_code}' "$E/") $(grep -q 'lang="en"' "$LOG/en.html" && echo 'lang=en' || echo 'NO lang=en') $(grep -qiE '<meta name="robots" content="[^"]*noindex' "$LOG/en.html" && echo 'noindex' || echo 'NO noindex') $(grep -q 'adsbygoogle' "$LOG/en.html" && echo 'ADSENSE' || echo 'no adsense') (want 200 lang=en noindex no adsense unless EN_ADS=1)"
  for u in "$E/now" "$E/birth-card" "$E/saju/new" "$E/saju/grade"; do
    step "$(curl -s -o /dev/null -w '%{http_code}' "$u") $u (want 200)"
  done
  step "english host noindex header: $(curl -s -o /dev/null -D - "$E/now" | tr -d '\r' | grep -ic '^x-robots-tag: noindex') (want 1 while english is a preview)"
  for u in https://starlog.yeolmaeapps.kr/en https://starlog.yeolmaeapps.kr/en/now "$E/en/now"; do
    step "$(curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}' "$u") $u (want 307 to $E from starlog, 308 to the bare path on $E)"
  done
  step "english host guides: $(curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}' "$E/guide") $E/guide (want 200 or 404, never a redirect to yeolmaeapps.kr)"
  step "english host robots sitemap line: $(curl -s "$E/robots.txt" | grep -c "^Sitemap: $E/sitemap.xml") (want 1)"
  step "english host sitemap urls: $(curl -s "$E/sitemap.xml" | grep -c '<url>') (want 0 while english is a preview)"
  step "english host llms.txt: $(curl -s -o /dev/null -w '%{http_code}' "$E/llms.txt") (want 200)"
  step "sitemap english urls: $(curl -s https://starlog.yeolmaeapps.kr/sitemap.xml | grep -c '/en') (want 0)"
elif case ",$(printf %s "${LOCALES_PREVIEW:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')," in *,en,*) true;; *) false;; esac; then
  step "english preview live: $(curl -s -o "$LOG/en.html" -w '%{http_code}' https://starlog.yeolmaeapps.kr/en) $(grep -q 'lang="en"' "$LOG/en.html" && echo 'lang=en' || echo 'NO lang=en') $(grep -qiE '<meta name="robots" content="[^"]*noindex' "$LOG/en.html" && echo 'noindex' || echo 'NO noindex') (want 200 lang=en noindex)"
  for u in https://starlog.yeolmaeapps.kr/en/now https://starlog.yeolmaeapps.kr/en/birth-card https://starlog.yeolmaeapps.kr/en/saju/new https://starlog.yeolmaeapps.kr/en/saju/grade; do
    step "$(curl -s -o /dev/null -w '%{http_code}' "$u") $u"
  done
  step "sitemap english urls: $(curl -s https://starlog.yeolmaeapps.kr/sitemap.xml | grep -c '/en') (want 0)"
else
  step "english closed live: $(curl -s -o "$LOG/en.html" -w '%{http_code}' https://starlog.yeolmaeapps.kr/en) $(grep -q 'lang="ko"' "$LOG/en.html" && echo 'lang=ko' || echo 'NO lang=ko') (want 404 lang=ko)"
fi
# The guide's home is the root domain's /: the tarot tab's old address redirects there.
for u in https://yeolmaeapps.kr/guide/tarot https://starlog.yeolmaeapps.kr/guide/tarot; do
  step "$(curl -s -o /dev/null -w '%{http_code} -> %{redirect_url}' "$u") $u"
done
if [ -n "${ADSENSE_CLIENT:-}" ]; then
  step "ads.txt: $(curl -s https://yeolmaeapps.kr/ads.txt | head -1)"
  step "apex meta: $(curl -s https://yeolmaeapps.kr/ | grep -o '<meta name="google-adsense-account"[^>]*>' | head -1)"
  step "privacy ad section: $(curl -s https://starlog.yeolmaeapps.kr/privacy | grep -c '광고 쿠키와 행태정보')"
fi
step "DONE"
