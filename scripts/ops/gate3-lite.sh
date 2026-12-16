#!/usr/bin/env bash
# Deploy gate v3 (uq-gate + local D1 migrations), run in the isolated clone on committed code only.
SP="${DEPLOY_SP:-/c/starlog-ops}"   # folder holding the isolated clone ./deploy: on the SSD (D: is a USB disk, 10x slower) and out of %TEMP% (Windows cleaned files out of the old one, 10/16 and 10/17)
D="$SP/deploy"; LOG="${OPS_LOG:-$HOME/starlog-ops}/gate3"; mkdir -p "$LOG"; rm -f "$LOG"/*.log
step() { echo "[$(date +%H:%M:%S)] $*" | tee -a "$LOG/summary.log"; }
# Locale flags come from LOCALES_PREVIEW below only, never from a shell export (as deploy.sh:28 does).
unset STARLOG_INTL_PROVIDER NEXT_PUBLIC_LOCALES NEXT_PUBLIC_LOCALES_PREVIEW NEXT_PUBLIC_SAJU_ABROAD NEXT_PUBLIC_EN_COMMERCE_PAGES NEXT_PUBLIC_EN_NOTIFY NEXT_PUBLIC_EN_SALES NEXT_PUBLIC_EN_HOST
BRANCH="${BRANCH:-feat/p1-foundation}"   # the branch the clone moves to (the English work, plan 2026-12-02, is on feat/en-routes)
# EN_COMMERCE=1 with LOCALES_PREVIEW naming en: the third mode, English sales (plan 2026-12-07 task 11.2). The build has the three
# English commerce flags, and after the dev run below next dev runs e2e/en-commerce.spec.ts. Without EN_COMMERCE=1 nothing changes.
EN_COMMERCE_MODE=$([ "${EN_COMMERCE:-}" = 1 ] && echo 1)
if [ -n "$EN_COMMERCE_MODE" ]; then case ",$(printf %s "${LOCALES_PREVIEW:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')," in *,en,*) ;; *) step "STOP: EN_COMMERCE=1 needs LOCALES_PREVIEW naming en"; exit 8;; esac; fi
# EN_HOST=<subdomain> with LOCALES_PREVIEW naming en: the English host mode (owner decision 2026-12-15, lib/i18n/enHost.ts). The
# Korean HTML is compared between a SPLIT_HOSTS=1 build and the gated SPLIT_HOSTS=1 + EN_HOST build (instead of against the last
# run, and this run's HTML does not become the next base), and the preview is probed as the English host (Host header).
if [ -n "${EN_HOST:-}" ]; then
  printf %s "$EN_HOST" | grep -qE '^([a-z0-9]([a-z0-9-]*[a-z0-9])?\.){2,}[a-z]{2,}$' || { step "STOP: EN_HOST must be a lowercase subdomain like starlog.studioyeolmae.com (got '$EN_HOST')"; exit 8; }
  case ",$(printf %s "${LOCALES_PREVIEW:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')," in *,en,*) ;; *) step "STOP: EN_HOST needs LOCALES_PREVIEW naming en"; exit 8;; esac
fi
source "$(dirname "$0")/preclean.sh"; preclean
# stale previews/dev servers from earlier gates would answer on ${PREVIEW_PORT:-8787}/3100 with an old build
for port in ${PREVIEW_PORT:-8787} 3100; do for p in $(netstat -ano | grep -E "[:.]$port[[:space:]].*LISTENING" | awk '{print $NF}' | sort -u); do [ "$p" != "0" ] && taskkill //F //T //PID $p > /dev/null 2>&1; done; done
# A failed fetch used to leave the clone on its old commit and the gate tested that (10/14): stop instead.
cd "$D" && git checkout -q -- . && { git fetch -q /d/Money/apps/saju-tarot "$BRANCH" || git -c fetch.negotiationAlgorithm=noop fetch -q /d/Money/apps/saju-tarot "$BRANCH"; } && git checkout -q --detach FETCH_HEAD   || { step "STOP: could not move the clone to $BRANCH (if objects are missing: git -c fetch.negotiationAlgorithm=noop fetch)"; exit 8; }
[ "$(git rev-parse HEAD)" = "$(git -C /d/Money/apps/saju-tarot rev-parse "$BRANCH")" ] || { step "STOP: clone HEAD is not $BRANCH"; exit 8; }
step "HEAD $(git log --oneline -1)"
pnpm install --frozen-lockfile > "$LOG/install.log" 2>&1; step "install exit=$?"
STARLOG_AI=mock npx vitest run --maxWorkers=1 > "$LOG/unit.log" 2>&1; step "unit exit=$? $(grep -E 'Tests ' "$LOG/unit.log" | tail -1)"
pnpm typecheck > "$LOG/tsc.log" 2>&1; step "typecheck exit=$?"
cd apps/web && rm -rf .open-next .next/dev; [ -e .open-next ] && { step "STOP: .open-next still locked"; exit 9; }
echo y | npx wrangler d1 migrations apply starlog --local > "$LOG/migrate-local.log" 2>&1; step "local D1 migrations exit=$?"; grep -oE "[0-9]{4}_[a-z_]+" "$LOG/migrate-local.log" | sort -u >> "$LOG/summary.log"
export NEXT_PUBLIC_FEATURE_BONDS=1 NEXT_PUBLIC_BUILD_ID=$(git rev-parse --short=12 HEAD) STARLOG_AI=mock
export NEXT_PUBLIC_KAKAO_JS_KEY="$(grep -E '^NEXT_PUBLIC_KAKAO_JS_KEY=' /d/Money/apps/saju-tarot/apps/web/.env.local | cut -d= -f2- | tr -d '\r\"')"
# LOCALES_PREVIEW=en builds the English preview with its flags (plan 2026-12-02); without it the build is Korean only.
if [ -n "${LOCALES_PREVIEW:-}" ]; then export NEXT_PUBLIC_LOCALES_PREVIEW="$LOCALES_PREVIEW" NEXT_PUBLIC_SAJU_ABROAD=1; step "locales preview: $LOCALES_PREVIEW (NEXT_PUBLIC_SAJU_ABROAD=1)"; fi
if [ -n "$EN_COMMERCE_MODE" ]; then export NEXT_PUBLIC_EN_COMMERCE_PAGES=1 NEXT_PUBLIC_EN_NOTIFY=1 NEXT_PUBLIC_EN_SALES=1; step "english commerce mode: NEXT_PUBLIC_EN_COMMERCE_PAGES=1 NEXT_PUBLIC_EN_NOTIFY=1 NEXT_PUBLIC_EN_SALES=1"; fi
KO_HTML="$SP/ko-html"
if [ -n "${EN_HOST:-}" ]; then
  # The base of the English host mode: the same commit and flags with split hosts and no English host.
  rm -rf "$KO_HTML/split" .next; mkdir -p "$KO_HTML/split"
  NEXT_PUBLIC_SPLIT_HOSTS=1 pnpm build > "$LOG/build-split.log" 2>&1; step "split-hosts build (base of the english host mode) exit=$?"
  cp .next/prerender-manifest.json .next/BUILD_ID "$KO_HTML/split/" && (cd .next && find server/app -name '*.html' -print0 | xargs -0 cp --parents -t "$KO_HTML/split/"); step "split-hosts Korean HTML kept exit=$?"
  export NEXT_PUBLIC_SPLIT_HOSTS=1 NEXT_PUBLIC_EN_HOST="$EN_HOST"; step "english host mode: NEXT_PUBLIC_SPLIT_HOSTS=1 NEXT_PUBLIC_EN_HOST=$EN_HOST"
fi
pnpm cf:build > "$LOG/build.log" 2>&1; step "cf:build exit=$?"
# Pages that read a runtime setting must not be prerendered: a build without the setting froze /login as a 404 (10/14),
# and the premium pages and the tarot bridge as 404/redirect with STARLOG_PREMIUM off (10/17); the premium flows and the
# policies too (10/20: the policies put the clauses and the change notice in by the clock). On a preview build, each preview
# locale's /login and /me as well (plan 2026-12-02 Stage 0.5).
node -e 'const r=require("./.next/prerender-manifest.json").routes;const p=["deep-tarot","match","newyear-2027"].flatMap(s=>["/premium/"+s,"/premium/"+s+"/sample"]);const f=["/premium/deep-tarot/result","/premium/match/new","/premium/match/preview","/premium/newyear-2027/new","/premium/newyear-2027/preview","/privacy","/terms","/refund"];const l=(process.env.NEXT_PUBLIC_LOCALES_PREVIEW||"").split(",").map(x=>x.trim().toLowerCase()).filter(Boolean).flatMap(x=>["/"+x+"/login","/"+x+"/me"]);const bad=["/login","/tarot/start",...p,...f,...l].filter(x=>x in r);console.log(bad.length?"prerendered: "+bad.join(" "):"ok");process.exit(bad.length?1:0)' > "$LOG/prerender.log" 2>&1; step "runtime pages not prerendered exit=$? $(tail -1 "$LOG/prerender.log")"
# Korean HTML (plan 2026-12-02 Stage 0.2): this build's prerendered pages against the last passing run's; no diff unless the
# commit says why. A run that passes becomes the next base (end of this script); after a wanted change, move run/ to last/ by hand.
rm -rf "$KO_HTML/run"; mkdir -p "$KO_HTML/run" && cp .next/prerender-manifest.json .next/BUILD_ID "$KO_HTML/run/" && (cd .next && find server/app -name '*.html' -print0 | xargs -0 cp --parents -t "$KO_HTML/run/"); step "Korean HTML kept exit=$?"
if [ -n "${EN_HOST:-}" ]; then (cd ../.. && node scripts/i18n/ko-html-diff.mjs "$KO_HTML/split" "$KO_HTML/run" > "$LOG/ko-html.log" 2>&1); step "Korean HTML diff split vs split+EN_HOST exit=$? $(head -1 "$LOG/ko-html.log")"
elif [ -d "$KO_HTML/last" ]; then (cd ../.. && node scripts/i18n/ko-html-diff.mjs "$KO_HTML/last" "$KO_HTML/run" > "$LOG/ko-html.log" 2>&1); step "Korean HTML diff exit=$? $(head -1 "$LOG/ko-html.log")"; else step "Korean HTML diff: no passing run in $KO_HTML/last yet, not compared"; fi
(cd ../.. && node scripts/check-client-bundle.mjs > "$LOG/bundle.log" 2>&1); step "bundle exit=$? $(tail -1 "$LOG/bundle.log")"
if [ -f ../../scripts/check-worker-env.mjs ]; then (cd ../.. && node scripts/check-worker-env.mjs > "$LOG/worker-env.log" 2>&1); step "worker env exit=$? $(tail -1 "$LOG/worker-env.log")"; fi
if grep -q '"check:worker"' package.json ../../package.json 2>/dev/null; then (cd ../.. && node scripts/check-worker-size.mjs > "$LOG/worker.log" 2>&1); step "worker size exit=$? $(tail -2 "$LOG/worker.log" | tr '\n' ' ')"; fi
stop_previews() { kill $PREV 2>/dev/null; taskkill //F //T //PID $PREV > /dev/null 2>&1
  powershell -NoProfile -Command "for (\$i = 0; \$i -lt 6; \$i++) { \$ps = Get-CimInstance Win32_Process -Filter \"Name='workerd.exe' or Name='node.exe' or Name='esbuild.exe'\" | Where-Object { \$_.CommandLine -and (\$_.CommandLine -like '*starlog-ops\deploy*' -or \$_.CommandLine -like '*starlog-ops/deploy*') }; if (-not \$ps) { break }; \$ps | ForEach-Object { Stop-Process -Id \$_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Seconds 1 }"
  for port in ${PREVIEW_PORT:-8787} $((${PREVIEW_PORT:-8787} + 1)) 3100; do for p in $(netstat -ano | grep -E "[:.]$port[[:space:]].*LISTENING" | awk '{print $NF}' | sort -u); do [ "$p" != "0" ] && taskkill //F //T //PID $p > /dev/null 2>&1; done; done; sleep 3; }
npx opennextjs-cloudflare preview --port ${PREVIEW_PORT:-8787} > "$LOG/preview.log" 2>&1 &
PREV=$!
# A 200 is not enough: another app on ${PREVIEW_PORT:-8787} answered one, and the e2e ran against that app (11/06: 209 false failures in an hour).
WANT="\"build\":\"$NEXT_PUBLIC_BUILD_ID\""
for i in $(seq 1 90); do v=$(curl -s --max-time 5 http://localhost:${PREVIEW_PORT:-8787}/api/version); echo "$v" | grep -qF "$WANT" && break; sleep 2; done
echo "$v" | grep -qF "$WANT" || { step "STOP: :${PREVIEW_PORT:-8787} is not this build (want $NEXT_PUBLIC_BUILD_ID, /api/version answered: $(echo "$v" | head -c 200 | tr -d '\r\n')). If another app holds the port, free it and run the gate again."; kill $PREV 2>/dev/null; taskkill //F //T //PID $PREV > /dev/null 2>&1; exit 7; }
step "preview build=$NEXT_PUBLIC_BUILD_ID"
# English on this build (plan 2026-12-02). LOCALES_PREVIEW naming en (the app reads it as a comma list in any letter case, so en,ja and
# EN too): /en is English and noindex, /fr still the Korean 404 and noindex. Any other build is closed (no LOCALES_PREVIEW, or one
# without en such as ja): /en, /en/x, /EN and the percent-encoded /%65n and /e%6E/x are the Korean 404 (lang="ko" and never lang="en",
# noindex, no English home copy), and /en as an RSC request is a 404.
# probe <path> <status> [+regex|-regex]...: the body must (+) or must not (-) match each; any miss, or curl failing, is exit=1, so the run fails.
# Each body file has a running number: /en and /EN would be one file on NTFS, which ignores letter case.
B="http://localhost:${PREVIEW_PORT:-8787}"; KO='+<html[^>]*[[:space:]]lang="ko"'; NOINDEX='+<meta name="robots" content="noindex'; PROBES=0
EN_PREVIEW=$(case ",$(printf %s "${LOCALES_PREVIEW:-}" | tr '[:upper:]' '[:lower:]' | tr -d '[:space:]')," in *,en,*) echo 1;; esac)
probe() { local path="$1" want="$2" f="$LOG/probe$((PROBES += 1))$(printf %s "$1" | tr -c 'A-Za-z0-9' _).html" code rc miss="" p; shift 2; rm -f "$f"
  code=$(curl -s -o "$f" -w '%{http_code}' --max-time 20 "$B$path"); rc=$?; [ "$rc" = 0 ] || miss="$miss curl exit $rc"; [ "$code" = "$want" ] || miss="$miss status $code"
  for p in "$@"; do case "$p" in +*) grep -qE -- "${p#+}" "$f" 2>/dev/null || miss="$miss lacks ${p#+}";; -*) grep -qE -- "${p#-}" "$f" 2>/dev/null && miss="$miss has ${p#-}";; esac; done
  step "english $path exit=$([ -z "$miss" ] && echo 0 || echo 1) (want $want $*)${miss:+ ->$miss}"; }
if [ -n "$EN_PREVIEW" ]; then
  [ -z "${EN_HOST:-}" ] && probe /en 200 '+<html[^>]*[[:space:]]lang="en"' "$NOINDEX"; probe /fr 404 "$KO" "$NOINDEX"
  [ -n "$EN_COMMERCE_MODE" ] && probe /en/pricing 200 '+<html[^>]*[[:space:]]lang="en"'
else
  for path in /en /en/x /EN /%65n /e%6E/x; do probe "$path" 404 "$KO" "$NOINDEX" '-<html[^>]*[[:space:]]lang="en"' '-told in tarot cards'; done   # the tagline of lib/i18n/messages/en/common.json
  code=$(curl -s -o /dev/null -w '%{http_code}' --max-time 20 -H 'RSC: 1' "$B/en?_rsc=1"); step "english /en?_rsc=1 (RSC: 1) exit=$([ "$code" = 404 ] && echo 0 || echo 1) (want 404, got $code)"
fi
# The English host mode. wrangler dev answers every request as the first route in wrangler.jsonc (the Korean host), whatever
# the Host header says (2026-12-16: all seven Host-header probes got the Korean pages), so the Korean host is asked here to send
# /en and /en/<path> to the English host, and the English host is probed on a second preview started with --local-upstream
# naming it (after this one stops: memory). Its bare paths are English, /en/* goes to the bare path, a guide is no redirect,
# and it has its own robots, sitemap (empty while a preview) and llms.txt. The e2e is not run in this mode: this preview has
# split hosts on, so a guide link would leave for the live guide host. The plain English and Korean gates on the commit run it.
if [ -n "${EN_HOST:-}" ]; then
  probe_url() { local label="$1" url="$2" want="$3" f="$LOG/probe$((PROBES += 1))-enhost$(printf %s "$2" | sed 's#^http://[^/]*##' | tr -c 'A-Za-z0-9' _).txt" code rc miss="" p; shift 3; rm -f "$f" "$f.head" "$f.body"
    code=$(curl -s -D "$f.head" -o "$f.body" -w '%{http_code}' --max-time 20 "$url"); rc=$?; [ "$rc" = 0 ] || miss="$miss curl exit $rc"; [ "$code" = "$want" ] || miss="$miss status $code"
    cat "$f.head" "$f.body" 2>/dev/null | tr -d '\r' > "$f"; rm -f "$f.head" "$f.body"
    for p in "$@"; do case "$p" in +*) grep -qiE -- "${p#+}" "$f" 2>/dev/null || miss="$miss lacks ${p#+}";; -*) grep -qiE -- "${p#-}" "$f" 2>/dev/null && miss="$miss has ${p#-}";; esac; done
    step "$label exit=$([ -z "$miss" ] && echo 0 || echo 1) (want $want $*)${miss:+ ->$miss}"; }
  probe_url "english /en on the Korean host" "$B/en" 307 "+^location: https://$EN_HOST/?$"
  probe_url "english /en/now on the Korean host" "$B/en/now" 307 "+^location: https://$EN_HOST/now$"
  stop_previews
  EN_PORT=$((${PREVIEW_PORT:-8787} + 1))
  npx opennextjs-cloudflare preview --port $EN_PORT --local-upstream "$EN_HOST" > "$LOG/preview-enhost.log" 2>&1 &
  PREV=$!
  for i in $(seq 1 90); do v=$(curl -s --max-time 5 http://localhost:$EN_PORT/api/version); echo "$v" | grep -qF "$WANT" && break; sleep 2; done
  echo "$v" | grep -qF "$WANT" || { step "english host preview exit=1 (:$EN_PORT is not this build: $(echo "$v" | head -c 200 | tr -d '\r\n'))"; }
  probe_en() { local path="$1"; shift; probe_url "english host $path" "http://localhost:$EN_PORT$path" "$@"; }
  probe_en / 200 '+<html[^>]*[[:space:]]lang="en"' '+^x-robots-tag: noindex' '-adsbygoogle'
  probe_en /now 200 '+<html[^>]*[[:space:]]lang="en"'
  probe_en /en/now 308 '+^location: /now'
  probe_en /guide/tarot 200 '+<html[^>]*[[:space:]]lang="en"' "+rel=\"canonical\" href=\"https://$EN_HOST/guide/tarot\"" '-^location:' '-adsbygoogle'   # the English tarot guide (English articles since 56c39180), never the Korean guide host
  probe_en /robots.txt 200 "+^Sitemap: https://$EN_HOST/sitemap.xml" '-DaumWebMasterTool'
  probe_en /sitemap.xml 200 '-<url>'
  probe_en /llms.txt 200 '+^# Starlog'
  stop_previews
  step "e2e: not run in the english host mode (split hosts on; the plain English and Korean gates on this commit run it)"
  step "DONE"
  if grep -qE ' exit=[1-9]' "$LOG/summary.log"; then step "FAILED: $(grep -cE ' exit=[1-9]' "$LOG/summary.log") step(s) did not pass"; exit 1; fi
  [ -n "${EN_HOST:-}" ] && { step "english host mode: $KO_HTML/last left as it was"; exit 0; }
fi
# On record only, never a failed step: what a URL no route matches answers with (a reviewer suspects its cache header changed).
step "info /nonexistent: $(curl -s -o /dev/null -D - --max-time 20 "$B/nonexistent" | tr -d '\r' | grep -iE '^(HTTP/|cache-control:|x-nextjs-cache:)' | tr '\n' ' ')"
SPECS=$(ls e2e/*.spec.ts | grep -v pay-flow | grep -v saju-topics | grep -vx 'e2e/en.spec.ts' | tr '\n' ' ')
# The English e2e runs on the English preview only (LOCALES_PREVIEW naming en, as above). A commit with the English pages
# (app/(intl)/en) but no e2e/en.spec.ts fails the run (it would pass with no English test); one with neither says so and goes on.
if [ -n "$EN_COMMERCE_MODE" ]; then step "e2e en: not run in the English commerce mode (e2e/en.spec.ts expects /en/pricing to be the 404; e2e/en-commerce.spec.ts runs on next dev below)"
elif [ -n "$EN_PREVIEW" ]; then
  if [ -f e2e/en.spec.ts ]; then
    SPECS="$SPECS e2e/en.spec.ts"
    # /en must answer 200 here: en.spec.ts fails instead of skipping itself. For the preview run below only (unset after it).
    export E2E_EXPECT_EN=1
  elif [ -d "app/(intl)/en" ]; then step "e2e en exit=1 (app/(intl)/en is in this commit but e2e/en.spec.ts is not: no English e2e would run)"
  else step "e2e en: e2e/en.spec.ts is not in this commit, not run"; fi
fi
# Saju has no free full reading (owner 10/14): the specs open it with the preview's owner pass (.dev.vars, never printed).
# Tests tagged @login log in with the mock Kakao, which the preview refuses (production settings): the dev run below has them.
E2E_OWNER_CODE="$(grep -E '^STARLOG_OWNER_CODE=' .dev.vars | cut -d= -f2- | tr -d '\r\"')" E2E_BASE_URL=http://localhost:${PREVIEW_PORT:-8787} E2E_ALLOW_LIVE=1 npx playwright test $SPECS --workers=2 --grep-invert "saju-chart-topic|@login" --output=test-results/preview --reporter=line > "$LOG/e2e-preview.log" 2>&1; step "e2e preview exit=$? $(grep -E '[0-9]+ (passed|failed|skipped|flaky)' "$LOG/e2e-preview.log" | tr '\n' ' ')"
unset E2E_EXPECT_EN
kill $PREV 2>/dev/null; taskkill //F //T //PID $PREV > /dev/null 2>&1
# -like, not -match: the old regex 'scratchpad\deploy\' (trailing backslash) failed to parse, so the preview's workerd/node
# processes outlived the gate and a later preview on ${PREVIEW_PORT:-8787} answered from a dead one (2026-10-16).
# Killed one pass at a time, wrangler restarted the runtime it lost ("runtime crashed ... being restarted") and the new
# workerd kept ${PREVIEW_PORT:-8787} and ~1 GB (2026-10-16): stop the whole set in PowerShell, again until none is left.
powershell -NoProfile -Command "for (\$i = 0; \$i -lt 6; \$i++) { \$ps = Get-CimInstance Win32_Process -Filter \"Name='workerd.exe' or Name='node.exe' or Name='esbuild.exe'\" | Where-Object { \$_.CommandLine -and (\$_.CommandLine -like '*starlog-ops\deploy*' -or \$_.CommandLine -like '*starlog-ops/deploy*') }; if (-not \$ps) { break }; \$ps | ForEach-Object { Stop-Process -Id \$_.ProcessId -Force -ErrorAction SilentlyContinue }; Start-Sleep -Seconds 1 }"
for port in ${PREVIEW_PORT:-8787} 3100; do for p in $(netstat -ano | grep -E "[:.]$port[[:space:]].*LISTENING" | awk '{print $NF}' | sort -u); do [ "$p" != "0" ] && taskkill //F //T //PID $p > /dev/null 2>&1; done; done
sleep 3
# next dev's memory commit jumps to about 10 GB for a few seconds when the first browser page loads (Turbopack compiling the
# client chunks), then settles at 2-2.5 GB. With less free commit the dev server died ("memory allocation of N bytes failed",
# exit -1073740791) and every later test was refused (11/12). Free commit (KB from Windows) is checked every 20 s for 5 minutes.
wait_for_commit() {
  for w in $(seq 0 20 300); do
    [ "$w" -gt 0 ] && sleep 20
    read -r FREE COMMIT <<< "$(powershell -NoProfile -Command "\$o = Get-CimInstance Win32_OperatingSystem; '{0} {1}' -f [int](\$o.FreePhysicalMemory / 1024), [int](\$o.FreeVirtualMemory / 1024)" | tr -d '\r')"
    [ "$w" -eq 0 ] && step "memory before the dev e2e: free $FREE MB, commit free $COMMIT MB"
    [ "${COMMIT:-0}" -ge 12000 ] && { [ "$w" -gt 0 ] && step "memory before the dev e2e: free $FREE MB, commit free $COMMIT MB after waiting $w s"; break; }
  done
  [ "${COMMIT:-0}" -ge 12000 ] || { step "STOP: not enough memory for the dev e2e (commit free ${COMMIT:-?} MB < 12000): the dev server needs about 10 GB for a few seconds when the first page loads. Close other apps and run the gate again."; exit 6; }
}
wait_for_commit
# Each e2e run has its own results folder: Playwright empties its folder when a run starts, and the dev run used to take the
# preview run's traces with it (the [narrow] @screens "Target page ... closed" failure, twice with no trace).
# The dev server (mock Kakao, owner mode): all of pay-flow, and every test tagged @login (오픈 기념 무료 logged in, owner 2026-10-27).
LOGIN_SPECS="e2e/pay-flow.spec.ts $(grep -l '@login' e2e/*.spec.ts | grep -v pay-flow | tr '\n' ' ')"
# Both servers share this clone's local D1, and D1 pins the first account secret it sees (lib/account/secretCheck.ts): on a
# fresh D1 the preview pinned the .dev.vars one, next dev fell back to its dev secret, and every account route answered
# 503 PAY_UNAVAILABLE (11/04: 96 failed). next dev gets the preview's secret (never printed); Playwright passes it through.
STARLOG_ACCOUNT_SECRET="$(grep -E '^STARLOG_ACCOUNT_SECRET=' .dev.vars | cut -d= -f2- | tr -d '\r\"')" STARLOG_AI=mock pnpm e2e $LOGIN_SPECS --grep "pay-flow|@login" --workers=1 --project=desktop --project=mobile --output=test-results/dev --reporter=line > "$LOG/e2e-pay.log" 2>&1; step "e2e pay-flow + @login exit=$? $(grep -E '[0-9]+ (passed|failed|skipped|flaky)' "$LOG/e2e-pay.log" | tr '\n' ' ')$(grep -q 'memory allocation of' "$LOG/e2e-pay.log" && echo ' (the dev server ran out of memory)')"
# The third mode: English sales end to end on next dev (mock Dodo and mock Google need it; the preview refuses both). The dev run
# above may leave its server on 3100, which Playwright would reuse without E2E_EN_COMMERCE's settings (playwright.config.ts).
if [ -n "$EN_COMMERCE_MODE" ]; then
  for p in $(netstat -ano | grep -E "[:.]3100[[:space:]].*LISTENING" | awk '{print $NF}' | sort -u); do [ "$p" != "0" ] && taskkill //F //T //PID $p > /dev/null 2>&1; done; sleep 3
  if [ -f e2e/en-commerce.spec.ts ]; then
    wait_for_commit
    STARLOG_ACCOUNT_SECRET="$(grep -E '^STARLOG_ACCOUNT_SECRET=' .dev.vars | cut -d= -f2- | tr -d '\r\"')" E2E_EN_COMMERCE=1 STARLOG_AI=mock pnpm e2e e2e/en-commerce.spec.ts --workers=1 --project=desktop --output=test-results/dev-en --reporter=line > "$LOG/e2e-en-commerce.log" 2>&1; EN_RC=$?; { grep -qi 'skipped' "$LOG/e2e-en-commerce.log" || ! grep -q 'passed' "$LOG/e2e-en-commerce.log"; } && EN_RC=1; step "e2e en-commerce exit=$EN_RC $(grep -E '[0-9]+ (passed|failed|skipped|flaky)' "$LOG/e2e-en-commerce.log" | tr '\n' ' ')$(grep -q 'memory allocation of' "$LOG/e2e-en-commerce.log" && echo ' (the dev server ran out of memory)')"
  else step "e2e en-commerce exit=1 (EN_COMMERCE=1 but e2e/en-commerce.spec.ts is not in this commit)"; fi
fi
step "DONE"
# A failed step used to end the script with 0 (11/06: "e2e preview exit=1", and the shell saw success).
if grep -qE ' exit=[1-9]' "$LOG/summary.log"; then step "FAILED: $(grep -cE ' exit=[1-9]' "$LOG/summary.log") step(s) did not pass"; exit 1; fi
# This passing run's Korean HTML is the next run's base (not in the English host mode: its build has split hosts).
[ -n "${EN_HOST:-}" ] && { step "english host mode: $KO_HTML/last left as it was"; exit 0; }
rm -rf "$KO_HTML/last" && mv "$KO_HTML/run" "$KO_HTML/last" && step "Korean HTML of this run kept as the base in $KO_HTML/last"
