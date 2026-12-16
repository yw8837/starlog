# 도도 테스트 모드 걷기 (계획 3.9, 2026-12-15)

도도 테스트 계정(O3)이 생긴 뒤 사장님(또는 에이전트)이 운영 사이트에서 손으로 한 번 걷는 목록이다. 주문 → 결제창 → 성공 화면 → 웹훅 → D1 주문 행 → 풀이 열림 → 환불 → 환불 행 순서다. 코드는 2026-12-15 워킹트리를 읽었고 이 걷기는 아직 한 번도 안 했다. 아래 "기대"는 코드·마이그레이션·`docs/ops/dodo-api-notes.md`에서 읽은 것이고, 실측이 필요한 칸은 "실측"으로 표시했다.

- 비밀값은 이름만 적는다. 값, 구매자 이메일, 결제 화면 캡처 속 이메일은 채팅·커밋·메모에 남기지 않는다.
- D1 읽기: `apps/web`에서 `npx wrangler d1 execute starlog --remote --command "<SQL>"`(`docs/runbook-payments.md` 머리말). 아래 SQL은 전부 읽기 전용이다. D1을 손으로 고치는 일은 이 걷기에 없다.
- 영어판 주소는 `https://starlog.studioyeolmae.com`(12-15 결정)이다. 웹훅 주소와 `return_url`도 이 주소 기준으로 맞춘다(옛 `starlog.yeolmaeapps.kr/en`은 새 주소로 넘어감).
- 표의 "누가": 사장님 = owner만 가능, 에이전트 = 읽기·확인은 에이전트도 가능(단 비밀값과 지갑 화면 제외).

## 0. 시작 전에 맞아야 하는 것

| # | 누가 | 할 일 | 볼 곳 | 기대 |
|---|---|---|---|---|
| 0.1 | 에이전트 | 운영 D1에 보류 마이그레이션이 없는지 | `npx wrangler d1 migrations list starlog --remote` (계획 11.4) | "none pending". 0027~0031 모두 적용(`apps/web/migrations/0031_provider_refund_alerted.sql:5`까지) |
| 0.2 | 에이전트 | `readings.locale` 컬럼 | `PRAGMA table_info(readings)` | `locale` 한 줄(`apps/web/migrations/0030_reading_locale.sql:5`). 없으면 한국어 풀이 쿼리가 깨지니 걷기 중단 |
| 0.3 | 에이전트 | 2.10·2.11·2.15가 배포됐는지(O3의 조건) | 배포 기록, 핸드오프 §3 | 셋 다 배포됨. 아니면 `STARLOG_INTL_PAY`를 켜지 않는다 |
| 0.4 | 에이전트 | 영어 결제 화면이 든 빌드를 배포 | `scripts/ops/deploy.sh:29-54`가 읽는 변수: `LOCALES_PREVIEW=en`, `EN_COMMERCE_PAGES=1`, `INTL_PROVIDER=dodo`. 로그에 `english flags: commerce pages=1 …` 줄(`deploy.sh:54`) | 사는 버튼이 있는 `EN_SALES`는 켜지 않는다(owner 단계는 결제 화면 주소로 직접 들어간다, 설계 `:673`) |
| 0.5 | 사장님 | 사장님 기기 통행증(`sl_owner`) | `https://starlog.yeolmaeapps.kr/owner`에서 `STARLOG_OWNER_CODE` 입력(런북 12절) | 화면이 "통행증 있음" 쪽으로 바뀜 |
| 0.6 | 사장님 | 영어 로그인(Google) | `/en/login` | 로그인 후 `/en/me`가 열림 |

## 1. 도도 대시보드 (테스트 모드) — 사장님

| # | 할 일 | 볼 곳 | 기대 |
|---|---|---|---|
| 1.1 | 상품 6개를 만든다: 일회성, 세금 포함, USD. tarot 3.99, saju 9.99, tarot-deep 7.99, match 9.99, newyear-2027 12.99, set-2027 19.99 | 도도 대시보드 → Products. 값은 `apps/web/lib/intlPrice.ts`의 `INTL_USD_CENTS`와 같아야 함(런북 13절) | 상품 ID 6개(`pdt_…`)가 나온다. ID는 비밀값 입력 때만 쓰고 채팅에 안 적는다 |
| 1.2 | 적응형 통화를 끈다 | Settings → Pricing | 꺼짐. **눈으로 확인**(`dodo-api-notes.md:56`: 켜져 있으면 정상 결제가 `AMOUNT_MISMATCH`로 전액 환불될 수 있다) |
| 1.3 | 웹훅을 등록한다: 주소 `https://starlog.yeolmaeapps.kr/api/pay/dodo/webhook`, 이벤트 `payment.*`, `refund.*`, `dispute.*` | Webhooks | 서명 시크릿(`whsec_…`)이 나온다 |
| 1.4 | 테스트 API 키를 만든다(`dodo_test_…`) | API keys | 키 한 개 |

## 2. 비밀값 입력 — 사장님

`apps/web`에서 하나씩 `npx wrangler secret put <이름>`. 값은 프롬프트에만 붙여 넣고 어디에도 안 남긴다. 새 값마다 워커 버전이 새로 생긴다(런북 1절).

| # | 이름 | 값의 종류 | 근거 |
|---|---|---|---|
| 2.1 | `DODO_PAYMENTS_API_KEY` | 1.4의 테스트 키 | 런북 13절 |
| 2.2 | `DODO_ENV` | `test_mode` | `apps/web/lib/pay/mode.ts:119-123`(키와 어긋나면 `config.intl_pay_invalid`) |
| 2.3 | `DODO_PRODUCT_IDS` | 1.1의 상품 ID 6개 JSON(`{"tarot":"pdt_…",…}`) | 런북 13절 |
| 2.4 | `DODO_PAYMENTS_WEBHOOK_KEY` | 1.3의 서명 시크릿 | `apps/web/lib/pay/mode.ts:160` |
| 2.5 | `STARLOG_INTL_PROVIDER` | `dodo` | `mode.ts:149` |
| 2.6 | `STARLOG_INTL_PAY` | `owner` (**0.3 확인 뒤에만**) | `mode.ts:104-107` |

선결 조건: 한국어 쪽 `STARLOG_PAYMENTS`가 `off`나 `paused`면 영어 판매도 닫힌다(`mode.ts:193-195` `intlSalesOpen`). `owner` 또는 `on`이어야 한다.

설정 점검: 2.6 뒤 `npx wrangler tail`에 `config.intl_pay_invalid`가 없어야 한다(있으면 이름만 찍힌다. `apps/web/lib/pay/mode.ts:80` `payConfigProblems`, 계획 3.8).

## 3. 닫힌 문 — 통행증 없는 사람은 못 산다

| # | 누가 | 할 일 | 볼 곳 | 기대 |
|---|---|---|---|---|
| 3.1 | 에이전트 | 통행증이 없는 브라우저에서 상태 | `GET https://starlog.yeolmaeapps.kr/api/pay/intl/status` | `{"open":false}` (`apps/web/app/api/pay/intl/status/route.ts:25-32`) |
| 3.2 | 에이전트 | 같은 브라우저, 로그인 후 DevTools 콘솔에서 `fetch('/api/pay/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({productId:'tarot',returnTo:'/en',ack:true,locale:'en'})})` | 응답 본문 | `NOT_AVAILABLE`(`apps/web/app/api/pay/orders/route.ts:103`). 다른 코드면 코드와 상태를 기록(실측) |
| 3.3 | 에이전트 | D1에 영어 주문이 안 생겼는지 | `SELECT COUNT(*) AS n FROM orders WHERE provider = 'dodo'` | 3.2 전후로 같은 수 |

## 4. 주문 → 도도 결제창 — 사장님 기기

| # | 누가 | 할 일 | 볼 곳 | 기대 |
|---|---|---|---|---|
| 4.1 | 사장님 | `/en/pay/checkout?product=tarot&returnTo=/en` 을 직접 연다(`apps/web/app/(intl)/en/pay/checkout/page.tsx:40`) | 화면 | "Checkout", 상품 이름 `Tarot reading`, `$3.99`, 환불 요약, 고지 한 줄, 동의 체크칸 |
| 4.2 | 사장님 | 동의 칸을 켜고 "Continue to payment"(`apps/web/lib/i18n/messages/en/pay.json:14`) | 브라우저 주소창 | 도도 결제창으로 이동. 호스트가 `dodopayments.com` 안인지 기록(실측: `dodo-api-notes.md:62`. 밖이면 `BAD_CHECKOUT_URL`로 실패) |
| 4.3 | 에이전트 | 만들어진 주문 행 | `SELECT id, product_id, amount_krw, currency_code, provider, market, locale, status, substr(provider_ref,1,4) AS ref_prefix, withdrawal_ack_at IS NOT NULL AS acked FROM orders WHERE provider = 'dodo' ORDER BY created_at DESC LIMIT 3` | 가장 새 행: `product_id = tarot`, `amount_krw = 399`(컬럼 이름은 그대로, 뜻은 "currency_code의 최소 단위": `apps/web/migrations/0028_order_currency.sql:3-5`), `currency_code = USD`, `provider = dodo`, `market = intl`, `locale = en`(0028 `:9-13`), `status = created`, `ref_prefix = cks_`, `acked = 1`(`withdrawal_ack_at`, `0002_accounts_payments.sql:51`) |
| 4.4 | 사장님 | 결제창 화면 확인 | 도도 결제창 | 합계 $3.99, 할인 코드 입력칸 없음, 통화 바꾸기 없음(세션이 둘 다 끈다: `dodo-api-notes.md:13`). 있으면 기록(실측) |
| 4.5 | 사장님 | 주문 생성에 오류가 없었다 | 4.2의 화면이 정상 | 적응형 통화를 끈 계정에 `billing_currency: "USD"`를 보내도 오류가 없다는 뜻(실측: `dodo-api-notes.md:59`) |

## 5. 결제 → 성공 화면

| # | 누가 | 할 일 | 볼 곳 | 기대 |
|---|---|---|---|---|
| 5.1 | 사장님 | 테스트 카드로 결제. 카드 번호는 도도 문서 https://docs.dodopayments.com/miscellaneous/test-mode-vs-live-mode 에서 찾는다(여기에는 안 적는다. 실제 카드 금지) | 도도 결제창 | 결제 성공 화면 |
| 5.2 | 사장님 | 돌아온 주소를 본다 | 브라우저 주소창 | 도도가 `payment_id`, `status`, `email`을 쿼리로 붙여 돌려보내도(`dodo-api-notes.md:15`) 화면이 뜨자마자 `/en/pay/success?order=<주문 id>`만 남는다(`apps/web/app/(intl)/en/pay/success/EnPaySuccess.tsx:76`, 테스트 `EnPaySuccess.test.tsx:95`). 이메일이 남아 있으면 실패: 기록하고 중단 |
| 5.3 | 사장님 | 화면 문구 | 화면 | 결제 확인 뒤 "Bookmark this page or sign in again with Google …"류 안내(설계 `:498`)와 풀이로 가는 길. 확인은 `POST /api/pay/dodo/confirm`이 도도에 다시 물어서 한다(`apps/web/app/api/pay/dodo/confirm/route.ts:23-36`) |

## 6. D1 확인 — 주문, 결제, 풀이권, 웹훅

| # | 누가 | SQL | 기대 |
|---|---|---|---|
| 6.1 | 에이전트 | `SELECT id, status, payment_key, provider_ref, fail_code FROM orders WHERE provider = 'dodo' ORDER BY created_at DESC LIMIT 3` | 가장 새 행 `status = paid`, `payment_key = pay_…`(도도 결제 ID), `fail_code` 비어 있음 |
| 6.2 | 에이전트 | `SELECT payment_key, total_amount, currency_code, status, mode, method, canceled_amount FROM payments WHERE order_id = '<주문 id>'` | 한 줄. `total_amount = 399`, `currency_code = USD`, **`mode = dodo_test`**, `status = succeeded`(도도의 값. 마이그레이션 테스트 행도 이 값: `apps/web/lib/pay/migrations.currency.int.test.ts:77`), `canceled_amount = 0`. `total_amount = 399`·`USD`를 눈으로 보는 것이 `dodo-api-notes.md:40`의 실측 항목 |
| 6.3 | 에이전트 | `SELECT id, product_id, currency, source, units_total, units_left, status FROM credit_lots WHERE order_id = '<주문 id>'` | 한 줄: `product_id = tarot`, `currency = paid`, `source = order`, `units_total = 1`, `units_left = 1`, `status = active`(`apps/web/migrations/0023_credit_lots_per_product.sql:7-18`) |
| 6.4 | 에이전트 | `SELECT kind, units, lot_id FROM ledger WHERE order_id = '<주문 id>'` | `grant` 1 한 줄 |
| 6.5 | 에이전트 | `SELECT event_id, type, payment_ref, object_id, handled_at IS NOT NULL AS handled FROM provider_events WHERE provider = 'dodo' ORDER BY received_at DESC LIMIT 5` | `type = payment.succeeded`(그 전 `payment.processing` 같은 줄이 있을 수 있음), `payment_ref`가 6.1의 `payment_key`, `handled = 1`(`apps/web/migrations/0029_provider_events.sql:9-18`, 웹훅 `apps/web/app/api/pay/dodo/webhook/route.ts:57-78`) |
| 6.6 | 사장님 | 도도 대시보드 → Webhooks → 전달 기록 | 해당 이벤트가 `200`. 한 번 더 보내기(replay)를 누른다 |
| 6.7 | 에이전트 | 6.6 뒤 6.1·6.2·6.3을 다시, 그리고 `SELECT COUNT(*) AS n FROM payments WHERE order_id = '<주문 id>'` | 값이 그대로, `n = 1`. 결제가 둘이 되면 실패(계획 3.9의 "one payment") |
| 6.8 | 에이전트 | 변조 재전송이 401인지(비밀값 없이): `curl -s -o /dev/null -w "%{http_code}" -X POST https://starlog.yeolmaeapps.kr/api/pay/dodo/webhook -H "webhook-id: tamper_test_1" -H "webhook-timestamp: $(date +%s)" -H "webhook-signature: v1,AAAA" -d '{}'` | `401`. 그 뒤 `SELECT COUNT(*) FROM provider_events WHERE event_id = 'tamper_test_1'` = 0(`route.ts:57`: 서명 실패면 아무것도 안 쓴다) |
| 6.9 | 사장님 | 주문에 넣은 `metadata.order_id`가 결제 객체로 넘어오는지(도도 대시보드 결제 상세의 Metadata 칸) | 보이면 기록, 안 보여도 코드는 `checkout_session_id`로 주문을 찾는다(실측: `dodo-api-notes.md:58`) |

## 7. 풀이가 열린다

| # | 누가 | 할 일 | 볼 곳 | 기대 |
|---|---|---|---|---|
| 7.1 | 에이전트 | 열기 전 무료 비용 카운터를 읽는다. KST 날짜 `<YYYY-MM-DD>`와 조각 `0~7` 여덟 개를 합한다 | `npx wrangler kv key get "cost:<YYYY-MM-DD>:<0~7>" --binding DAILY_KV --remote` (`apps/web/lib/api/spend.ts:16-17,41`. 플래그는 wrangler 버전에 따라 다를 수 있다: 이 명령은 아직 안 돌려 봤다) | 전 합계 `A`. 없는 조각은 0 |
| 7.2 | 사장님 | 5.2의 `returnTo` 쪽으로 가서 타로(한 번 쓸 풀이권)를 연다. 영어 타로는 `/en/tarot/new` → 카드 뽑기 → 결과(`apps/web/app/(intl)/en/tarot/`) | 화면 | "At a glance" 카드가 먼저, 점수 없음, 맨 아래 고지 한 줄과 다음 제안 한 개(`EnTarotResult.tsx:209`) |
| 7.3 | 에이전트 | 열린 뒤 풀이권 | 6.3의 SQL | `units_left = 0`(여전히 `active`). 6.4에 `reserve`, `spend` 줄이 더해짐 |
| 7.4 | 에이전트 | `SELECT id, product_id, status, reading_id FROM unlocks WHERE allocations LIKE '%<lot id>%'` | `status = delivered`(`apps/web/migrations/0002_accounts_payments.sql:91-102`) |
| 7.5 | 에이전트 | 풀이가 영어로 저장됐는지: `SELECT id, locale FROM readings ORDER BY created_at DESC LIMIT 1` (컬럼이 있으면) | `locale = en`(`0030_reading_locale.sql:5`). `created_at` 컬럼이 없으면 `id`로 찾는다 |
| 7.6 | 에이전트 | 7.1과 같은 방법으로 카운터를 다시 읽는다 | 합계 `B > A`. **테스트 결제로 연 풀이는 무료처럼 센다**(설계 `:346-353`). `paidcost:` 쪽(`spend.ts:224-230`)이 같이 늘었는지도 기록(설계에 명시 없음: 실측) |
| 7.7 | 에이전트 | 한국어 구매 화면이 그대로인지(읽기만) | `https://starlog.yeolmaeapps.kr/pricing`, 한국어 결제 화면 | 영어 주문이 한국어 `/me` 주문 내역에 안 보임(`apps/web/lib/pay/orders.ts` 언어 분리, 설계 §5.11) |
| 7.8 | 에이전트 | 10분 넘게 기다린 뒤 6.1 | 주문이 `paid` 그대로 | 크론이 도도 주문을 건드리지 않음. `npx wrangler tail`에 `cron.maintenance_failed`가 없음(런북 2절 4번) |

## 8. 환불 → 환불 행

환불은 **안 연** 풀이만 된다. 4~6단계를 한 번 더 해서 새 주문을 만들고 풀이를 열지 않은 채 둔다. 영어 환불은 7일 안에서 한다(`apps/web/app/api/pay/refund/route.ts` 머리말).

| # | 누가 | 할 일 | 볼 곳 | 기대 |
|---|---|---|---|---|
| 8.1 | 사장님 | `/en/me`의 "Your purchases" | 화면 | 새 주문이 "Paid", "Not opened", 버튼 "Refund $3.99"(`apps/web/lib/i18n/messages/en/pay.json:61-78`) |
| 8.2 | 사장님 | 버튼 → "Yes, refund it" | 화면 | 도도 환불은 비동기라 곧바로 끝나지 않을 수 있다. "Refund in progress"와 "Your refund is being processed…"가 먼저 나올 수 있음(`pay.json`의 `status.refunding`, `refundingNote`) |
| 8.3 | 에이전트 | 환불 행: `SELECT id, refund_ref, order_id, payment_ref, amount, currency_code, basis, status, origin, needs_review FROM provider_refunds WHERE order_id = '<새 주문 id>'` | 한 줄: `basis = order`, `origin = ours`, `amount = 399`, `currency_code = USD`, `needs_review = 0`. `status`는 `sending` → `pending` → `succeeded`로 간다(`apps/web/migrations/0029_provider_events.sql:28-41`). `refund_ref`는 도도가 준 환불 ID |
| 8.4 | 에이전트 | 진행 중 환불이 하나뿐인지 | 8.3의 행 수 | 진행 중(`sending`/`pending`/`review`) 행은 주문당 최대 1(부분 유일 인덱스 `0029_provider_events.sql:43`) |
| 8.5 | 에이전트 | 끝난 뒤(웹훅 `refund.succeeded` 또는 크론 10분 안) 주문·풀이권·원장·결제 | `SELECT status FROM orders WHERE id = '<새 주문 id>'`, `SELECT status, units_left FROM credit_lots WHERE order_id = '<새 주문 id>'`, `SELECT kind, idem_key FROM ledger WHERE order_id = '<새 주문 id>'`, `SELECT status, canceled_amount FROM payments WHERE order_id = '<새 주문 id>'` | 주문 `refunded`. 풀이권 `refunded`(`revoked` 아님). 원장에 `refund` 줄(`idem_key = refund:<lot id>`). 결제 `CANCELED`, `canceled_amount = 399`(`apps/web/lib/pay/refunds.ts:67-68,82-`: 취소는 앞으로만 움직인다). 도도가 환불 메일을 구매자에게 보낸다(`dodo-api-notes.md:38`) |
| 8.6 | 에이전트 | 이벤트 | 6.5의 SQL | `refund.succeeded`가 `handled = 1` |
| 8.7 | 사장님 | 방금 보낸 `pending` 환불이 결제의 환불 목록에 바로 보이는가(실측: `dodo-api-notes.md:60`, 런북 13.2의 `sending` 행 규칙이 이 답에 기댄다). 8.2 직후 곧바로 `GET https://test.dodopayments.com/payments/<pay_…>`를 테스트 키로 호출해 `refunds[].status`만 본다. 키는 셸 변수에서 읽고 출력·기록에 안 남긴다 | 응답의 `refunds` | 보이는지(예/아니오)와 그때의 `status`를 기록 |
| 8.8 | 사장님 | (선택) 세트 부분 환불: set-2027($19.99)을 사서 신년만 열고 환불 | `/en/me`, `provider_refunds` | 금액 $7.00(신년 열음) 또는 $10.00(궁합 열음)(설계 `:203-208`). 도도가 `PARTIAL_REFUND_NOT_ALLOWED`로 거절하면 주문은 `refunding`에 남고 크론이 다시 보낸다(설계 `:448`). 거절 코드를 기록 |

## 9. 기록하고 끝내기

- 결과를 한 곳에 모은다. 아직 모르는 것 다섯 개(`docs/ops/dodo-api-notes.md:54-62`)와 이 문서의 칸을 맞춘다.

| 모르던 것 | 답이 나오는 칸 | 결과 |
|---|---|---|
| 적응형 통화 꺼짐(눈으로) | 1.2 | |
| `metadata.order_id`가 결제 객체로 넘어옴 | 6.9 | |
| 적응형 통화 끈 계정에 `billing_currency: "USD"` 오류 없음 | 4.5 | |
| pending 환불이 결제의 `refunds`에 바로 보임 | 8.7 | |
| `checkout_url` 호스트가 허용 도메인 안 | 4.2 | |
| `total_amount = 399`, `currency = USD` | 6.2 | |

- 위가 채워지면 `dodo-api-notes.md`의 "아직 모르는 것"을 답으로 고치는 것은 별도 작업이다(이 걷기는 그 파일을 안 고친다).
- 걷기가 끝난 뒤 남은 테스트 주문은 라이브 전환 전에 `docs/runbook-payments.md` 13.1로 정리한다(`dodo_test` 주문 전부 환불, 진행 중 환불 없음 확인, 심사 로그인 삭제).
- 이 걷기의 계획상 한계: 환불은 4단계 배포 뒤라서 해 본다. 라이브 키로의 구매·환불 1건은 O8에서 따로 한다.

## 10. 사장님이 해야 하는 칸 요약

0.5, 0.6, 1.1~1.4(도도 대시보드), 2.1~2.6(비밀값), 4.1·4.2·4.4·4.5, 5.1~5.3, 6.6·6.9, 7.2, 8.1·8.2·8.7·8.8. 에이전트는 SQL 읽기와 3단계 확인, 7.1·7.6의 카운터, 6.8의 변조 재전송을 맡는다.
