# 도도페이먼츠 API 메모 (계획 3.1, 2026-12-09)

도도 연동 코드(`apps/web/lib/pay/providers/dodo*.ts`, `lib/pay/dodoOrders.ts`, `app/api/pay/dodo/**`)가 기대는 사실만 적는다. 전부 공식 문서 원문(마크다운 판 `<주소>.md`)을 2026-12-09에 읽은 것이다. 테스트 모드 실측(O3 이후 3.9)은 아직 없다. 키·이메일은 적지 않는다.

계획 3.1은 파일 이름을 `dodo-integration-notes.md`로 적었지만 사장님 지시로 이 이름을 쓴다.

## 코드가 쓰는 사실

| # | 사실 | 출처 |
|---|---|---|
| F1 | 호스트: 테스트 `https://test.dodopayments.com`, 라이브 `https://live.dodopayments.com`. 인증 `Authorization: Bearer <API 키>`. 테스트 키는 `dodo_test_`, 라이브 키는 `dodo_live_`로 시작 | https://docs.dodopayments.com/miscellaneous/test-mode-vs-live-mode , https://docs.dodopayments.com/api-reference/refunds/post-refunds (securitySchemes) |
| F2 | 결제 세션: `POST /checkouts`. 필수는 `product_cart`(`[{ product_id, quantity }]`) 하나뿐. `customer`, `billing_address`, `return_url`, `cancel_url`, `billing_currency`, `metadata`는 선택. 응답 `session_id`(필수), `checkout_url` | https://docs.dodopayments.com/api-reference/checkout-sessions/create |
| F3 | 세션의 `feature_flags.allow_discount_code`(기본 true: 구매자가 할인 코드를 넣을 수 있음)와 `allow_currency_selection`(기본 true: 구매자가 통화를 바꿀 수 있음). 둘 다 `false`로 보낸다 | 같은 페이지, `CheckoutSessionFlags` |
| F4 | `billing_currency`는 "적응형 통화가 켜져 있을 때 청구할 통화". 적응형 통화는 대시보드 Settings → Pricing에서 끌 수 있다 | 같은 페이지, https://docs.dodopayments.com/features/adaptive-currency |
| F5 | 세션 주소는 한 번만 쓰고 24시간 뒤 만료. 결제 뒤 `return_url`에 `payment_id`, `status`, `email` 등이 쿼리로 자동으로 붙는다 | https://docs.dodopayments.com/features/checkout |
| F6 | 세션 조회 `GET /checkouts/{id}` → `payment_id`, `payment_status`(세부 입력 단계면 둘 다 null) | https://docs.dodopayments.com/api-reference/checkout-sessions/get-checkouts |
| F7 | 결제 조회 `GET /payments/{payment_id}`. `total_amount` = "세금 포함, 통화 최소 단위로 고객에게 청구한 총액", `currency`, `tax`, `status`(`succeeded`, `failed`, `cancelled`, `processing`, `requires_*` 등), `metadata`, `checkout_session_id`("세션으로 낸 결제면 세션 ID"), `refunds`(이 결제의 환불 목록: `refund_id`, `status`, `amount`, `currency`, `is_partial`) | https://docs.dodopayments.com/api-reference/payments/get-payments-1 |
| F8 | 환불 목록 `GET /refunds`는 결제 ID로 거를 수 없다(쿼리는 날짜, `status`, `customer_id`, `subscription_id`, 페이지뿐). 그래서 한 결제의 환불은 F7의 `refunds`로 읽는다 | https://docs.dodopayments.com/api-reference/refunds/get-refunds |
| F9 | 환불 만들기 `POST /refunds`: 필수 `payment_id`. `items`를 빼면 전액. 부분은 `items: [{ item_id(= product_id), amount }]`이고 **`currency`를 같이 보내야 고객이 낸 통화로 계산된다**(빼면 정산 통화 금액으로 읽힘). `tax_inclusive` 기본 true. 응답 `refund_id`, `status`(`succeeded`, `failed`, `pending`, `review`) | https://docs.dodopayments.com/api-reference/refunds/post-refunds |
| F10 | 멱등 키: POST에 `Idempotency-Key` 헤더(1~255자). 같은 키·같은 요청이면 첫 응답을 다시 준다. 처리 중이면 409 `IDEMPOTENCY_KEY_IN_PROGRESS`. 키는 24시간 보관 | https://docs.dodopayments.com/api-reference/idempotency |
| F11 | 오류 본문 `{ code, message }`. 분기는 `code`로 | https://docs.dodopayments.com/api-reference/error-codes |
| F12 | 웹훅 서명(Standard Webhooks): 헤더 `webhook-id`, `webhook-timestamp`(초), `webhook-signature`. 서명 대상 `{id}.{timestamp}.{원문 본문}`, 시크릿의 `whsec_`를 떼고 base64 디코드한 키로 HMAC-SHA256 뒤 base64. 헤더에는 `v1,<서명>`이 공백으로 여러 개. 시각 차이 허용: 도도 고유 값은 문서에 없고, "The Standard Webhooks libraries allow 5 minutes"라는 표준 라이브러리 기본값만 적혀 있다. 우리도 5분을 쓴다. 코드 검증에는 Standard Webhooks 공개 테스트 값도 넣었다 | https://docs.dodopayments.com/developer-resources/webhooks |
| F13 | 웹훅 본문 `{ business_id, type, timestamp, data }`, `data.payload_type`(`Payment`, `Refund`, `Dispute` 등). `data`는 문서상 "Event-specific payload"일 뿐, 결제 객체 전체라고 확인되지 않는다(결제 페이로드 페이지 https://docs.dodopayments.com/developer-resources/webhooks/intents/payment 의 마크다운판에는 스키마가 비어 있다). `payment.failed` 예시(handle-payment-failures)에는 `payment_id`, `status`, `total_amount`, `currency`, `customer`만 있고 `metadata`·`checkout_session_id`가 없다. 그래서 웹훅은 본문에 주문 단서가 없으면 `GET /payments/{id}`(F7)로 도도 결제 객체를 다시 읽어 주문을 찾는다 | 같은 페이지, https://docs.dodopayments.com/developer-resources/handle-payment-failures |
| F14 | 재시도: 실패한 전송은 지수 백오프로 최대 8번(즉시, 5초, 5분, 30분, 2시간, 5시간, 10시간, 10시간). "must return a `2xx` status code to acknowledge receipt. Any other response is treated as a failure and the webhook will be retried." 그래서 처리하지 못한 이벤트(다른 호출이 주문을 잡고 있음, 성공 이벤트인데 도도가 아직 처리 중이라고 함, 도도 응답 없음)는 2xx가 아닌 코드로 답한다. 연결·읽기 제한은 30초라서 웹훅 안의 도도 호출은 하나당 8초로 줄인다(한 번 전달에 최대 두 번) | https://docs.dodopayments.com/developer-resources/webhooks |
| F16 | 결제창 주소 예시 `https://test.checkout.dodopayments.com/session/cks_…`. 구매자에게 넘기는 `checkout_url`은 https이고 `dodopayments.com` 또는 그 하위 도메인일 때만 쓴다 | https://docs.dodopayments.com/developer-resources/checkout-session |
| F15 | 판매 주체: "Dodo Payments is your Merchant of Record: the legal seller that calculates, collects, and remits sales tax" | https://docs.dodopayments.com/features/mor-introduction |

## 설계 §5.10 확인 목록

| # | 질문 | 답 |
|---|---|---|
| 1 | `customer`·`billing_address`가 필수인가 | **확인(F2).** 둘 다 선택. 이름·이메일을 보내지 않는다 |
| 2 | 판매 주체 원문, 영수증 발송 | 판매 주체 **확인(F15).** 환불 성공 메일은 도도가 보낸다(https://docs.dodopayments.com/features/transactions/refunds). 결제 영수증 메일 원문은 못 찾음 — 차단 아님 |
| 3 | 세션에서 가격 지정, API로 상품 만들기 | 세션 생성 필드에 금액 칸이 없다(F2). 상품은 `POST /products`로 만들 수 있다(https://docs.dodopayments.com/features/tax-inclusive-pricing). 대시보드에서 만들기로 한다 — 차단 아님 |
| 4 | 세전·달러 금액 필드, 세금 포함, 할인 코드·적응형 통화 끄기 | **문서로 확인(F3, F4, F7).** `total_amount`가 고객이 낸 세금 포함 총액이다. 상품을 세금 포함 가격으로 두면 표시가(3.99)가 그대로 총액이 된다("The displayed price remains the same", tax-inclusive 페이지). 할인 코드·통화 바꾸기는 세션마다 끈다(F3). 적응형 통화는 대시보드에서 끈다. **3.9 실측에서 `total_amount = 399`, `currency = USD`를 눈으로 본다** |
| 5 | 환불 멱등 키, 부분 금액 필드, 결제별 환불 목록, 방금 보낸 pending이 목록에 바로 보이는지 | 멱등 키 **확인(F10)**, 부분 금액 **확인(F9, `currency` 필수에 가깝다)**, 결제별 목록 **확인(F7·F8: `GET /payments/{id}`의 `refunds`)**. **pending이 바로 보이는지는 문서에 없다 — 3.9에서 실측, 그 전까지 4.2의 마지막 규칙(응답 유실)은 멱등 키 재전송으로만 닫힌다(아래 "계획과 다른 점" 2)** |
| 6 | 웹훅 재시도, 분쟁·환불 이벤트 원문, `challenged`·`expired`의 뜻 | **확인.** 재시도 F14. 이벤트 이름(웹훅 생성 API의 `EventType`): `payment.succeeded/failed/processing/cancelled`, `refund.succeeded/failed`, `dispute.opened/expired/accepted/cancelled/challenged/won/lost`(https://docs.dodopayments.com/api-reference/webhooks/create-webhook). 분쟁 페이지 원문: `dispute.challenged` "Evidence has been submitted to contest the dispute", `dispute.expired` "The response window passed without resolution — Typically resolves against you"(https://docs.dodopayments.com/developer-resources/webhooks/intents/dispute) |
| 7 | 지급 수수료와 주기 | 이번에 안 읽음 — 코드와 무관, 차단 아님 |
| 8 | 돌아오는 주소의 `email` 쿼리를 끌 수 있는지 | 끄는 설정을 문서에서 못 찾음(F5). 계획 7.2대로 화면이 뜨자마자 쿼리를 지운다 |
| 9 | 세션 ID로 결제를 찾을 수 있는지 | **확인(F6).** 구매자가 돌아온 경로(확인 라우트)는 주문의 세션 ID로 결제 ID를 찾는다 |

## 계획·설계와 다른 점 (문서를 따름)

1. **환불 목록 조회.** 계획 3.3의 `listRefunds(paymentId)`는 `GET /refunds`에 결제 필터가 없어서(F8) `GET /payments/{id}`의 `refunds`로 구현했다.
2. **멱등 키가 있다(F10).** 설계 §5.6·계획 4.2는 "멱등 키가 있는지 모른다"를 전제로 응답 유실 시 사람에게 넘긴다. 문서상 24시간 안에는 같은 키(선점 행 `id`)로 다시 보내면 첫 결과를 돌려받는다. 4.2에서 반영할지는 그때 정한다(이번 단계는 키를 보내는 자리만 만든다).
3. **할인 코드·통화 선택 끄기(F3).** 설계는 대시보드 설정으로만 적었다. 세션마다 `feature_flags`로도 끈다. 정상 결제가 금액 불일치(B13)로 잡히지 않게 하는 장치다.
4. **부분 환불에 `currency`(F9).** 설계 §5.4는 `items`만 적었다. `currency`를 빼면 정산 통화 금액으로 읽힌다.

## 아직 모르는 것 (3.9 실측 대상)

- **대시보드 설정 → Pricing에서 적응형 통화가 꺼져 있는지 눈으로 확인.** `billing_currency`는 적응형 통화가 켜져 있을 때만 적용된다(F4). 켜져 있으면 구매자 통화로 청구돼 정상 결제가 금액 불일치(B13)로 잡혀 전액 환불될 수 있다.

- 세션의 `metadata.order_id`가 결제 객체 `metadata`로 넘어가는지. 코드는 `metadata.order_id` 또는 `checkout_session_id`(F7, 확인됨) 어느 쪽이든 주문을 찾는다.
- 적응형 통화를 끈 계정에 `billing_currency: "USD"`를 보내도 오류가 없는지.
- 방금 보낸 `pending` 환불이 결제의 `refunds`에 바로 보이는지(4.2 차단 조건의 남은 절반).
- 결제 객체에 승인 시각 칸이 따로 없어 `payments.approved_at`에는 `created_at`을 적는다.
- 실제 `checkout_url`의 호스트가 `isDodoCheckoutUrl`(`providers/dodo.ts`)이 허용하는 도메인 안인지. 밖이면 영어 결제창 만들기가 전부 `BAD_CHECKOUT_URL`로 실패한다(안전한 쪽 실패).

## 4단계에서 챙길 것 (3단계 재검토 2026-12-09)

- `STARLOG_INTL_PROVIDER`가 빠지면 `dodoProvider()`가 불리지 않아 설정 문제 로그가 안 남는다. `intlOrder`가 `PAY_UNAVAILABLE`을 돌려주기 전에 설정 로그를 한 번 부를 것.
- 같은 기준의 환불 행이 `failed`로 있으면 새 행을 넣지 않는다(`dodoOrders.ts`). 4.2 재시도는 같은 행을 다시 쓰는 방식이어야 한다.
- 주문을 못 찾은 이벤트와 `unreadable` 이벤트는 `handled_at` 없이 남는다. 4.6 크론은 이것들을 끝없이 다시 시도하지 말고 알림만 내고 넘어갈 것.
