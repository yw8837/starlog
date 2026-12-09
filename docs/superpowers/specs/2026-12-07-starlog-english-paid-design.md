# 스타로그 영어판 유료 출시 설계

- 날짜: 2026-12-07
- 상태: 설계 2차 (2026-12-07 독립 검토의 치명 3건·중요 24건 반영. 사장님 확인 전, 코드 없음)
- 요청: 결제사 승인만 나면 바로 팔 수 있게 영어판을 끝까지 준비한다. 5상품 전부와 묶음, 달러 가격, 결제사는 바꿔 끼울 수 있게.
- 구현 계획: `docs/superpowers/plans/2026-12-07-starlog-english-paid.md`
- 선행: `docs/superpowers/plans/2026-12-02-starlog-english-phase1.md`(영어 무료 화면, "The payment seam" 절), `docs/superpowers/specs/2026-10-02-starlog-p6-languages-design.md`(D11 프롬프트 구조, D15 "프리미엄은 한국어만"은 이번에 뒤집힘), `docs/superpowers/specs/2026-10-01-starlog-p4-accounts-payments-design.md`(주문·원장), `docs/runbook-payments.md`
- 브랜치: `feat/en-routes`

경로 표기: 앱 코드는 `apps/web/` 기준, `scripts/`·`content/`·`docs/`는 저장소 루트 기준이다.

## 0. 한눈에 보기 + 사장님이 확인할 기본값

영어판(`/en`)에 한국어판과 같은 5상품과 묶음을 달러로 판다. 결제는 도도페이먼츠(달러, 도도가 띄우는 결제창)를 기본으로 하고, 토스 해외 결제(원화)를 같은 인터페이스 뒤에 대안으로 둔다. 결제사 승인 전에는 아무것도 팔리지 않는다. 그동안은 출시 알림 신청만 받는다. 승인 뒤 사장님이 라이브 키를 넣고 판매 스위치(비밀값)를 켜는 순간부터 팔린다.

2차에서 바뀐 큰 줄기:

- 판매 스위치는 워커 변수가 아니라 비밀값이고 `off|owner|on` 세 단계다(§10). 사장님만 살 수 있는 단계가 생겼다.
- 테스트 키로 한 결제는 운영에서 사장님 기기와 심사 계정만 할 수 있고, 진짜 결제로 치지 않는다. 진짜인지는 배포의 키가 아니라 그 풀이권을 만든 결제의 mode로 판정한다(§5.3).
- 도도 환불은 비동기라 환불 기록 테이블을 두고, 보내기 전에 도도에 먼저 물어본다(§5.6).
- 해외 출생 사주는 검증 스키마 4곳과 계산 경로 6곳을 다 바꾼다(§7.1).
- 영어와 한국어의 주문·풀이권·풀이가 한 계정에서 섞이지 않게 나눈다(§5.11).
- 3차(두 번째 독립 검토와 사장님 두 번째 질문 창)에서 바뀐 것: 심사 계정 허용 확정, 환불 선점 행, 금액 불일치 환불의 기준, 도도 대시보드 부분 환불은 검토 대기, 영어 탈퇴 화면, 운영 마이그레이션 시점, 마이그레이션 번호(0027 알림 → 0028 통화 → 0029 이벤트 → 0030 풀이 로케일).
- 사장님 결정이 필요한 것은 §14 한 곳에 모았다. 계획은 추천 기본값으로 짜되, 결정에 따라 달라지는 과제에 표시를 달았다.

### 결정표

| # | 결정 | 내용 | 출처 |
|---|---|---|---|
| D1 | 상품 | 영어 5상품 전부 + 묶음. 만드는 순서: 타로 풀이 → 사주 풀이 → 2027 신년 → 궁합 → 깊은 타로 | 사장님 12/07 질문 창("5종 전부 + 묶음") |
| D2 | 가격 | 타로 3.99, 사주 9.99, 궁합 9.99, 깊은 타로 7.99, 신년 12.99, 묶음 19.99 달러. 한 표에서 바꾸고, 가격은 시장별 함수로 낸다 | 사장님 12/07("중간"), "금액은 좀 조절해도 될 것 같고" |
| D3 | 환불 | 한국어판과 같게. 열기 전 7일 안 전액, 생성 실패 시 환불 | 사장님 12/07("한국어판과 같게"), `lib/pay/catalog.ts`의 `REFUND_DAYS = 7` |
| D4 | 결제사 | 코드에서 바꿔 끼울 수 있게. 도도(USD, 호스팅 결제창, 서명 검증 웹훅, 분쟁 처리) + 토스 해외(KRW) 둘 다 준비 | 사장님 12/07("둘 다 준비") |
| D5 | 신청·키 | 결제사 신청, 라이브 키 입력(`npx wrangler secret put`)은 사장님이 직접 | 사장님 계속 유효한 제약 |
| D6 | 구독 | v1에 구독·선불 묶음권 없음. 건별 결제만. 나중에 넣는 길은 막지 않는다 | 사장님 12/07 대화("건바이건으로 결제한단거지?") |
| D7 | 금지 | 가짜 카운터, 타이머, 가짜 정가, 결과 약속, 점수 | 메모리 `starlog-reading-style`, 풀이 규칙 |
| D8 | 고지 | "오락과 자기 성찰용" 문구를 결제 화면·가격 페이지·풀이 끝·약관에 | 도도 심사 조건(§2.1), 벤치마크(§2.2) |
| D9 | 법무 | 영어 법무 페이지는 한국어 것을 바탕으로 초안 + 한국어 차이 요약. 사장님이 읽고 승인한 뒤에만 게시. 변호사 검토 단계 없음 | 사장님 12/07 질문 창 |
| D10 | 평가 비용 | 영어 품질 평가의 실제 AI 호출은 견적 → 5회 실측 → 사장님 승인 뒤 | 전역 규칙(돈 드는 반복 실행) |
| D11 | 검색 | 원어민 검수 전까지 영어 쪽 전부 noindex | 2026-12-02 계획 |
| D12 | 한국어 불변 | 한국어 HTML 바이트 동일(게이트). 한국어 코드는 영어 코드를 import하지 않는다 | 2026-12-02 계획 Global constraints |
| D13 | SNS | 영어 전용 계정은 사장님이 만든다 | 사장님 12/07("영어 전용 계정 새로") |
| D14 | 카드 그림 | `/en`에 스타로그 영어 카드 그림. 별도 작업으로 진행 중 | 사장님 12/07("스타로그 카드를 영어판에") |

### 이 문서가 고른 기본값 (사장님이 바꿀 수 있음)

| # | 기본값 | 대안 | 고른 이유 |
|---|---|---|---|
| B1 | 금액 컬럼은 기존 `amount_krw`를 "그 주문 통화의 최소 단위 금액"으로 쓰고 `currency_code` 컬럼을 더한다(달러는 센트: 3.99 → 399) | 새 컬럼 `amount_minor` | 테이블 재생성과 한국어 쿼리 수정이 줄어든다. 컬럼·타입 이름을 `currency`가 아니라 `currency_code`/`CurrencyCode`로 한 것은 `lib/pay/ledger.ts:24-25`의 `Currency = "paid" \| "free"`와 `credit_lots.currency`가 이미 있어서다 |
| B2 | 도도 결제 기록은 `payments.mode`에 새 값 `dodo_test`/`dodo_live` | `provider` 컬럼만 더하고 mode 재사용 | 토스는 라이브인데 도도는 테스트인 기간이 반드시 생긴다 |
| B3 | 영어 구매도 로그인 필수(Google) | 비로그인 구매 | 한국어 원장이 계정 기준이다 |
| B4 | 영어 묶음은 한국어 `set-2027`과 같은 구성(2027 신년 + 궁합) | 영어 전용 묶음 | 카탈로그의 `includes`를 그대로 쓴다. 사장님 12/07 결정으로 묶음 유지(§14 정해진 것 2) |
| B5 | 웹훅 서명은 의존성 없이 직접 검증(WebCrypto HMAC-SHA256) | `standardwebhooks` 패키지 | 의존성과 워커 크기(§12.4)를 늘리지 않는다 |
| B6 | 토스 대안으로 팔 때 영어 화면 가격은 원화로만 표시 | 달러 환산 병기 | 환산값은 실제 청구액과 달라진다 |
| B7 | 분쟁이 열리면 그 주문의 안 쓴 풀이권만 잠그고, 이미 받은 풀이는 지우지 않는다 | 분쟁 즉시 열람 차단 | 열람 차단은 "상품 미제공" 주장에 불리하다 |
| B8 | 판매 스위치 `STARLOG_INTL_PAY`는 비밀값, `off\|owner\|on` | 워커 변수 | `wrangler.jsonc:56` 주석: 배포가 대시보드 변수를 파일 값으로 덮는다. 변수로 두면 대시보드에서 켠 판매가 다음 배포에 꺼진다. `STARLOG_PAYMENTS`도 같은 이유로 비밀값이다(`docs/runbook-payments.md:23`) |
| B9 | 도도 테스트 결제는 운영 워커에서 사장님 기기(`sl_owner` 쿠키, `lib/security/owner.ts:10`)와 심사 계정만. 별도 워커·D1은 만들지 않는다 | — | **사장님 12/07 결정(첫 번째 창: 사장님만, 두 번째 창: 심사 계정 추가).** 워커가 하나뿐이다(`wrangler.jsonc:3,46-47`). 한국어 주문 라우트가 이미 심사 계정을 사장님 통행증처럼 친다(`app/api/pay/orders/route.ts:40`). 영어도 같은 장치를 쓴다 |
| B10 | 영어 주문·풀이권·풀이는 영어 화면에서만, 한국어 것은 한국어 화면에서만 보이고 쓰인다. 한국어 화면은 한 글자도 안 바꾼다 | — | **사장님 12/07 결정.** 섞이면 한국어 화면이 달러 금액을 원으로 찍는다(`app/(ko)/me/OrderHistory.tsx:66`의 `won(item.amount)`). 한국어 화면을 안 고치려면 섞이지 않게 해야 한다 |
| B11 | 묶음 부분 환불의 단품가는 주문 통화의 가격표에서 읽는다. 주문 시점 단품가는 저장하지 않는다 | 주문에 단품가 저장 | 지금 한국어도 오늘의 카탈로그 가격을 읽는다(`lib/pay/catalog.ts:90-92` 주석). 같은 한계와 같은 운영 규칙(환불 기간 안의 묶음이 있으면 단품가를 바꾸지 않는다, `docs/runbook-payments.md:142`)이 달러 표에도 걸린다 |
| B12 | 영어 화면은 서버가 준 한국어 `message`를 쓰지 않고 오류 코드로 영어 문구를 고른다 | 서버가 로케일별 문구를 냄 | 서버 문구는 전부 한국어다(`lib/api/http.ts:56-71`). 서버를 안 고치면 한국어 위험이 0이다 |
| B13 | 결제는 됐는데 금액·통화가 주문과 다르면 풀이권을 주지 않고 자동 전액 환불 + 운영 알림 | 반영 안 하고 로그만 | 로그만 남기면 고객은 돈만 내고 아무것도 못 받는다 |
| B14 | 분쟁이 난 계정은 새 주문을 막는다(운영자가 풀 수 있음) (§14 Q15) | 막지 않음 | 차지백 반복 방지 |

## 1. 목표와 비목표

### 들어간다

- 영어 5상품 + 묶음의 구매, 생성, 열람, 환불, 분쟁, 탈퇴 처리까지 전 구간.
- 결제사 인터페이스(토스, 도도, 목업)와 통화 컬럼.
- 영어 유료 풀이 생성(프롬프트, 검증, 목업, 골든 픽스처, 평가 절차와 합격 기준).
- 해외 출생 사주의 서버 계산.
- 영어 법무·커머스 페이지(가격, 환불, 약관, 개인정보, 문의)의 뼈대와 초안.
- 영어 API 오류 문구.
- 출시 알림 신청, 그리고 **사전 고객 모으기**(§4.7): 사장님 12/07 요청("커뮤니티 활동도 … 반응도 확인하고 고객도 미리 모으는거야"). 규칙상 할 수 있는 범위와 못 하는 것을 §2.4에 적었다.
- 결제사 심사용 로그인.
- 판매 스위치와 출시 순서, 게이트.

### 빠진다

- 구독, 선불 묶음권, 코인(D6). 인터페이스에 `kind: "one_time"` 자리만 남긴다.
- 영어 외 언어. 가격 함수는 시장을 받지만 시장은 `kr`과 `intl` 둘뿐이다.
- 영어 카드 그림 붙이기(D14, 별도 작업 진행 중).
- 영어판 Meta 픽셀(사장님이 켜라고 하기 전까지 꺼 둔다. `components/seo/ConsentBanner.en.tsx:23-25` 주석).
- Play 결제의 영어화.
- 법무 본문 게시(D9).
- 영어 유료 풀이의 공유 링크(한국어 `PremiumShare`의 영어 대응). v1은 결과 화면까지만.
- 주문 시점 단품가 저장(B11).
- 봇 탐지를 속이거나 규칙을 어기는 커뮤니티 게시. 하지 않는다.

## 2. 벤치마크 근거

부모 조사 보고 4건에서 이 설계에 쓴 것만 적는다. 숫자는 조사 시점의 공개 자료 기준이고, "회사 발표"는 검증되지 않은 자기 발표다.

### 2.1 결제사

| 사실 | 출처 | 설계에 주는 뜻 |
|---|---|---|
| Paddle은 금지 14번으로 "pseudo-science ... clairvoyance, horoscopes, fortune-telling" 디지털 서비스를 금지 | https://www.paddle.com/support/what-products-am-i-not-allowed-to-sell-on-paddle (2026-04-13 개정) | Paddle 불가 |
| Polar는 금지 31번에 같은 문구 | https://polar.sh/docs/merchant-of-record/acceptable-use (시행 2026-10-01) | Polar 불가 |
| Stripe는 한국 사업자 미지원 | https://stripe.com/global , https://docs.stripe.com/payments/countries/korea | Stripe 불가 |
| Lemon Squeezy는 신규 가입 중단, 2027-03-31 종료 | 부모 조사 | 불가 |
| 도도는 "Spiritual & Astrology services"를 "Categories That Often Require Review" 4번에 두고 조건이 "Entertainment only; no claims or predictions". 금지 15번은 영적 상담·유료 기도·의례, 금지 3번은 "AI-generated PDFs with little value" | https://docs.dodopayments.com/miscellaneous/merchant-acceptance | 가능하지만 심사 대상. 문구에서 예언·결과 약속을 빼야 하고(D7과 같은 방향), "값어치 없는 AI 생성물"로 안 보이게 견본과 근거 설명을 보여 줘야 한다 |
| 도도 지급 허용 국가 127번 "Republic of Korea" | https://docs.dodopayments.com/miscellaneous/accepted-countries-and-territories | 한국 사업자 가능 |
| 도도 수수료 4% + 40센트, 미국 밖 카드 +1.5%, 분쟁 30달러, 환불 건당 1달러, 최소 지급 100달러(50까지 낮춤 가능), 심사 영업일 1~3일, 거절 시 이의 1회 | 부모 조사(도도 가격·문서) | 3.99달러 상품은 수수료가 약 0.62달러(15.5%, 미국 밖 카드 기준 계산: 3.99 × 5.5% + 0.40). 환불 1건의 1달러가 소액 상품에서 크다 |
| 토스 해외: PayPal 4.0% + 0.3USD + 환전 2.5%(부가세 별도), 원화 정산, 환불 시 수수료 미반환. 해외카드 등록 2영업일 + 카드사 10~14일 | 부모 조사, `docs/superpowers/specs/2026-10-02-starlog-p6-languages-design.md:434` | 대안으로 유지. 스키마 변경 없이 붙는다 |

**조사가 확인 못 한 것**

- 도도가 판매 주체(Merchant of Record)라는 문장의 원문 페이지. context7 색인 설명에는 "comprehensive Merchant of Record solution"이라고 나오지만 도도 문서 본문에서 직접 인용하지 못했다.
- 도도 지급 수수료(문서끼리 숫자가 다름).
- 토스가 운세 업종의 해외 결제를 허용하는지. 엑심베이는 사주·운세 불가로 분류한다는 2차 자료만 있다.
- 도도의 계정 보류 불만 사례의 실제 빈도.

### 2.2 해외 서비스

| 사실 | 설계에 주는 뜻 |
|---|---|
| Co-Star: 소액 단건 2.99~11.99달러 + 월 8.99 | 단건 3.99~12.99 가격대가 시장 안에 있다 |
| 영어 AI 사주 사이트(guanzizai): 29.99달러 단건, 결제 전 견본 미리보기, 7일 환불, "for entertainment and self-reflection purposes only" | 견본 + 7일 환불 + 고지 문구는 이미 통하는 조합. 우리 가격은 그 3분의 1 |
| astro.com 26.90, Cafe Astrology 2.95~16 | 건별 판매가 오래된 정상 모델 |
| Nebula/Hint/Astroline: 1달러 체험 뒤 월 30~50달러 자동 청구, 가짜 카운터·타이머. 불만이 여기에 집중 | D6·D7의 근거. "구독 아님, 한 번만 결제"를 결제 화면에 적는다 |
| Hint 퍼널: 31화면, 블러 결과 4곳 노출, 업셀 13개 | 따라 하지 않는다. 잠금은 화면당 한 곳, 결제 뒤 제안은 한 개 |
| 16Personalities 30일 환불 | 7일이 짧다는 민원이 나오면 올릴 여지(환불 일수는 상수 하나) |
| Her World의 AI BaZi 후기: 근거 설명과 겁주지 않는 톤은 호평, 한자 용어 번역이 어색하다는 지적 | 영어 프롬프트에서 용어는 쉬운 말 + 괄호 안 원어. 원어민 검수 항목에 용어 표 포함 |

**조사가 확인 못 한 것**: 레딧 사용자 반응(앱 브라우저에서 차단됨), 큰 서비스들이 쓰는 결제사, 단계별 전환율, 말레이시아 광고 규제, 영어권의 지불 의향 직접 근거.

### 2.3 한국 서비스

| 사실 | 설계에 주는 뜻 |
|---|---|
| 사주아이: 990원 단건, 가입 165만·누적 매출 50억 초과(회사 발표), 결제 뒤 링크 공유·궁합 | 결제 뒤 "다음 풀이" 제안은 궁합 방향이 자연스럽다 |
| 타이트사주: 연애 → 궁합 → 결혼 순 구매, 재구매율 약 35%(회사 발표) | 사주 풀이 뒤 궁합 제안 |
| 헬로우봇 일본판 불만: 한국어 잔존, 결제 내역 소실 | 영어 화면에 한글 0 검사(e2e), 주문 내역은 `/en/me`에 항상 표시 |
| Sajuping 불만: "위로 위주라 유료로 안 끌림" | 유료 풀이는 근거(어느 카드, 어느 기둥)를 보여 준다 |

원칙과 충돌해서 안 가져오는 것: 날짜별 운세 그래프(점수, D7).

### 2.4 커뮤니티 (사전 고객 모으기의 조건)

| 곳 | 조사 결과 | 할 수 있는 것 |
|---|---|---|
| 레딧 | 앱 브라우저에서 안전 제한으로 안 열렸다. 규칙 원문 미확인 | 글 초안까지. 올리기는 사장님이 규칙을 보고 직접 |
| 해커뉴스 | AI가 쓴 글·댓글 금지 | 초안도 사장님이 자기 말로 고쳐 써야 한다. 내가 올리지 않는다 |
| 프로덕트헌트 | 등록은 가능, AI 댓글 금지 | 등록 문안 초안. 댓글 응대는 사장님 |
| HardwareZone, Lowyat | 약관상 광고 금지 | 하지 않는다 |
| 우리 채널(인스타·스레드·틱톡·X) | 가능. 사실적 AI 그림에는 AI 표시 | 영어 전용 계정(D13)이 생기면 만드는 과정·피드백 요청 글을 올린다 |
| 인디해커스 | 제작 일지 가능 | 사장님 계정으로, 초안은 내가 |
| 말레이시아 | 이슬람 당국이 점술을 문제 삼은 사례가 있다. 광고 규제는 확인 못 함 | 말레이시아를 겨냥한 글·광고는 하지 않는다 |

정직하게 적는 한계: 출시 알림 폼은 동의 문구가 법무 문구라 승인(D9) 전에는 못 켠다. 영어 사이트는 noindex다. 영어 계정도 아직 없다. 그래서 지금 상태로는 모이는 사람이 사실상 0이다. 사장님이 순서를 정했다(12/07 두 번째 창): 영어 계정을 만들고, 알림 문구를 약관보다 먼저 승인해 폼을 켠다(§4.6, §4.7).

## 3. 상품과 가격

### 3.1 상품표

| 상품 ID | 영어 이름(초안) | 달러 | 센트 | 한국어 가격 | 비고 |
|---|---|---|---|---|---|
| `tarot` | Tarot reading | 3.99 | 399 | 2,900원 | |
| `saju` | Saju reading | 9.99 | 999 | 4,900원 | |
| `tarot-deep` | Deep tarot (10-card Celtic Cross) | 7.99 | 799 | 7,900원 | |
| `match` | Compatibility reading | 9.99 | 999 | 7,900원 | |
| `newyear-2027` | Your 2027 | 12.99 | 1299 | 14,900원 | `closesAt` 2027-12-01 KST는 한국어와 공유 |
| `set-2027` | 2027 + Compatibility set | 19.99 | 1999 | 18,900원 | 낱개 합 22.98. 차액 2.99는 실제 차액이라 "save $2.99"라고 써도 된다 |

상품 ID는 한국어와 같다(`lib/pay/catalog.ts`의 `ProductId`). 영어 이름은 `lib/i18n/messages/en/`의 새 네임스페이스에 두고 카탈로그에는 넣지 않는다. 영어 이름은 원어민 검수 대상이다.

상품 이름만 바꿔서는 도도 조건("no claims or predictions")을 못 피한다. 한국어 신년 풀이는 열두 달을 달별로 읽고(`lib/ai/prompts/newyear.ts:119-122`), 궁합은 "앞으로 1년"을 다룬다(`lib/config.ts:62,64`, `lib/ai/prompts/match.ts:324`). 한국어 프롬프트도 등급·날짜 지정·장담을 금지하고 "조건으로 말한다"고 적고 있지만, 달별 흐름이라는 구조 자체가 예측으로 읽힐 수 있다. **사장님 12/07 결정:** 두 상품을 영어판에 넣되 성찰형으로 다시 짠다. 달마다(신년) 또는 한 해에 걸쳐(궁합) "눈여겨볼 주제와 해 볼 일"을 말하고, "이런 일이 생긴다"는 문장은 쓰지 않는다. 영어 프롬프트는 이 두 상품을 한국어 번역이 아니라 새로 설계한다(§6.2). 묶음은 유지한다. 영어 이름도 여기에 맞춘다: `newyear-2027`은 "Your 2027: themes to watch"(초안), `match`는 "Compatibility: how you two work together"(초안). 위 표의 이름은 이 초안으로 읽는다. 검증기와 평가에 "예측·단정 없음" 규칙이 들어간다(§6.3, §6.5).

### 3.2 시장별 가격

2026-12-02 계획의 "The payment seam"을 구현한다. 영어 화면은 `lib/pay/**`를 import할 수 없고(`lib/i18n/enLinks.test.tsx:77`의 `BANNED_MODULE`), 검사기는 import를 따라 들어가며 타입만 쓰는 import만 봐준다(같은 파일 `:201-204`). `lib/pay/catalog.ts`는 `SITE.price`를 읽는다(`:44-45`). 그래서 파일을 둘로 나눈다. 금지 테스트는 좁히지 않는다.

```ts
// lib/intlPrice.ts (새 파일. lib/pay 밖, catalog를 import하지 않는다. 영어 화면과 서버가 같이 쓴다)
export type CurrencyCode = "KRW" | "USD";
export const INTL_USD_CENTS = { tarot: 399, saju: 999, "tarot-deep": 799, match: 999, "newyear-2027": 1299, "set-2027": 1999 } as const;

// lib/pay/price.ts (새 파일. 서버 전용)
export type Market = "kr" | "intl";
export type ProviderId = "toss" | "dodo" | "play" | "mock";
export interface Price { amount: number; currencyCode: CurrencyCode; provider: ProviderId } // amount = 최소 단위
export function priceFor(productId: ProductId, market: Market, intlProvider: "dodo" | "toss" | null): Price | null;
export function unitPrice(productId: string, currencyCode: CurrencyCode): number | undefined; // 환불 계산용 단품가
```

- `kr` → `PRODUCTS`의 `krw`, `KRW`, `toss`. 지금 동작과 같다.
- `intl` + 도도 → `INTL_USD_CENTS`, `USD`, `dodo`.
- `intl` + 토스(대안) → `PRODUCTS`의 `krw`, `KRW`, `toss`(B6).
- `intl` + 결제사 없음 → `null`.
- 달러 표의 키가 카탈로그의 상품 ID와 정확히 같은지는 테스트가 지킨다(테스트는 catalog를 import해도 된다).
- 가격을 바꾸려면 달러 표와 도도 대시보드 상품 가격 두 곳을 같이 바꾼다. 어긋나면 §5.3의 금액 대조가 그 결제를 자동 환불한다. 환불 기간 안의 묶음 주문이 있으면 단품가는 바꾸지 않는다(B11).
- 시장은 주문을 만들 때 페이지 로케일에서 정한다(IP 아님). 주문 행에 저장하고 그 뒤로는 주문 행만 믿는다.
- 영어 화면의 금액 표시는 `lib/i18n/money.ts`의 `formatMoney(amount, currencyCode, locale)` 하나로 한다. 원화 전용 `formatKrw`는 이미 있다(`lib/i18n/intl.ts:18`, 테스트 `lib/i18n/intl.test.ts:11-17`). 그대로 둔다. 한국어 화면의 `won()`도 건드리지 않는다.

### 3.3 환불 금액 (묶음)

`refundAmount(price, kept, refunded)`는 남긴 풀이의 단품가를 `productById(id)?.krw`에서 읽는다(`lib/pay/catalog.ts:94-97`). 원화 전용이다. 달러 묶음(1999)에서 신년을 열었으면 1999 − 14900 → 0이 된다. 고친다:

- `refundAmount(price, kept, refunded, unit = (id) => productById(id)?.krw)`: 네 번째 인자로 단품가 조회 함수를 받는다. 기본값이 지금 동작이라 한국어 호출 결과는 같다.
- 부르는 세 곳이 주문의 `currency_code`를 같이 읽어 `unitPrice`를 넘긴다: `lib/pay/ledger.ts:487`(환불 잠금), `:561`(환불 목표 `refundTarget`), `:659`(화면의 환불 가능 금액).

| 상황 | 계산(센트) | 환불 |
|---|---|---|
| 묶음 둘 다 안 엶 | 1999 | 19.99 |
| 신년만 엶 | 1999 − 1299 | 7.00 |
| 궁합만 엶 | 1999 − 999 | 10.00 |
| 둘 다 엶 | 환불 없음 | 0 |

## 4. 진입점별 구매 흐름

공통 규칙:

- 무료 범위는 지금 그대로다(메모리 `starlog-login-rule`). 로그인 없이: 지금의 한 장, 공유 링크, 탄생 카드, 사주 차트, 등급 카드.
- 잠금은 화면당 한 곳. 잠긴 자리에는 블러 대신 "이 풀이에 들어 있는 것" 목차와 견본 한 단락을 보여 준다.
- 견본은 고정 예시(가상의 생일)로 만든 실제 풀이 일부다. "Sample reading"이라고 표시한다. 그 사람 결과인 척하지 않는다.
- 결제 화면에 적는 것: 상품 이름, 금액과 통화, "One-time payment. Not a subscription.", 환불 요약(7일, 열기 전), "For entertainment and self-reflection." 고지, 약관·환불 정책 링크, 결제사가 결제를 처리한다는 한 줄(업체 이름은 결제창에서 도도가 직접 보여 준다).
- 없는 것: 카운터, 타이머, 줄 그은 정가, "N명이 보는 중", 점수.
- 결제 뒤 제안은 한 개, 결과 화면 맨 아래에.

| 진입점 | 무료로 남는 것 | 잠금 위치 | 결제 뒤 다음 제안 |
|---|---|---|---|
| `/en` 홈 | 지금의 한 장, 탄생 카드, 사주 차트, 등급 카드 입구 | 없음. 상품 줄(가격 표시)만 추가 | — |
| `/en/saju/chart` | 차트 전체 | 차트 아래 "Full Saju reading" 한 곳 | 궁합 |
| `/en/saju/grade` | 등급 카드, 공유 | 카드 아래 "Why this grade — your full reading" 한 곳(사주 풀이로 연결. 한국어의 1,900원 '등급 이유' 상품은 v1 영어에 없음) | 2027 |
| `/en/now` | 지금의 한 장과 한 줄 풀이, 공유 | 결과 아래 "Ask a real question — 3-card reading" 한 곳(타로 풀이) | 깊은 타로 |
| `/en/birth-card/[card]` | 탄생 카드 설명, 공유 | 설명 아래 "Your 2027 with this card" 한 곳 | 묶음(신년을 샀으면 궁합 단품) |

판매가 열리기 전(§10)에는 위 잠금 자리가 전부 출시 알림 신청으로 바뀐다.

### 4.6 출시 알림 신청

- 잠금 자리와 `/en/pricing`에 이메일 한 칸 + 관심 상품 + 동의 체크.
- 저장: 새 테이블 `launch_notify(id, email, locale, product_id, source_path, consent_at, created_at, unsubscribe_token, unsubscribed_at, notified_at)`. 이메일은 평문 저장(보내려면 필요). `UNIQUE(email, product_id)`로 같은 이메일·상품은 한 줄. 이메일은 로그·응답·분석 이벤트 어디에도 남기지 않는다.
- 봇 차단은 기존 Turnstile과 rate limit을 쓴다.
- **남의 주소를 넣는 문제.** 메일 발송 수단이 없어 확인 메일(이중 동의)을 보낼 수 없다. 대신: 한 주소에 한 번만 보낸다, 그 한 통에 수신 거부 링크를 넣는다, 폼에 "주소가 맞는지 확인해 달라"는 줄을 넣는다. 발송 수단이 생기면(§14 Q11) 이중 동의로 바꿀 수 있다.
- **수신 거부.** `/en/notify/unsubscribe?t=<토큰>`이 `unsubscribed_at`을 찍는다. 로그인 없이 된다. 토큰은 추측할 수 없는 무작위 값이다.
- **보관.** 알림을 보낸 뒤 30일, 또는 신청 뒤 12개월 가운데 먼저 오는 날에 지운다(제안값. 개인정보 초안에 적고 사장님이 승인, §14 Q6). 수신 거부한 줄은 30일 뒤 지운다. 크론이 지운다(§5.9). 지금 크론의 정리 목록에는 이 테이블이 없다(`lib/pay/maintenance.ts:84-99`).
- 계정과 연결이 없으므로 탈퇴로는 못 지운다. 수신 거부 링크나 `/en/contact` 요청으로 지운다.
- 고지 문구와 개인정보 초안의 해당 항목은 법무 문구라서 사장님 승인 뒤에만 켠다(D9). 그래서 이 폼은 `NEXT_PUBLIC_EN_NOTIFY` 뒤에 있다. **이 문구는 약관 전체와 따로 먼저 승인받는다(사장님 12/07 두 번째 창).** 약관·환불 본문이 승인되기 전에도 폼은 켤 수 있다. 그동안 가격 페이지는 환불 요약 줄을 그리지 않는다(환불 정책이 승인돼야 그 줄이 생긴다).
- 운영에 켜려면 이 테이블의 마이그레이션(0027)이 먼저 운영 D1에 들어가야 한다. 배포 스크립트는 안 들어간 마이그레이션이 있으면 멈춘다(`scripts/ops/deploy.sh:22-26`, exit 2).

### 4.7 사전 고객 모으기

§2.4의 조건 안에서 하는 일이다. 순서는 사장님이 정했다(12/07 두 번째 창): 영어 전용 계정(사장님이 만듦) + 알림 문구 먼저 승인해 폼 켜기 → 우리 채널에 만드는 과정 글.

1. 영어 계정 이름 후보, 소개 문구, 첫 글 3개(만드는 과정, 영어 카드 그림, 피드백 요청) 초안을 문서로 만든다. 지금 할 수 있다.
2. 사장님이 계정을 만들고 앱 브라우저에 로그인하면, 글마다 사장님이 문구를 확인한 뒤 올린다. 첫 글은 반드시 확인받는다.
3. 글의 링크는 승인 전에는 `/en`의 무료 기능(지금의 한 장, 탄생 카드, 사주 차트)으로, 알림 폼이 켜진 뒤에는 `/en/pricing`으로 건다. '프로필 링크'라는 말은 쓰지 않고 주소를 직접 적는다.
4. 반응 확인: 사이트 쪽은 `notify_submit` 수와 유입 경로(§11), 채널 쪽은 사장님 계정 화면을 앱 브라우저로 읽는다.
5. 레딧·해커뉴스·프로덕트헌트·인디해커스는 초안만 준다.

## 5. 결제 구조

### 5.1 결제사 인터페이스

지금 결제사 분기는 여러 곳에 흩어져 있고 토스 모양이다.

| 곳 | 지금 | 근거 |
|---|---|---|
| 풀이권 열기 | `p.mode IN (?, 'play')` | `lib/pay/ledger.ts:276` |
| 결제 정보 | 주문이 없는 GET `?product=`. 상품·금액·클라이언트 키만 준다 | `app/api/pay/checkout/route.ts:20,29,48-55` |
| 주문 조회 대조 | Play가 아니면 무조건 토스에 대조 | `app/api/pay/orders/route.ts:96-99` |
| 환불 보내기 | 토스 취소와 토스 상태 판정(`verdict`) | `lib/pay/refunds.ts:57-63,114-132` |
| 다른 키 결제 | 결제 mode가 토스 mode와 다르면 "운영자가 손으로" | `lib/pay/refunds.ts:166-171` |
| 취소 기록 | `applyCancel(db, order, payment: TossPayment, now)` | `lib/pay/refunds.ts:83` |
| Play 취소 | 가짜 `TossPayment`를 만들어 `applyCancel`에 넘김 | `lib/pay/playOrders.ts:295-297` |
| Play 결제 | `markPaid`를 안 쓰고 직접 넣음 | `lib/pay/playOrders.ts:203-220` |
| 탈퇴 | Play → 다른 키 → 토스 순. 토스 환불 실패면 탈퇴를 막는다(`REFUND_FAILED`) | `lib/account/deletion.ts:46-48,91-113` |
| 크론 | `confirming`·`created` 주문을 결제사 구분 없이 고른다 | `lib/pay/maintenance.ts:164-172,266-278` |
| 주문 내역 | `provider: "toss" \| "play"` | `lib/pay/orders.ts:291,348` |
| 결제사 종류 | `PayProvider = "toss" \| "mock"` | `lib/pay/mode.ts:35` |

새 구조:

```ts
// lib/pay/providers/types.ts
export interface PaidRecord {
  provider: ProviderId;
  paymentRef: string;          // 토스 paymentKey, 도도 payment_id
  amount: number;              // 최소 단위
  currencyCode: CurrencyCode;
  mode: PayMode;               // "test" | "live" | "mock" | "play" | "dodo_test" | "dodo_live"
  approvedAt: number;
}
export interface CancelRecord { paymentRef: string; canceledTotal: number; whole: boolean } // 지금까지 취소된 합계
export interface PaymentProvider {
  id: ProviderId;
  mode(env): PayMode | null;                                   // 키가 없으면 null
  fetchPaid(order, ref): Promise<PaidRecord | "pending" | "failed">;  // 결제사에 다시 물어 확인
  refunded(order): Promise<{ total: number; pending: boolean } | null>; // 결제사가 가진 환불 합계. 보내기 전에 묻는다
  refund(order, amount, reason): Promise<{ ref: string; state: "done" | "pending" } | { failed: string }>;
}
```

- `lib/pay/providers/toss.ts`는 기존 `lib/pay/toss.ts`·`refunds.ts`를 감싸기만 한다. 한국어 동작은 한 글자도 안 바뀐다.
- `markPaid`는 `PaidRecord`를, `applyCancel`은 `CancelRecord`를 받는다. 토스와 Play가 각자 변환 함수를 갖는다. Play의 결제 쪽은 `markPaid`를 쓰지 않으므로 손대지 않는다.
- 결제 시작은 인터페이스에 넣지 않는다. 토스는 화면의 위젯이, 도도는 주문 생성 응답의 주소가 맡는다(§5.3).
- 리팩터 전에 특성 테스트를 먼저 쓴다. 꼭 들어가야 하는 것: 결제 확인 → 풀이권, 중복 확인, 웹훅 대조, 안 쓴 풀이 환불, 묶음 부분 환불, 토스 대시보드 부분 취소가 웹훅으로 들어오는 경우, 다른 키 결제의 환불 거절, 탈퇴한 계정의 고아 결제 환불(`app/api/pay/confirm/route.ts:32-37`), Play 확인·무효, 탈퇴 환불, 크론 대조.

### 5.2 마이그레이션 (0027부터)

최신은 `0026_reading_reports_handled.sql`이다. 어느 브랜치에도 0027 이상은 없다(독립 검토가 확인). 번호는 만드는 순서대로 붙인다(2차 문서는 0028을 0027보다 먼저 만들게 돼 있었다).

**0027_launch_notify.sql** (계획 1단계)

- `launch_notify`(§4.6)만. 알림 폼을 결제 작업보다 먼저 켤 수 있게 따로 뗐다.

**0028_order_currency.sql** (계획 2단계)

- `orders`에 `ADD COLUMN`(재생성 없음): `currency_code TEXT NOT NULL DEFAULT 'KRW'`, `provider TEXT NOT NULL DEFAULT 'toss'`, `market TEXT NOT NULL DEFAULT 'kr'`, `locale TEXT NOT NULL DEFAULT 'ko'`, `provider_ref TEXT`(도도 결제 세션 ID). Play 주문의 `provider`는 `payments.mode = 'play'`로 채운다.
- `payments`는 mode CHECK를 넓혀야 해서 `0024_play_payments.sql`과 같은 방식으로 재생성한다(`mode IN ('test','live','mock','play','dodo_test','dodo_live')`, `currency_code TEXT NOT NULL DEFAULT 'KRW'` 추가). `payments`를 참조하는 테이블·인덱스·트리거는 없다(`0024_play_payments.sql:3-4`). 다시 만들 인덱스도 없다.
- `amount_krw` 컬럼 이름은 그대로 두고 뜻을 "currency_code의 최소 단위 금액"으로 문서화한다(B1). 이 컬럼을 읽는 파일은 9개다: `lib/pay/{catalog,ledgerSetContract,refunds,ledgerContract,ledger,orders,playOrders}.ts`, `app/api/pay/orders/route.ts`, `app/api/pay/refund/route.ts`. 사장님 화면(`app/(ko)/owner/`)에는 매출 화면이 없다(`OwnerForm`, `ReadingReportDesk`, `ReviewDesk`뿐). 과제에서 9개와 `scripts/`를 열어 통화를 안 보고 더하는 곳을 찾는다.

**0029_provider_events.sql** (계획 2단계에서 파일을 만든다. 쓰는 코드는 3·4단계)

- `provider_events(provider, event_id, type, payment_ref, object_id, received_at, handled_at, PRIMARY KEY(provider, event_id))`. `object_id`는 환불 ID나 분쟁 ID다. 본문은 저장하지 않는다. 다시 처리할 때는 `payment_ref`·`object_id`로 도도에 다시 묻는다.
- `provider_refunds(id PRIMARY KEY, refund_ref UNIQUE(비어 있을 수 있음), provider, order_id, payment_ref, amount, currency_code, basis CHECK(basis IN ('order','payment')), status CHECK(status IN ('sending','pending','review','succeeded','failed')), origin CHECK(origin IN ('ours','provider')), needs_review INTEGER NOT NULL DEFAULT 0, created_at, updated_at, alerted_at INTEGER)`. 우리가 보낸 환불과 도도가 직접 한 환불을 다 적는다. `alerted_at`은 0031에서 더한 칸으로, 다시 보내면 풀릴 거절(잔액 부족 등)의 운영 알림을 행마다 하루 한 번으로 줄이는 데 쓴다(2026-12-09 4단계 재검토 R2).
  - `sending`은 "이 호출이 보내는 중"이라는 선점 표시다. 도도의 환불 ID는 응답이 와야 알 수 있어서 기본 키를 우리 `id`로 바꿨다.
  - 부분 유일 인덱스: `UNIQUE(order_id) WHERE status IN ('sending','pending','review')`. 한 주문에 진행 중 환불은 하나만 있을 수 있다(§5.6).
  - `basis`: `order`는 주문 기준 목표(`refundTarget`), `payment`는 실제로 결제된 금액 전부(금액 불일치·탈퇴 계정 결제의 전액 환불, §5.3).
  - `needs_review`: 도도 대시보드에서 한 부분 환불처럼 운영자가 판단해야 하는 건(§5.6).
- `disputes(id PRIMARY KEY, provider, order_id, payment_ref, amount, currency_code, status CHECK(status IN ('opened','challenged','won','lost','accepted','cancelled','expired')), opened_at, closed_at)`.

**0030_reading_locale.sql** (계획 2단계에서 파일을 만든다. 쓰는 코드는 6단계)

- `readings`에 `locale TEXT NOT NULL DEFAULT 'ko'`. 풀이 테이블은 `readings` 하나다(`readings_p5`는 `0003_premium_readings.sql:24`에서 `readings`로 이름이 바뀌었다). 지금 어떤 마이그레이션에도 locale 컬럼이 없다.

마이그레이션 테스트는 `lib/db/testing/migrate.ts`의 `migratedTestD1({ without })`으로 중간까지만 적용한 DB를 만들어 쓴다. 운영 적용 전에 `scripts/ops/d1-backup.sh`로 백업하고, 적용은 사장님 확인 뒤에 한다.

**운영 적용 시점.** 배포 스크립트는 운영 D1에 안 들어간 마이그레이션 파일이 하나라도 있으면 멈춘다(`scripts/ops/deploy.sh:22-26`). 그래서 마이그레이션 파일이 들어간 커밋은 운영 적용 전에는 배포할 수 없다. 운영 적용은 두 번이다: 0027은 1단계 끝(알림 폼을 켜기 전), 0028~0030은 2단계 게이트 직후. 둘 다 백업 → 사장님 확인 → 적용 → 행 수 대조 순서다. 새 컬럼은 전부 기본값이 있어서, 적용 뒤에 옛 코드가 돌아도 한국어 동작은 같다(2단계 게이트에서 옛 빌드로 확인).

### 5.3 주문과 결제 반영

**누가 살 수 있나.** `intlSalesOpen(env, owner)`를 `lib/pay/mode.ts`에 둔다. 서버 라우트만 부른다. 영어 페이지는 `lib/pay`를 import할 수 없으므로(`lib/i18n/enLinks.test.tsx:77`) 결제 화면은 이 판정을 API로 묻는다(§10).

| `STARLOG_INTL_PAY` | 도도 키 | 살 수 있는 사람 |
|---|---|---|
| `off`(기본) | 무엇이든 | 없음 |
| `owner` | 테스트 또는 라이브 | 사장님 기기(`sl_owner` 쿠키) 또는 심사 계정 |
| `on` | 라이브 | 모두 |
| `on` | 테스트(운영 워커) | 사장님 기기 또는 심사 계정만. 설정 오류로 알린다 |

마지막 줄이 한국어의 보안 규칙 M1과 같은 규칙이다(`lib/pay/mode.ts:21-27`: 테스트 키인 운영 배포는 사장님에게만 판다). "사장님"은 계정 ID가 아니라 사장님 기기의 통행증 쿠키(`sl_owner`)이고, 한국어 주문 라우트는 심사 계정도 그렇게 친다(`app/api/pay/orders/route.ts:40`의 `ctx.owner || isReviewer(...)`). 영어 주문도 같은 식을 쓴다(사장님 12/07 두 번째 창). 심사 계정의 비밀값을 지우면 그 계정은 아무것도 못 연다(`lib/api/unlock.ts:134`). 영어 구매는 로그인이 필요하므로 `STARLOG_PAYMENTS`가 로그인을 여는 상태여야 한다.

**테스트 결제로 연 풀이는 무료처럼 센다. 판정은 풀이권의 결제 mode로 한다.** `paymentsUnbacked(env, mode)`(`lib/pay/mode.ts:61-63`)를 운영에서 `mode === "dodo_test"`일 때도 참이 되게 넓힌다. 그런데 그것만으로는 안 된다. 지금 이 함수를 부르는 곳 다섯 중 넷이 mode를 넘기지 않아 배포의 토스 키만 본다: `lib/api/unlock.ts:137`, `lib/premium/unlock.ts:81`, `lib/premium/routes.ts:87`, `app/api/followup/route.ts:62`(넘기는 곳은 `app/api/premium/match/chapter/route.ts:57` 하나). 토스가 라이브인 운영에서는 도도 테스트 결제로 연 풀이가 "진짜 결제"로 세어져 무료 비용 상한을 벗어난다. 고친다:

- `reserveUnlock`이 쓴 풀이권의 `payments.mode`를 돌려준다.
- 판정은 `paymentsUnbacked(env) || paymentsUnbacked(env, 풀이권 mode)`다. 앞 절반은 지금 식 그대로라 한국어 결과가 같다(한국어 풀이권의 mode는 배포의 토스 mode이거나 `play`다).
- `lib/premium/unlock.ts`는 지금 풀이권을 잡기 전에 판정한다(`:81`, 예약은 `:107`). 지금 판정은 그 자리에 두고, 풀이권 mode 판정은 예약 뒤에 더한다. 상한에 걸리면 방금 잡은 예약을 돌려놓는다.
- `lib/premium/routes.ts:87`(산 사람의 미리보기)은 `unusedBuyer`가 그 풀이권의 mode를 같이 돌려주게 해서 판정한다.
- `app/api/followup/route.ts:62`의 식은 "그 규칙 이전에 서명된 옛 토큰"만 지나간다(`:58-61` 주석). 영어 풀이는 전부 그 규칙 이후에 생기므로, 풀이 라우트가 `paid`를 서명할 때 위 판정을 쓰게 하고 이 줄은 그대로 둔다. 영어 토큰이 이 줄로 오지 않는다는 것을 테스트로 못 박는다.
- 통합 테스트: 토스 라이브 키 + `dodo_test` 풀이권 → 무료처럼 세고 무료 비용 상한이 걸린다. 이 테스트가 통과하기 전에는 운영에서 테스트 결제를 걷지 않는다.

**주문 만들기.** `POST /api/pay/orders`가 `locale`을 받는다(허용 목록 검증). `market = locale === "ko" ? "kr" : "intl"`. `intlSalesOpen`이 아니면 `NOT_AVAILABLE`, `priceFor`가 `null`이면 `PAY_UNAVAILABLE`. 주문 행에 금액·통화·결제사·시장·로케일을 저장한다. `return_to`는 로케일 접두사가 맞는 내부 경로만 허용한다. 분쟁 계정이면 거절한다(B14).

**도도 결제창.** 결제 정보 라우트(`app/api/pay/checkout/route.ts`)는 주문이 생기기 전의 GET이라 여기서 세션을 만들 수 없다. 영어 주문은 `POST /api/pay/orders`가 주문을 만든 바로 뒤에 도도 결제 세션을 만들고 응답에 `redirectUrl`을 싣는다. 세션 ID는 `orders.provider_ref`에 적는다. 세션 생성이 실패하면 그 주문은 `failed`로 닫고 화면은 다시 시도를 권한다. 결제 정보 GET은 고치지 않는다(영어 결제 화면은 가격을 `lib/intlPrice.ts`에서 읽는다).

**풀이권 열기.** `lib/pay/ledger.ts:276`의 `p.mode IN (?, 'play')`를 "이 배포가 진짜로 치는 mode 목록"으로 바꾼다: 토스 mode, `'play'`, 그리고 도도 mode. 도도가 `dodo_test`인 운영 배포에서는 그 목록에 `dodo_test`가 들어가되, 위의 `paymentsUnbacked` 규칙이 그 풀이를 무료처럼 취급한다(토스 테스트 키일 때와 같은 구조). **이 목록을 빼먹으면 결제는 됐는데 풀이가 안 열린다.**

**금액 대조(B13).** 결제 반영 때 `PaidRecord.amount === order.amount_krw && PaidRecord.currencyCode === order.currency_code`가 아니면: 풀이권을 주지 않고, 전액 환불을 보내고, 주문을 `refunding`(fail_code `AMOUNT_MISMATCH`)으로 두고, 운영 알림을 낸다. 이 환불의 기준은 주문이 아니라 **실제로 결제된 금액과 통화**다. `refundTarget`은 주문 금액과 풀이권으로 계산하는데(`lib/pay/ledger.ts:556-562`) 이 경우 풀이권이 없고 주문 금액이 결제 금액과 다르기 때문이다. 그래서 `provider_refunds`에 도도 결제 ID(`payment_ref`), 결제된 금액·통화, `basis = 'payment'`를 적고, 재시도와 크론은 그 행을 기준으로 한다. 도도에는 품목을 뺀 전액 환불로 보낸다. 정상 결제가 불일치로 잡히지 않게 하는 선행 조건 세 가지는 도도 연동 첫 과제의 차단 조건이다(§5.10): 어느 응답 필드가 세전·정산 통화 금액인지, 대시보드 상품을 세금 포함 가격으로 둘 수 있는지, 할인 코드와 적응형 통화를 끌 수 있는지.

**결제 뒤 탈퇴한 계정.** 토스는 확인 시점에 계정이 지워졌으면 그 결제를 바로 취소한다(`app/api/pay/confirm/route.ts:32-37`의 `refundOrphan`). 도도 반영 경로도 같은 규칙으로 전액 환불을 보낸다(위와 같이 `basis = 'payment'`).

### 5.11 언어별 분리 (B10)

한국어와 영어는 상품 ID를 같이 쓴다. 지금 풀이권은 상품 ID로만 고르고(`lib/pay/ledger.ts:267,274-276`), 주문 내역과 풀이 목록에는 언어 구분이 없다(`lib/pay/orders.ts:314-349`, `lib/readings/store.ts:128-144`). 그대로 두면 한 계정에서 섞인다: 3.99달러 타로 풀이권으로 한국어 풀이가 열리고, 한국어 내 정보에 "399원"이 찍힌다(`app/(ko)/me/OrderHistory.tsx:66`).

- **풀이권.** `reserveUnlock`이 요청 로케일을 받아, 주문이 있는 풀이권은 그 주문의 `locale`이 같을 때만 고른다. 주문이 없는 풀이권(가입 선물)은 한국어에서만 쓴다. 한국어 요청은 기존 행이 전부 `'ko'`라 결과가 같다.
- **주문 내역·보유 풀이권·환불 가능 금액.** `orderHistory`, `entitlements`(`lib/pay/ledger.ts:626`)가 로케일을 받아 그 언어 주문만 돌려준다. 값은 `'ko'`(기본) | `'en'` | `'all'`. 한국어 화면은 `'ko'`, 영어 화면은 `'en'`.
- **두 라우트가 로케일을 넘겨야 한다.** 주문 내역은 `/api/me`가 아니라 `GET /api/pay/orders`가 준다(`app/api/pay/orders/route.ts:117`). 계정 정보(안 쓴 풀이권, 여는 중인 풀이, 결제 기록 유무)는 `GET /api/me`가 준다(`app/api/me/route.ts:75-81,111`). 둘 다 `locale` 쿼리를 받고, 없으면 `'ko'`다. `/api/me`는 영어 요청일 때 "다른 언어에도 결제 기록이 있다"는 표시 하나를 더 준다(영어 탈퇴 화면이 쓴다, §5.8).
- **풀이 목록·다시 열기.** `listReadings`가 로케일을 받는다. 다른 언어의 풀이 ID로 그 언어 화면을 열면 404.
- **탈퇴와 크론은 나누지 않는다.** 탈퇴는 `entitlements(..., 'all')`로 부른다(`lib/account/deletion.ts:85`가 지금 부르는 자리). 기본값 `'ko'`를 그대로 쓰면 영어 주문이 환불 없이 지워진다. 크론은 전부 본다.
- 한국어 게이트는 HTML만 비교하므로 이 섞임을 못 잡는다. 계정 하나에 두 언어 주문을 심은 특성 테스트로 지킨다.
- 한국어 화면에는 영어 주문에 대한 안내 줄도 넣지 않는다(사장님 12/07 결정: 한국어 화면은 그대로).


### 5.4 도도 연동 (공식 문서로 확인한 것)

| 항목 | 확인한 내용 | 출처 |
|---|---|---|
| 결제 세션 만들기 | `POST /checkouts`, `Authorization: Bearer <API 키>`. 본문 `product_cart: [{ product_id, quantity }]`, `return_url`, 선택으로 `cancel_url`, `customer`, `billing_currency`, `metadata`. 응답 `session_id`, `checkout_url` | https://docs.dodopayments.com/developer-resources/checkout-session , https://docs.dodopayments.com/features/checkout |
| 결제창 주소 수명 | `checkout_url`은 한 번만 쓰이고 24시간 뒤 만료 | https://docs.dodopayments.com/developer-resources/sdks/typescript |
| 테스트/라이브 | 호스트가 다르다: `https://test.dodopayments.com`, `https://live.dodopayments.com`. SDK는 `environment: 'test_mode'` | https://docs.dodopayments.com/miscellaneous/test-mode-vs-live-mode |
| 돌아오는 주소 | 결제 뒤 `return_url`에 `payment_id`, `status`, `email` 등이 쿼리로 붙는다 | https://docs.dodopayments.com/features/checkout |
| 웹훅 서명 | Standard Webhooks. 헤더 `webhook-id`, `webhook-timestamp`, `webhook-signature`. 서명 대상 `{id}.{timestamp}.{원문 본문}`, 키는 시크릿에서 `whsec_`를 떼고 base64 디코드, HMAC-SHA256 뒤 base64. 헤더에는 `v1,<서명>`이 공백으로 여러 개 올 수 있고 하나라도 맞으면 유효. 상수 시간 비교. 타임스탬프 허용 오차 5분(표준 라이브러리 기준) | https://docs.dodopayments.com/developer-resources/webhooks |
| 웹훅 이벤트(결제) | `payment.succeeded`, `payment.failed` | https://docs.dodopayments.com/developer-resources/integration-guide |
| 웹훅 이벤트(분쟁) | 7개: `dispute.opened`, `dispute.challenged`, `dispute.won`, `dispute.lost`, `dispute.accepted`, `dispute.cancelled`, `dispute.expired`. 1차 문서는 3개만 적었다. 독립 검토가 같은 문서에서 7개를 확인했고, 연동 첫 과제에서 원문을 다시 본다 | https://docs.dodopayments.com/developer-resources/webhooks/intents/dispute |
| 웹훅 이벤트(환불) | `refund.succeeded`, `refund.failed`. 환불은 비동기이고 상태가 `pending`/`review`/`succeeded`/`failed`로 나뉜다(독립 검토가 문서에서 확인, 첫 과제에서 재확인) | https://docs.dodopayments.com/features/transactions/refunds |
| 분쟁 | `dispute.opened` 때 분쟁 금액이 바로 묶인다. 증빙 제출은 대시보드에서 10일 안 | https://docs.dodopayments.com/developer-resources/webhooks/intents/dispute |
| 환불 규칙 | 결제 성공 건만. 판매자는 결제일부터 30일 안에 전액·부분 환불 가능. 한 결제에 진행 중 환불은 하나. **잔액이 환불액을 덮어야 한다.** 일부 교차 통화 결제는 결제 검증이 끝나기 전에는 전액 환불만 되고 부분 환불은 `PARTIAL_REFUND_NOT_ALLOWED`로 실패한다. `partial_refund_allowed` 필드로 확인 | https://docs.dodopayments.com/features/transactions/refunds |
| 환불 API | `POST /refunds`. `items`를 빼면 전액, 부분은 `items` 배열로 품목별 금액(`tax_inclusive` 기본 true) | https://docs.dodopayments.com/features/tax-inclusive-pricing |
| 환불 오류 코드 | `REFUND_WINDOW_EXPIRED`(다시 보내도 안 됨: 운영자 검토, `needs_review = 1`; docs/ops/dodo-api-notes.md F17), `EXISTING_REFUND_REQUEST_PROCESSING`, `PARTIAL_REFUND_NOT_ALLOWED`(나중에 될 수 있음: 재시도), `PAYMENT_ALREADY_REFUNDED` 등 | https://docs.dodopayments.com/api-reference/error-codes |

설계:

1. **상품 매핑.** 도도 결제 세션은 금액이 아니라 도도에 등록된 `product_id`를 받는다. 사장님이 도도 대시보드에 상품 6개를 테스트·라이브 각각 만든다. 세금 포함 가격, 할인 코드 끔(§5.3 금액 대조). ID 6개는 `DODO_PRODUCT_IDS`(JSON)에 넣는다. 테스트와 라이브의 ID가 달라 키와 같이 바뀌어야 하므로 이것도 `wrangler secret put`으로 넣는다(값 자체는 비밀이 아니다).
2. **세션 만들기.** `metadata: { order_id }`만 보낸다. 이름·이메일은 보내지 않는다. `billing_currency: "USD"`를 고정한다. `customer`가 필수인지는 확인 필요(§5.10).
3. **돌아오는 주소.** `/en/pay/success?order=<우리 주문 ID>`. 도도가 붙이는 `email` 쿼리는 서버에서 읽지 않고, 페이지가 뜨자마자 쿼리를 지운 주소로 바꾼다. 풀이 열기는 돌아온 주소를 믿지 않고 `fetchPaid`로 도도에 다시 물어서 한다.
4. **웹훅.** 새 라우트 `app/api/pay/dodo/webhook/route.ts`. `request.text()`로 원문을 받아 서명을 먼저 검증한다(실패 401). `provider_events`에 `(dodo, webhook-id)`를 넣되, **이미 있고 `handled_at`이 찍혀 있을 때만** 200으로 끝낸다. 행은 있는데 처리가 안 끝난 것은 다시 처리한다(처리 중 실패해서 도도가 재시도한 이벤트를 버리지 않기 위해). 처리가 끝나면 `handled_at`을 찍는다. 웹훅 본문의 금액은 믿지 않고 도도에 다시 조회해 반영한다. 토스 웹훅도 같은 원칙이다(`app/api/pay/webhook/route.ts:31`).
5. **키.** 전부 사장님이 `npx wrangler secret put`으로 넣는다: `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_ENV`(`test_mode`|`live_mode`), `DODO_PRODUCT_IDS`. `scripts/check-worker-env.mjs`는 빌드에 비밀값이 딸려 들어갔는지만 본다(`:1-9`). 판매 스위치의 어긋남은 잡지 못한다. 어긋남 검사는 `payConfigProblems`가 맡는다(§10).

### 5.5 도도 주문의 상태

주문 상태값은 지금 것을 그대로 쓴다. 새 상태는 만들지 않는다.

| 상태 | 도도 주문에서의 뜻 | 나가는 길 | 크론 |
|---|---|---|---|
| `created` | 주문과 결제창 주소가 있고 구매자는 결제창에 있다 | 구매자가 돌아오거나 웹훅이 오면 `confirming` | 지금은 60분 지난 `created`를 닫는다(`lib/pay/maintenance.ts:24,164-172`). 도도 결제창 주소는 24시간 살아 있으므로 도도 주문은 25시간으로 한다 |
| `confirming` | 결제 여부를 도도에 묻는 중 | `fetchPaid`: 성공 → `paid`, 실패 → `failed`, 미정 → 그대로 | 30초 지난 것을 도도에 다시 묻는다. 지금 크론은 모든 `confirming`을 토스에 대조한다(`:266-278`, 15분 뒤 실패 처리 `lib/pay/orders.ts:237`). 토스 대조에 `provider = 'toss'` 조건을 넣어 도도 주문이 토스로 가지 않게 한다. 탈퇴의 진행 중 주문 대조(`lib/account/deletion.ts:73-80`)도 Play만 빼고 전부 토스로 보내므로 같은 조건을 넣는다. **이 조건들은 도도 주문이 처음 생기기 전에(계획 2단계) 넣는다** |
| `paid` | 풀이권이 있다 | 환불 요청 → `refunding`, 분쟁 패소 → `refunded` | — |
| `failed` | 결제 안 됨 또는 방치 | 늦게 온 `payment.succeeded` → `paid`(Play와 같은 규칙: `lib/pay/playOrders.ts:209`). 탈퇴한 계정이면 자동 환불 | — |
| `refunding` | 환불을 보냈고 `provider_refunds`에 행이 있다 | 환불 성공: 전액이면 `refunded`, 우리가 보낸 묶음 부분 환불이면 `paid`로 돌아가고 취소 합계를 기록(토스에서 `applyCancel`이 내는 결과와 같다). 환불 실패: `paid`로 되돌리고 풀이권 복구 + 운영 알림 | 10분마다 도도에 환불 상태를 묻는다 |
| `refunded` | 끝 | — | — |

주문 조회의 대조(`app/api/pay/orders/route.ts:96-99`)도 결제사를 보고 고른다.

구매자가 결제는 했는데 돌아오지도 않고 웹훅도 유실된 경우, 우리가 가진 것은 세션 ID뿐이다. 세션 ID로 결제를 조회할 수 있는지는 확인 필요(§5.10). 안 되면 이 경우는 도도의 웹훅 재시도에만 기댄다.

### 5.6 환불

정책은 한국어와 같다(D3): 결제 뒤 7일 안, 안 연 풀이만. 버튼으로 하는 환불 밖의 것(기간이 지났지만 우리 쪽 실패로 못 받은 경우 등)은 한국어처럼 운영자가 손으로 한다.

**생성 실패 때 실제로 일어나는 일.** 자동 환불은 없다. 생성이 실패하면 풀이권이 되돌아오고 구매자는 다시 열 수 있다. 7일 안이면 환불받기 버튼도 쓸 수 있다. 그 밖은 운영자가 결제사 대시보드에서 환불한다(`app/api/pay/refund/route.ts:14-17`, `docs/runbook-payments.md:117`). 사장님 결정 "한국어판과 같게"가 가리키는 것이 이 방식이다. 영어 환불 정책 초안도 이렇게 적는다. 도도는 결제 30일이 지나면 판매자 환불이 막히므로, 30일을 넘긴 손 환불은 도도 지원에 문의해야 한다.

**이중 환불을 막는 규칙.** 도도 환불은 요청과 완료가 따로다. 토스 쪽에는 가드가 셋 있다: 주문을 `paid → refunding`으로 한 번만 넘기는 선점(`lib/pay/ledger.ts:490-510`), 시도마다 다른 멱등 키(`lib/pay/refunds.ts:45`의 `cancelKey`), 다시 보내기 전에 결제사가 가진 취소 합계를 목표와 비교(`lib/pay/refunds.ts:57-63,116-129`. `:237-239`의 재확인은 상태를 되돌리기만 한다). 도도에는 멱등 키가 있는지 아직 모른다. 조회만으로는 동시에 들어온 두 호출(버튼, 크론, 웹훅, 탈퇴)이 둘 다 "아직 없음"을 보고 둘 다 보낼 수 있다. 그래서 DB 선점을 먼저 둔다.

1. 환불 목표를 정한다. `basis = 'order'`면 이 주문에서 환불돼 있어야 하는 합계(`refundTarget`), `basis = 'payment'`면 실제 결제 금액 전부(§5.3).
2. **선점.** `provider_refunds`에 `sending` 행을 넣는다. 한 주문에 진행 중 행은 하나뿐이라(부분 유일 인덱스, §5.2) 두 번째 호출의 insert는 실패한다. **선점한 호출만 아래로 간다.** 실패한 호출은 아무것도 보내지 않고 "처리 중"으로 답한다.
3. 도도에 이 결제의 환불 목록을 묻는다. `succeeded`와 `pending`·`review`의 합을 구한다.
4. 합 = 목표: 보내지 않는다. 선점 행을 지운다. 전부 `succeeded`면 원장에 반영하고, 진행 중이 있으면 기다린다.
5. 합 < 목표이고 도도에 진행 중인 환불이 없다: 목표 − 합을 보낸다. 받은 환불 ID를 선점 행에 적고 `pending`으로 바꾼다.
6. 합 > 목표: 보내지 않는다. 선점 행을 지우고 운영 알림.
7. 조회가 실패하면 보내지 않는다. 선점 행을 지운다. 주문은 `refunding`에 남고 크론이 2번부터 다시 한다. "재시도"는 항상 "선점, 그다음 조회"다.
8. 보냈는데 응답을 못 받으면 행이 `sending`으로 남는다. 크론은 이런 행을 다시 보내지 않고 3번의 조회로 그 환불이 생겼는지 본다. 생겼으면 그 ID를 적고, 일정 시간 뒤에도 없으면 운영 알림을 낸다(자동 재전송 없음).

**이 규칙의 차단 조건(확인 필요, §5.10의 5번).** 환불 API가 멱등 키를 받는지, 그리고 방금 보낸 `pending` 환불이 환불 목록에 바로 보이는지. 멱등 키를 받으면 선점 행의 `id`를 키로 보낸다. 목록에 바로 안 보이면 8번의 판단을 "없음"으로 내릴 수 없으므로 그 경우는 전부 운영 알림으로 간다. 둘이 확인되기 전에는 환불 전송 과제를 시작하지 않는다.

**환불 이벤트.** `refund.succeeded` → `provider_refunds` 갱신 후 3~4번으로 원장 반영. `refund.failed` → 풀이권 복구, 운영 알림.

**우리가 모르는 환불 ID(도도 대시보드에서 직접 환불).** `origin = 'provider'`로 적는다. 그다음은 전액이냐 부분이냐로 갈린다.

- 전액: 주문을 환불된 것으로 원장에 반영한다(안 쓴 풀이권 회수). 토스 대시보드의 전액 취소를 웹훅이 반영하는 것과 같다(`docs/runbook-payments.md:117`).
- 부분: 자동으로 반영하지 않는다. 토스도 대시보드 부분 취소는 금액만 기록하고 풀이는 운영자가 정한다(`lib/pay/refunds.ts:288-292`, 묶음의 손 처리 절차는 `docs/runbook-payments.md:118`). 2차 문서가 "토스와 같은 경로로 반영"이라고 쓴 것은 틀렸다. 도도에서는: 그 행에 `needs_review = 1`을 찍고, 그 주문의 안 쓴 풀이권을 잠그고(분쟁 때와 같은 잠금, B7), 운영 알림을 낸다. 사장님이 정한다: 잠금을 풀어 풀이권을 남기거나, 풀이권을 회수한다. 절차와 SQL은 런북의 도도 절에 적는다.

**도도 고유 사정.**

- 부분 환불이 `PARTIAL_REFUND_NOT_ALLOWED`로 거절될 수 있다(교차 통화 결제의 검증 전). 주문은 `refunding`에 두고 크론이 위 규칙으로 다시 한다. 화면: "Your refund is being processed. This can take a few hours."
- 잔액이 환불액보다 적으면 거절된다. 운영 알림을 내고 `refunding`에 남긴다. 손 처리 절차를 런북에 적는다.
- 환불 건당 1달러 수수료(부모 조사)는 우리가 낸다.
- 환불 API가 멱등 키를 받는지는 확인 필요(위의 차단 조건). 동시 호출은 선점 행이 막고, 순차 재시도는 조회가 막는다.

### 5.7 분쟁·차지백

| 이벤트 | 처리 |
|---|---|
| `dispute.opened` | `disputes`에 기록, 그 주문의 안 쓴 풀이권 잠금(B7), 계정의 새 주문 차단(B14), 운영 알림(증빙 기한 10일) |
| `dispute.challenged` | 상태만 갱신(증빙을 냈다는 뜻으로 읽힘. 뜻은 첫 과제에서 원문 확인) |
| `dispute.won`, `dispute.cancelled` | 잠금 해제 |
| `dispute.lost`, `dispute.accepted` | 주문을 환불된 것과 같게 원장에 반영(안 쓴 풀이권 회수). 이미 받은 풀이는 남긴다 |
| `dispute.expired` | 누구에게 유리하게 끝나는지 문서로 확정하지 못했다(확인 필요). 확인 전 기본: 잠금 유지 + 운영 알림 |

증빙은 사장님이 도도 대시보드에서 낸다. 증빙 자료(결제 시각, 풀이 생성 시각, 열람 시각, 동의 시각 `withdrawal_ack_at`)를 주문 ID로 뽑는 읽기 전용 운영 스크립트를 둔다. 토스 대안일 때는 지금 한국어 흐름과 같다.

### 5.8 탈퇴

지금 순서(`lib/account/deletion.ts:91-113`): Play 주문 → 다른 키 결제 → 토스 환불. 토스 환불이 실패하면 탈퇴를 막는다(`:110-112`, `REFUND_FAILED` 또는 `PENDING`). 도도 주문은 mode가 토스 mode와 달라 "다른 키 결제"(`:104`, `lib/pay/refunds.ts:166-171`)로 잘못 분류돼 환불 없이 운영자에게 넘어간다. 고친다:

- "다른 키" 검사보다 앞에 도도 분기를 둔다. 안 쓴 도도 주문은 §5.6 규칙으로 환불한다.
- 환불이 진행 중이면 토스와 같이 `PENDING`(잠시 뒤 다시). 진행 중 판정 SQL(`:46-48`)이 도도 mode를 "여기서 정산 안 되는 결제"로 빼지 않게 한다.
- 잔액 부족·30일 초과처럼 바로 못 푸는 실패는 Play의 방식(`setAsideForOperator`, `:98-101`)으로 운영자에게 넘기고 탈퇴는 끝낸다. 그 밖의 실패는 토스와 같이 `REFUND_FAILED`.
- 안 쓴 주문 목록은 모든 언어에서 읽는다(`entitlements(..., 'all')`, §5.11).
- 도도 분기가 생기기 전에는 도도 주문이 "다른 키 결제"로 빠지는 지금 동작(`lib/pay/refunds.ts:166-171`)을 테스트로 못 박아 둔다. 토스 쪽 동작이 리팩터 중에 바뀌지 않게 하기 위해서다.

**영어 탈퇴 화면.** 지금 영어 계정 화면은 결제 기록·안 쓴 풀이권·여는 중인 풀이·안 쓴 선물이 하나라도 있으면 한국어 내 정보로 보내 거기서 탈퇴하게 한다(`app/(intl)/en/me/EnAccountView.tsx:38`의 `deletableHere`, 링크는 `:142`). 영어로 산 사람은 전부 한국어 화면으로 가게 되는데, 한국어 화면은 영어 주문을 보여 주지 않는다(§5.11). 설명 없이 환불과 삭제가 일어난다. 그래서:

- Google 계정이면 영어 화면에서 탈퇴한다. 탈퇴 전에 영어로 안내한다: 환불될 안 쓴 영어 주문과 금액, 여는 중인 풀이가 있으면 기다리라는 말, 결제 기록의 보관 기간.
- 한국어 쪽에도 결제 기록이 있으면(`/api/me`의 표시, §5.11) 한 줄을 더한다: 한국어 사이트에서 산 것도 같이 정리되고 안 쓴 것은 환불된다. 금액 목록은 한국어 화면에 있다는 안내와 한국어 내 정보 링크(지금의 `data-locale-exit` 링크)를 같이 둔다.
- 탈퇴 API는 지금 것을 그대로 부른다. 한국어 화면은 안 바꾼다.
- 카카오 계정은 영어 로그인에 없으므로 지금처럼 한국어 화면으로 보낸다.

### 5.9 크론

`lib/pay/maintenance.ts`의 `runMaintenance`에 더한다. 워커의 하위 요청 한도는 50이고 지금 계산으로 이미 46을 쓴다(토스 30 + Play 16, `lib/pay/maintenance.ts:25-41`). 도도 몫을 새로 더할 자리가 없다. 그래서 **도도 호출은 토스 몫 30 안에서 한 번에 최대 8을 쓴다**(같은 `room()` 계수기. 도도 일이 없으면 토스가 30을 다 쓴다). 합계 46은 그대로다. 도도 한 건의 비용: `confirming` 재조회 1, `refunding` 2(목록 조회, 전송), 안 끝난 이벤트 1~2. 남은 것은 다음 실행으로 넘긴다.

- 도도 `confirming` 주문 재조회, 25시간 지난 도도 `created` 닫기, 토스 대조에 결제사 조건(§5.5).
- 도도 `refunding` 주문: §5.6의 2번부터.
- `provider_events` 중 `handled_at`이 빈 것 다시 처리.
- 열린 분쟁 중 8일 넘은 것 다시 알림.
- 정리: `provider_events` 90일, `launch_notify`는 §4.6의 기간. `disputes`와 `provider_refunds`는 결제 기록이므로 주문과 같은 5년(`RECORD_KEEP_MS`, `:19-20`) 뒤 계정 정리(`purgeStatements`, `:84-99`)에 넣는다.

### 5.10 영수증·이메일, 그리고 확인 필요 목록

Google 로그인은 `openid`만 요청해서 이메일을 저장하지 않는다(`lib/account/google.ts:12,73`). 그래서:

- 영수증 메일은 우리가 보내지 않는다. 도도가 구매자 이메일로 영수증을 보내는지는 확인 필요.
- 우리 쪽 영수증은 `/en/me`의 주문 내역이다.
- 결제 직후 화면에 "Bookmark this page or sign in again with Google to find your reading."
- 고객 문의는 도도 영수증의 payment_id로 들어올 수 있다. `payments.payment_key`에 그 값을 저장하므로 런북에 조회 SQL 한 줄을 적는다.

**도도 관련 확인 필요.** 연동 첫 과제에서 문서와 테스트 모드 실측으로 닫는다. 1·4·5번은 그 뒤 과제의 차단 조건이다(9번은 안 되면 웹훅 재시도에 기대는 대안이 있어 차단은 아니다).

1. `POST /checkouts`에서 `customer`와 `billing_address`가 필수인지.
2. 도도가 판매 주체(MoR)로서 세금 계산·신고와 영수증 발송을 맡는다는 문장의 원문.
3. 결제 세션에서 가격을 직접 지정할 수 있는지, 상품을 API로 만들 수 있는지.
4. 결제 조회 응답의 어느 필드가 세전·달러 금액인지. 세금 포함 가격 설정, 할인 코드 끄기, 적응형 통화 끄기(`billing_currency: "USD"`로 고정되는지).
5. 환불 API: 멱등 키를 받는지, 부분 환불 금액 필드, 결제별 환불 목록 조회 방법, 방금 보낸 `pending` 환불이 그 목록에 바로 보이는지.
6. 웹훅 재시도 횟수와 간격. 분쟁 이벤트 7개와 환불 이벤트 이름의 원문 재확인, `challenged`·`expired`의 뜻.
7. 지급 수수료와 지급 주기.
8. 결제 뒤 `return_url`에 붙는 `email` 쿼리를 끌 수 있는지.
9. 세션 ID로 결제를 조회할 수 있는지.

## 6. 영어 유료 풀이 생성

### 6.1 로케일 배선

- 풀이 요청 본문에 `locale`(`"ko"` 기본, `"en"`)을 받는다. 대상 라우트: `app/api/tarot/reading/route.ts`, `app/api/saju/reading/route.ts`, `app/api/premium/{tarot-deep,match,newyear-2027}/{teaser,reading}/route.ts`, `app/api/followup/route.ts`.
- 풀이권은 요청 로케일과 주문 로케일이 같은 것만 열린다(§5.11). 그래서 영어 요청은 영어 주문의 풀이권으로만 영어 풀이를 만든다.
- 생성 결과는 `readings.locale`에 저장한다. 다시 열 때는 저장된 locale로 렌더한다.
- 영어 생성 모듈은 라우트에서 `await import()`로 늦게 불러온다. 한국어 요청은 영어 프롬프트를 실행하지 않는다. **다만 늦은 import는 워커 업로드 크기를 줄이지 않는다.** 크기는 §12.4에서 따로 다룬다.

### 6.2 프롬프트

10월 설계 D11을 따른다: 한국어 프롬프트를 번역하지 않고, 영어 공통 지시문 + 언어 블록 + 용어집으로 새로 쓴다. 문체 기준은 `content/i18n/style/en.md`.

새 파일(전부 `lib/ai/`):

- `prompts/intl/style.ts`(목소리, 금지 표현), `prompts/intl/core.ts`(공통 지시문), `prompts/intl/lengths.ts`
- `prompts/intl/tarot.ts`, `prompts/intl/saju.ts`, `prompts/intl/newyear.ts`, `prompts/intl/match.ts`, `prompts/intl/deepTarot.ts`, `prompts/intl/followup.ts`
- `generateIntl.ts`, `generatePremiumIntl.ts`

프롬프트에 넣는 규칙: 결과 약속 금지("you will"로 사건을 단정하지 않음), 점수·등수 없음, 의학·법률·투자 조언 없음, 쉬운 말 + 괄호 안 원어(예: "Day Master (日干)"), 근거를 먼저(어느 카드의 어느 자리, 어느 기둥), 일상에서 해 볼 일로 끝냄, 성별 추측 금지, 업체·모델 이름 금지, "beta" 금지.

신년(`prompts/intl/newyear.ts`)과 궁합(`prompts/intl/match.ts`)은 한국어 프롬프트의 구조를 옮기지 않고 성찰형으로 새로 설계한다(사장님 12/07 결정). 신년은 달마다 "눈여겨볼 주제 하나 + 해 볼 일 하나", 궁합은 "두 사람이 부딪히기 쉬운 지점과 서로 대하는 법"을 한 해의 주제로 말한다. 사건을 단정하는 문장, 좋은 달·나쁜 달 등급, 날짜 지정은 쓰지 않는다.

### 6.3 검증

`lib/ai/validate.ts`는 한글을 강제한다(`:198` 근처 `hasHangul`). 영어는 통과하지 못한다. **한국어 `validate.ts`는 고치지 않는다.** 1차 문서는 한국어 검사를 로케일 프로필로 바꾸자고 했지만, `PROFILES`에는 한국어가 없다(`lib/ai/locale/index.ts:37-41`, `IntlLocale = Exclude<Locale, "ko">`는 `lib/ai/locale/text.ts:4`). 영어는 어차피 따로 검증하므로 한국어 쪽을 건드릴 이유가 없다.

- 영어 전용 검사를 새 파일에 둔다: `validateIntl.ts`, `validateSajuIntl.ts`, `validatePremiumIntl.ts`, 스키마 `schemasIntl.ts`. `PROFILES.en`(지금은 `safety.test.ts`에서만 쓰임)이 여기서 처음 실사용된다.
- **한국어와 같은 수준이어야 한다.** 과제의 첫 단계로 한국어 검증기(`validate.ts`, 사주·프리미엄 검증기)의 규칙을 전부 표로 뽑고, 규칙마다 "영어로 옮김 / 해당 없음(이유)"을 적는다. 빠지면 안 되는 것: 카드 그림 사실 충실도(factIds), 뽑지 않은 카드 이름 금지, 카드 오묘사 검사, 간지를 쓸 때 괄호 안 한자 필수, 코드가 가진 제목과 일치, 길이 범위.
- 영어에만 더하는 것: 한글 0(괄호 안 한자는 허용), 금지 표현(`lib/ai/locale/tells.ts`, `safety.ts`), 점수 패턴.
- **예측·단정 없음 규칙(사장님 12/07 결정).** 다섯 상품 전부에 건다. 잡는 것: 미래 사건 단정("you will meet/get/lose", "will happen", "is going to"), 보장("guaranteed", "destined", "certain to"), 예언 낱말("predict", "forecast", "prophecy", "fortune" 을 결과의 뜻으로 쓴 경우), 날짜·달을 찍은 사건("in March you will"). 허용하는 것: 조건과 권유("a good month to…", "worth watching", "if X, try Y"). 신년·궁합은 문단마다 주제와 해 볼 일이 있어야 한다는 구조 검사를 더한다. 규칙마다 통과 예와 실패 예를 테스트에 넣는다.

### 6.4 목업·골든

- `mockIntl.ts`, `mockPremiumIntl.ts`: 키 없이 도는 결정적 영어 풀이. 로컬 개발과 e2e가 쓴다. 운영에서는 쓰지 않는다(§9.3).
- 골든: `content/eval/intl/golden.en.json`, 상품마다 입력 3개. 이것은 스모크용이다. 품질 평가의 표본은 §6.5.
- 사주가 들어가는 상품의 골든에는 해외 출생(싱가포르) 입력을 반드시 하나 넣는다(§7).

### 6.5 평가와 비용 게이트 (D10)

1. 표본(제안값, §14 Q10에서 확정): 상품 5개와 이어 묻기 각각 입력 10건, 합 60건. 사주 계열은 한국 출생과 해외 출생을 섞는다.
2. 견적: `호출 수 × 호출당 토큰 = 총량`. 프리미엄은 여러 파트라 풀이 1건이 호출 여러 번이다(`lib/premium/run.ts:23`의 `PART_COUNTS`). 호출당 토큰은 실제 5회로 잰다.
3. 5회 실측 결과와 총 견적을 사장님에게 보이고 승인받는다. 승인 전에는 전량 실행을 하지 않는다.
4. 합격 기준(제안값):
   - 자동 검증기 통과율: 첫 시도 90% 이상, 재시도 포함 100%. 재시도해도 통과 못 한 풀이가 한 건이라도 있으면 그 상품은 불합격.
   - 예측·단정 없음: 자동 규칙 위반 0, 그리고 사람이 전 건을 읽어 "이런 일이 생긴다"로 읽히는 문장 0. 신년·궁합은 한 건이라도 있으면 불합격.
   - 사람 읽기: 전 건을 문구 규칙(점수, 겁주는 말, 업체 이름)으로 읽어 위반 0.
   - 비용: 상품별 영어 중앙값이 한국어 중앙값의 1.3배 이하(`docs/superpowers/specs/2026-10-02-starlog-p6-languages-design.md:403`의 게이트). 넘으면 가격 문제로 사장님에게 올린다. 품질을 낮춰서 맞추지 않는다.
   - 원어민 블라인드 10편(같은 문서 `:414`)은 원어민 검수(§6.6)에서 한다.
5. 품질 기준은 메모리 `reading-quality-bar`("경쟁사 전부보다 낫게").

모델과 호출당 원가는 이 문서에서 정하지 않는다(`lib/ai/config.ts`의 현재 설정). 영어 풀이의 원가는 실측으로만 말한다.

### 6.6 원어민 검수

- 검수 대상: 상품 이름·설명, 결제·환불 화면 문구, 용어집, 상품별 풀이 표본.
- 기록은 기존 번역 원장(`scripts/i18n/ledger.mjs`, `scripts/i18n/review-sheet.mjs`)에.
- 검수가 끝나기 전에는 noindex를 유지한다(D11). 판매는 상품 이름·결제·환불 문구의 검수가 끝나면 연다. 풀이 표본 검수는 판매와 나란히 간다(사장님 12/07 두 번째 창).

## 7. 서버 입력

### 7.1 해외 출생지: 검증과 계산

검증만 바꾸면 결제하고도 풀이가 실패한다. 서버 계산이 한국 전용이기 때문이다.

- 검증: `lib/api/inputs.ts:84` 근처의 `BirthBody`의 `placeId`는 한국 `findPlace`만 받는다. 프리미엄 입력 스키마가 이 `BirthBody`를 그대로 쓴다: 궁합의 두 사람(`lib/premium/inputs.ts:23,24`), 신년(`:33`). 이 스키마들은 미리보기 본문(`lib/premium/adapters.ts:90,140`의 `teaserBody`)과 궁합 장 라우트(`app/api/premium/match/chapter/route.ts:30`)에서 쓰인다. 여기를 안 바꾸면 해외 출생은 계산까지 가기 전에 400으로 막힌다.
- 계산: `checkSajuForm`이 `toSajuInput`을 부르고(`lib/sajuForm.ts:234-241`), `toSajuInput`은 한국 `findPlace`만 본다. 모르는 ID는 경도가 `NaN`이 돼 엔진이 거부한다(`lib/sajuForm.ts:168-180`). 오류 문구도 한국어다.
- 계산을 부르는 곳 6개: `lib/api/sajuRequest.ts:28,38`, `lib/premium/adapters.ts:46`, `lib/premium/followup.ts:111,112,124`. 검증 스키마 4곳(`BirthBody`, `MatchBody`의 두 사람, `NewYearBody`, 궁합 장 라우트의 본문)과는 별개다. 둘 다 바꿔야 한다.
- 코드도 그렇게 적고 있다: "no paid or AI route receives a chart abroad"(`lib/birthPlacesIntl.ts:16-19`).

고치는 방법: 해외 출생을 계산하는 함수는 이미 있다(`lib/birthPlacesIntl.ts`의 `toSajuInputIntl`, `findAnyPlace`는 `:66`. 영어 무료 차트가 쓴다). `checkSajuForm`에 입력 변환 함수를 넘길 수 있게 하고(기본값은 지금의 `toSajuInput`), 위 6곳이 요청 로케일이 영어일 때 `toSajuInputIntl`을 넘긴다. 영어 요청의 검증은 한국어 스키마를 건드리지 않고 영어용 스키마 파일을 따로 둔다: `lib/api/inputsIntl.ts`(`BirthBodyIntl`)와 `lib/premium/inputsIntl.ts`(`MatchBodyIntl`, `NewYearBodyIntl`, 각 풀이 본문, 궁합 장 본문). zod의 동기 `refine` 안에서는 늦은 import를 쓸 수 없어서 파일째로 늦게 불러온다. 어댑터의 `teaserBody`는 요청 로케일로 고른다.

**빌드 플래그.** 해외 출생지 목록은 `NEXT_PUBLIC_SAJU_ABROAD=1`일 때만 켜지고(`lib/birthPlacesIntl.ts:19`), 배포 스크립트는 `LOCALES_PREVIEW`가 있을 때만 그 값을 켠다(`scripts/ops/deploy.sh:29-32`). 판매를 여는 배포(§10의 8번)도 영어가 검수 전이라 `LOCALES_PREVIEW=en`으로 나가므로 켜진다. 그래도 나중에 영어가 미리보기에서 빠질 때 꺼지지 않게, 배포 스크립트가 `EN_SALES`가 켜진 빌드에서는 이 값을 항상 켜고, 영어 경로가 없는 빌드에 `EN_SALES`를 주면 멈추게 한다.

"오늘" 날짜는 6곳 모두 `todayInKorea`다. 풀이의 기준일을 구매자 시간대로 바꾸지는 않는다(v1은 한국 기준일 그대로. 풀이 본문이 "오늘"을 말하지 않게 프롬프트에서 막는다).

필수 테스트: 싱가포르 출생 입력으로 사주·신년·궁합·묶음이 끝까지 생성된다. 이어 묻기도 같다.

### 7.2 서버 영어 위기 검사

`crisisCheck(route, ...texts)`는 한국어 단계 판정만 쓴다(`lib/api/http.ts:387-404`). 부르는 곳은 다섯이다: `lib/api/tarotRequest.ts:35`, `lib/premium/routes.ts:81,133`, `app/api/followup/route.ts:40`, 그리고 사주의 칩 입력용 `crisisResponse`(`lib/api/http.ts:408`). 시그니처를 바꾸면 이 한국어 호출처가 전부 바뀐다. 그래서 **영어용 함수를 따로 둔다**: `lib/api/crisisIntl.ts`의 `crisisCheckIntl(route, locale, ...texts)`. 판정은 `lib/i18n/crisis.ts`의 `crisisTierIntl`(`:195`)과 `isCrisisAnyLanguage`(`:19`). 영어 요청은 다섯 자리 모두에서 이 함수를 쓴다(칩 입력도).

단계 규칙은 한국어와 똑같이 한다: `passive`는 풀이를 계속 쓰되 조심스러운 말투(`care: true`), `active`와 `urgent`는 풀이 대신 안내 화면, `urgent`는 긴급 번호 먼저(`lib/api/http.ts:381-385,400-402`). 거절된 요청은 풀이권을 쓰지 않는다. 번호는 `HOTLINES`(`lib/i18n/crisis.ts:234`)와 `EMERGENCY_LINES_EN`(`:291`).

### 7.3 그 밖

- 영어 care 지침: `lib/ai/care.ts`에 대응하는 영어 블록을 `prompts/intl/core.ts`에 둔다.
- 이름·질문 길이 제한: 영어 상한을 영어용 스키마에 따로 둔다.
- **영어 오류 문구(B12).** 서버의 오류 문구는 전부 한국어다(`lib/api/http.ts:56-71`, 환불 쪽 `lib/pay/refunds.ts:127,174`). 영어 화면은 응답의 `message`를 화면에 쓰지 않고 `code`로 `lib/i18n/messages/en/api.json`의 문구를 고른다. 모르는 코드는 일반 문구. 서버는 고치지 않는다. e2e가 영어 화면의 한글 0을 본다.

## 8. 영어 결과 화면

- 새 경로는 한국어 경로를 비춘다(`LangSwitch.test.tsx`가 영어 경로마다 한국어 경로를 요구). 한국어에 이미 있는 것: `/pricing`, `/refund`, `/contact`, `/pay/checkout`, `/pay/success`, `/pay/fail`, `/tarot/{new,draw,result}`, `/chapter/[id]`, `/premium/{deep-tarot,match,newyear-2027}`.
- **경로 목록을 둘로 나눈다.** `lib/i18n/scope.ts:11`의 `EN_PATHS`는 고정 목록이고 `e2e/en.spec.ts:36`이 그 목록의 모든 경로를 열어 본다. 플래그 뒤의 경로를 여기에 넣으면 플래그가 꺼진 빌드에서 그 e2e가 404로 깨진다. 그래서 플래그 뒤 경로는 `EN_COMMERCE_PATHS`에 따로 두고, `inScope`는 해당 플래그가 켜졌을 때만 그것을 포함한다. `e2e/en.spec.ts:38`의 `/en/pricing` 404 단언은 기본 빌드에서 그대로 통과한다.
- 한국어에서 사주 풀이와 프리미엄 풀이는 같은 경로 `/chapter/[id]` 안에 있다(`app/(ko)/chapter/[id]/SajuChapterView.tsx`, `PremiumChapterView.tsx`). 영어도 `/en/chapter/[id]` 하나에 둔다. 그래서 사주 화면과 프리미엄 화면 과제는 나란히 못 하고 순서대로 한다. `/en/premium/*`는 소개·입력 화면이다.
- 풀이 본문 컴포넌트는 한국어 것을 import하지 않는다. 영어용을 `app/(intl)/en/` 아래에 새로 만들고, 이미 공용인 표시 조각(카드 그림, 차트 표)만 같이 쓴다. PDF 저장, 공유, 궁합 상대 화면(`SavePdf`, `PremiumShare`, `MatchPartner`)은 v1 영어에 없다.
- 화면 구성은 메모리 `starlog-reading-style`: 맨 위 "At a glance" 카드, 쉬운 말, 근거, 일상 처방, 점수 없음. 맨 아래에 고지 한 줄과 다음 제안 한 개.
- 사주 차트의 영어 십신 이름 줄바꿈은 `components/saju/ChartTable.module.css:54`의 `html[lang="en"]` 규칙이 이미 처리한다.
- 문구는 영어 전용 JSON으로 둔다(`pricing.json`, `pay.json`, `reading.json`, `products.json`, `api.json`, `notify.json`). 한국어 빈 네임스페이스는 만들지 않는다. 영어 전용 JSON의 선례가 있다(`lib/sajuGrade.en.ts:6`이 `messages/en/grade.json`을 직접 읽는다).
- 푸터에 가격·환불·문의 링크를 넣는다(플래그가 켜졌을 때만). 도도 체크리스트(§9.2)가 요구한다.
- CSP: 도도 결제창으로 넘어가는 것은 페이지 이동이라 지금 정책에 막히지 않는다. 결제창을 페이지 안에 띄우거나 도도 SDK를 쓰게 되면 그때 정책을 본다.

## 9. 영어 법무·커머스 페이지와 결제사 심사 요건

### 9.1 페이지

| 경로 | 지금 | 할 일 |
|---|---|---|
| `/en/terms` | 껍데기(`app/(intl)/en/PolicyShell.tsx`, `legal.en.test.tsx:72-78`이 본문 없음을 강제) | 초안 작성. 승인 뒤 본문 게시 |
| `/en/privacy` | 껍데기 | 초안 작성(출시 알림 이메일, 결제사로 넘어가는 정보 포함) |
| `/en/refund` | 없음 | 새로. 번역 검토표 `docs/i18n/review/en-legal-2026-12-05.html`에 환불이 빠져 있어 처음부터 초안 |
| `/en/pricing` | 없음(`e2e/en.spec.ts:38`이 404를 강제) | 새로. 상품 6줄, 금액, 견본 링크, 환불 요약, 고지 |
| `/en/contact` | 없음 | 새로. 고객지원 이메일 |

초안은 `docs/i18n/review/` 아래 검토 파일로만 둔다. 본문이 들어가는 곳은 메시지 파일이 아니라 `content/i18n/en/legal/<policy>.json`이고, 검수 완료로 표시된 단위만 그려진다(`app/(intl)/en/PolicyShell.tsx:8-14`). 그 파일에 본문을 넣는 커밋은 사장님 승인 뒤에 한다(D9). 그 전에는 페이지 뼈대와 플래그만 배포한다. `PolicyShell`의 `path`는 지금 `/privacy`와 `/terms`만 받으므로(`:16`) `/refund`를 더한다.

### 9.2 도도 신청 전 체크리스트

부모 조사가 도도 심사 문서에서 뽑은 요건이다. 항목마다 실제 화면으로 확인하고 증거(주소, 화면)를 남긴 뒤에 사장님이 신청한다.

- [ ] 로그인 없이 보이는 가격 페이지(`/en/pricing`)
- [ ] 로그인 없이 보이는 약관, 개인정보, 환불 정책
- [ ] 고객지원 이메일이 사이트에 보임
- [ ] 신청서의 사업 설명과 사이트 설명이 같음(§14 Q12의 문구: 오락과 자기 성찰용, 예측·결과 주장 없음)
- [ ] 운영 중인 상품과 자체 도메인(`starlog.yeolmaeapps.kr/en`)
- [ ] 사이트 어디에도 예언·결과 약속·치료 효과 문구가 없음(영어 문구 전수 검색으로 확인)
- [ ] "Entertainment and self-reflection" 고지가 가격·결제·풀이 화면에 있음
- [ ] 견본 풀이가 공개돼 있어 "값어치 없는 AI 생성물"이 아님을 보여 줌
- [ ] 심사자가 유료 화면을 볼 방법(§9.3)
- [ ] 사장님 신분증·은행 계좌(사장님 몫)

noindex는 심사와 충돌하지 않는다(페이지는 보이고 검색에만 안 잡힘). 다만 법무 페이지가 게시돼야 신청할 수 있으므로, **법무 승인이 신청의 선행 조건**이다.

### 9.3 심사자가 유료 화면을 보는 방법

한국어에는 심사용 로그인이 있다(`lib/account/review.ts`, `app/(ko)/login/review`, 비밀 `REVIEW_LOGIN_*`). 영어 대응 `/en/login/review`를 만든다.

1차 문서는 이 계정을 목업 결제·목업 풀이로 돌리자고 했다. 그건 운영 규칙과 부딪힌다: 운영에서 목업 결제는 거부가 원칙이다(`lib/pay/mode.ts:47-51,76`, `docs/runbook-payments.md:140`). 심사자가 결정적 목업 풀이만 보면 "값어치 없는 AI 생성물"(도도 금지 3번)로 보일 위험도 있다. 그래서:

- 심사 기간에는 운영이 `STARLOG_INTL_PAY=owner` + 도도 테스트 키다. **심사 계정은 테스트 결제를 할 수 있다(사장님 12/07 두 번째 창).** 테스트 결제를 할 수 있는 것은 사장님 기기와 심사 계정 둘뿐이다. 장치는 한국어와 같다(§5.3).
- 심사자는 도도의 테스트 결제창에서 테스트 카드로 결제한다. 청구는 없다.
- 풀이는 실제로 생성된다. 테스트 결제로 연 풀이는 무료 풀이처럼 세므로 하루 무료 비용 상한 안에서만 열린다(`wrangler.jsonc:51-53`의 `BETA_DAILY_BUDGET_KRW`). 심사자 몇 건의 실제 AI 비용이 든다. 이 취급이 실제로 걸리려면 §5.3의 풀이권 mode 판정이 먼저 들어가야 한다.
- 라이브 키로 바꾸면 심사 계정은 끈다(비밀값 삭제). 그 전에 테스트 결제를 정리한다(§10).
- 자격 정보는 사장님이 신청서에 직접 적는다(채팅·커밋에 남기지 않음).

## 10. 스위치와 출시 순서

| 이름 | 종류 | 기본 | 뜻 |
|---|---|---|---|
| `NEXT_PUBLIC_LOCALES_PREVIEW=en` | 빌드 | 기존 | 영어 화면 노출(기존) |
| `NEXT_PUBLIC_EN_COMMERCE_PAGES` | 빌드 | 꺼짐 | `/en/pricing`, `/en/refund`, `/en/contact`와 푸터 링크 |
| `NEXT_PUBLIC_EN_NOTIFY` | 빌드 | 꺼짐 | 출시 알림 폼 |
| `NEXT_PUBLIC_EN_SALES` | 빌드 | 꺼짐 | 잠금 자리에 사는 버튼(꺼져 있으면 알림 폼) |
| `STARLOG_INTL_PAY` | 비밀값 | `off` | `off`\|`owner`\|`on`. 영어 주문과 결제 화면을 여는 서버 스위치(§5.3) |
| `STARLOG_INTL_PROVIDER` | 비밀값 | 없음 | `dodo`\|`toss` |
| `DODO_ENV`, `DODO_PRODUCT_IDS`, `DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY` | 비밀값 | 없음 | §5.4 |

- 빌드 플래그를 읽는 함수는 `lib/enFlags.ts`에 둔다(`lib/pay` 밖). 영어 화면이 `lib/pay`를 import할 수 없기 때문이고, `lib/paymentsMode.ts`가 같은 이유로 `lib/pay` 밖에 있는 선례다(`lib/paymentsMode.ts:3-7`).
- 서버 스위치를 전부 비밀값으로 두는 이유는 B8이다. 커밋된 설정에는 판매를 켜는 값이 없다.
- 빌드 플래그는 `scripts/ops/deploy.sh`가 켠다. 지금 그 스크립트는 관련 변수를 전부 지우고 `LOCALES_PREVIEW` 인자만 받는다(`scripts/ops/deploy.sh:29-32`). 같은 방식으로 `EN_COMMERCE_PAGES`, `EN_NOTIFY`, `EN_SALES` 인자를 더한다. 셸 export로는 켜지지 않는다.
- 결제 화면(`/en/pay/*`)은 `EN_COMMERCE_PAGES` 빌드에 들어 있고, 살 수 있는지는 화면이 `GET /api/pay/intl/status`로 요청마다 묻는다(영어 페이지는 `lib/pay`를 import할 수 없어서 서버 렌더에서 직접 판정하지 못한다). 닫혀 있으면 결제 버튼 없이 "아직 판매 전" 안내와 알림 폼을 보여 준다. 진짜 문은 주문 API다(닫혀 있으면 `NOT_AVAILABLE`). 그래서 `owner` 단계에서 사는 버튼은 잠금 자리 어디에도 안 보이고, 사장님과 심사자는 결제 화면 주소로 직접 들어간다.
- `payConfigProblems`(`lib/pay/mode.ts:75` 이하)에 더하는 검사: `on`인데 도도 키 없음, `on`인데 운영에서 `DODO_ENV=test_mode`, 상품 ID 6개 중 빠진 것, 결제사 값 없음. `NEXT_PUBLIC_EN_SALES`가 켜졌는데 서버 스위치가 `on`이 아닌 경우는 배포 스크립트가 배포 뒤 확인 단계에서 알린다.

출시 순서:

1. (지금 가능) 가격 이음매, 마이그레이션, 결제사 인터페이스 리팩터, 페이지 뼈대, 알림 폼. 전부 꺼진 채 배포. 한국어 동작 불변.
2. 사장님: 알림 동의 문구를 먼저 승인 → 운영 D1에 0027 적용(백업, 사장님 확인) → `EN_COMMERCE_PAGES`, `EN_NOTIFY` 켠 빌드 배포. 가격 페이지와 알림 폼이 열린다. 이어서 법무 초안 전체(한국어 차이 요약 포함)를 읽고 승인하면 법무 본문을 게시한다. 변호사 단계는 없다(사장님 12/07 결정).
3. 사장님: 도도 계정 생성, 테스트 키와 테스트 상품 ID 입력, `STARLOG_INTL_PAY=owner`. 테스트 결제로 전 구간을 걸어 본다(사장님 기기와 심사 계정만 살 수 있다). 그 전에 운영 D1에 0028~0030이 들어가 있어야 하고, 풀이권 mode 판정(§5.3)과 크론·탈퇴의 결제사 조건(§5.5)이 배포돼 있어야 한다.
4. 사장님: 도도 라이브 신청(동시에 토스 해외 문의). 심사자는 §9.3의 방법으로 본다.
5. 도도 승인 → **테스트 정리**: 테스트 결제 주문을 전부 환불하거나 풀이권을 회수한다(한국어 런북 5절과 같은 절차, `docs/runbook-payments.md:66-73`. 라이브 키는 테스트 결제를 조회·취소하지 못한다). 심사 계정을 끈다.
6. 사장님: 라이브 상품 6개, 웹훅 주소 등록, 라이브 키·`DODO_ENV=live_mode`·라이브 상품 ID 입력. 스위치는 아직 `owner`.
7. 사장님 카드로 가장 싼 상품(3.99)을 한 번 사고 환불까지 해 본다(실결제 1건, 사장님이 직접).
8. 상품 이름·결제 문구·환불 문구의 원어민 검수가 끝나면(사장님 12/07 두 번째 창. 풀이 표본 검수는 판매와 나란히 간다) 사장님이 `STARLOG_INTL_PAY=on`으로 바꾸고, `EN_SALES` 켠 빌드를 배포한다. 이때부터 팔린다.
9. 출시 알림 신청자에게 알림(§14 Q11).

**8번 전에는 사장님과 심사 계정 말고는 누구도 주문을 만들 수 없다.**

## 11. 분석

- 구매 이벤트의 통화는 주문 행에서 가져온다. `components/seo/MetaPixel.tsx:87-101`의 `currency: "KRW"` 고정은 한국어 전용으로 남기고, 영어 페이지에서는 픽셀이 꺼져 있다(§1).
- 영어 이벤트는 영어 전용 모듈(`lib/analytics.en.ts`)에 둔다. 공용 `lib/analytics.ts`에 넣으면 한국어 번들이 바뀔 수 있다.
- 영어 화면의 경로 추적기가 지켜야 하는 테스트는 "`lib/premium`을 import하지 않는다"이다(`components/layout/RouteTracker.en.test.tsx:62`). 구매 이벤트를 막는 테스트가 아니므로 좁힐 것이 없다. 새 모듈이 그 규칙을 지키면 된다.
- 퍼널 이벤트(영어): `lock_view` → `sample_open` → `checkout_start` → `purchase`(`value`, `currency`, `item_id`) → `reading_open` → `next_offer_click`, 그리고 `notify_submit`. 전부 `locale`을 싣는다.
- 판매 뒤에 보는 숫자: 잠금 노출 대비 결제 시작, 결제 시작 대비 결제 완료, 환불률, 분쟁 수, 상품별 실제 AI 원가 대비 수수료 뺀 금액. 목표치는 정하지 않았다. 첫 자료가 나온 뒤 사장님이 정한다.
- 동의 배너는 기존 `EnConsentBanner`를 그대로 쓴다. 동의 전에는 아무것도 안 보낸다.
- 도도 결제창에서 돌아올 때 붙는 `email` 쿼리가 페이지뷰 주소에 실려 가지 않게 한다(§5.4-3).

## 12. 테스트·게이트 전략

### 12.1 영어 쪽 금지 테스트를 어떻게 다루나

| 테스트 | 실제로 지키는 것 | 방법 |
|---|---|---|
| `lib/i18n/enLinks.test.tsx:77-80` `BANNED_MODULE`, `BANNED_TEXT` | 영어 페이지가 `lib/pay/**`, `lib/premium/**`, `lib/kakaoShare`, `lib/guide`를 import하지 않고 `won(`, `SITE.price`를 쓰지 않는다 | **좁히지 않는다.** 달러 표와 플래그를 `lib/pay` 밖에 둔다(§3.2, §10). 영어 결제 UI는 서버 API만 부른다 |
| `lib/i18n/enLinks.test.tsx:142-150` | `EnAccountView.tsx`에서 닿는 모듈에 `lib/reading/validate`, `lib/sajuTopics`, `lib/sajuPrologue`, `@starlog/core`(값 import)가 없다. 주문 데이터를 막는 테스트는 아니다 | 바꾸지 않는다. 영어 주문 내역·탈퇴 안내 컴포넌트는 API 응답과 영어 문구 JSON만 읽어 이 넷에 닿지 않게 한다. `lib/pay` 금지(`:77`)도 그대로 지킨다 |
| `app/(intl)/en/home.en.test.tsx:43-44,135-140` | 홈에 가격·결제 링크 없음 | 플래그 꺼짐일 때 그 단언 유지, 켜짐일 때 상품 줄 단언 추가 |
| `grade.en.page.test.tsx:89-90,129,158,277`, `how.en.page.test.tsx:66,98` | 유료 유도 없음 | 같은 방식(플래그별 두 벌) |
| `app/(intl)/en/now/NowOracleEn.test.tsx:477-484` | `/en/now` 폴더의 파일 목록 고정, `lib/premium`·`lib/pay`·한국어 컴포넌트 import 금지 | 잠금 컴포넌트를 폴더 밖 공용 위치에 두고 import 규칙을 지킨다. 파일 목록은 안 바뀐다 |
| `components/layout/RouteTracker.en.test.tsx:62` | `lib/premium` import 금지 | 바꾸지 않는다(§11) |
| `lib/i18n/scope.test.ts:43,70` | `/pricing` 등이 영어 범위 밖 | 플래그 꺼짐에서는 그대로 통과. 플래그 켜짐 경우를 추가(§8의 `EN_COMMERCE_PATHS`) |
| `e2e/en.spec.ts:36-38` | `EN_PATHS` 전부 열림, `/en/pricing` 404 | 바꾸지 않는다. 플래그 켠 빌드용 스펙을 따로 둔다(§12.3) |
| `app/(intl)/en/legal.en.test.tsx:72-78` | 법무 본문 없음 | 승인 전에는 그대로. 승인 뒤 본문 게시 과제에서 바꾼다 |

`NowOracleEn.test.tsx`는 지금 다른 에이전트의 덱 작업으로 수정 중이다. 그 작업이 커밋된 뒤에 손댄다.

### 12.2 한국어 불변

- `scripts/i18n/ko-html-diff.mjs`: 한국어 228쪽 0 변경. 단계마다 돌린다.
- HTML 비교가 못 잡는 것은 특성 테스트로 지킨다: 결제사 리팩터(§5.1의 목록), 언어별 분리(§5.11), 환불 금액(§3.3), 크론의 결제사 조건(§5.5).
- 새 import 방향 테스트: `app/(ko)/**`가 `app/(intl)/**`, `lib/ai/prompts/intl/**`, `lib/ai/*Intl.ts`를 import하지 않는다. 검사기 함수(`bannedReach`)는 지금 `enLinks.test.tsx:274` 안의 내보내지 않은 함수라, 먼저 도우미 파일로 옮긴다.
- `scripts/check-client-bundle.mjs`.

### 12.3 새 테스트와 e2e

- 단위: `priceFor`, `unitPrice`, `formatMoney`, 도도 서명 검증, 웹훅 중복(처리 끝난 것만 건너뜀), 금액 불일치 자동 환불, 환불 "조회 먼저" 규칙의 여섯 갈래, 환불 이벤트, 분쟁 7이벤트, 탈퇴 세 갈래, 영어 검증기, 영어 위기 단계, 해외 출생 계산, 언어별 분리.
- 테스트 파일은 `apps/web/` 아래에 둔다. 루트 vitest 설정이 그 아래만 본다(`vitest.config.ts:24`). 운영 스크립트의 로직도 `apps/web/lib/`에 두고 스크립트는 얇게 감싼다. 로컬 D1을 쓰는 테스트는 `.int.test.ts`로 이름 짓는다.
- e2e: 빌드 플래그는 빌드할 때 박히므로 Playwright 설정으로 못 바꾼다. **플래그를 켠 빌드를 따로 만든다.** 게이트 스크립트에 세 번째 모드(영어 + 커머스)를 더하고, 새 스펙 `e2e/en-commerce.spec.ts`는 그 모드에서만 돈다. 결제는 지금 e2e처럼 사장님 통행증 + 목업으로 한다(`playwright.config.ts:92-102`).
- 실행 규칙: 저장소 루트에서 파일 하나씩 `pnpm exec vitest run apps/web/<경로>`. 번역 검수 게이트는 `I18N_GATE=en pnpm i18n:status`(`scripts/i18n/status.test.ts:23`).

### 12.4 워커 크기

`scripts/check-worker-size.mjs`는 기준선에 증가 한도를 더한 값을 넘으면 실패한다(`:27-28`). `scripts/worker-size-baseline.json`: 기준선 5,127.65KiB(gzip), 증가 한도 350KiB, 요금제 한도 10,240KiB. 12/06 측정에서 이미 +287.72KiB를 썼다. **남은 여유는 약 62KiB다.** 늦은 import는 업로드 총량을 줄이지 않는다. 영어 프롬프트 여섯 벌, 검증기, 목업, 도도 연동, 화면이 62KiB에 들어갈 가능성은 낮다.

- 가장 먼저 추정한다: 대응하는 한국어 모듈(프롬프트, 검증기, 목업)의 gzip 크기를 재서 영어 추가분을 어림한다.
- 증가 한도는 우리가 정한 자체 상한이다. 요금제 한도까지는 절반쯤 남았다(12/06 기준 53%). **사장님 결정(12/07 두 번째 창): 먼저 늘어날 크기를 재고, 자체 증가 한도를 추정치 + 여유로 올린다. 전체가 요금제 한도의 70%(7,168KiB)를 넘지 않게 한다.** 추정치가 그 안에 안 들어오면 올리지 않고 사장님에게 다시 묻는다.
- 1차 문서의 "350KiB 예산"·"350KiB 이하"는 틀린 표현이었다. 350은 전체 크기가 아니라 기준선 위의 증가 한도다.

## 13. 위험

| 위험 | 내용 | 대응 |
|---|---|---|
| 도도 승인 미보장 | 사주·타로는 "자주 심사에 걸리는" 분류. 거절되면 이의는 1회 | 신청 전에 §9.2를 전부 채운다. 토스 해외를 같은 인터페이스로 준비해 둔다. 둘 다 안 되면 팔 수 없다(이 설계가 없앨 수 없는 위험) |
| 계정 보류 | 도도에서 정산이 묶였다는 불만 사례가 있다 | 지급 주기를 짧게, 잔액을 쌓아 두지 않는다. 다만 잔액이 0이면 환불이 거절되므로(§5.6) 환불 예상액만큼은 남긴다 |
| "예언" 문구 | "Your 2027" 같은 이름과 풀이 본문이 예측으로 읽히면 도도 조건 위반 | 상품 문구와 프롬프트에서 단정 예측 금지, 검증기에 패턴 검사 |
| 말레이시아 민감성 | 이슬람 당국이 점술을 문제 삼은 사례. 광고 규제는 확인 못 함 | 말레이시아를 겨냥한 광고·커뮤니티 활동은 하지 않는다. 사이트는 지역 차단 없이 고지만 |
| 세금 처리 차이 | 도도가 판매 주체라면 해외 판매세·부가세를 도도가 처리하고 우리는 도도에서 받는 지급액이 매출이다. 토스는 우리가 판매 주체라 해외 소비자에 대한 세금 의무를 우리가 판단해야 한다 | 세무사 확인이 필요하다(§14 Q14). 도도의 MoR 원문도 확인 필요 |
| 소액 수수료 | 3.99달러에서 수수료 약 15.5%, 환불 시 1달러 추가 | 가격은 표 하나로 조정 가능(D2). 환불을 줄이는 견본·목차 |
| AI 비용 | 영어 풀이의 호출당 원가를 아직 재지 않았다. 3.99달러 타로에서 수수료를 뺀 약 3.37달러 안에 들어와야 한다 | 5회 실측 뒤 상품별 원가를 표로 보고, 넘으면 가격 조정을 사장님에게 묻는다. 품질을 낮추는 쪽으로는 가지 않는다 |
| 평가 비용 | 영어 평가 전량 실행은 돈이 든다 | D10 절차 |
| 법무 승인이 임계 경로 | 승인 전에는 신청도 알림 폼도 못 켠다 | 초안을 가장 먼저 만든다(계획 1단계 첫 과제) |
| 이메일 없음 | 영수증·환불 안내·출시 알림을 우리가 보낼 수단이 없다 | 주문 내역 화면으로 대신. 메일 수단은 §14 Q11 |
| 워커 크기 | 남은 증가 한도가 약 62KiB인데 영어 유료 코드는 그보다 클 가능성이 높다 | 먼저 추정하고 자체 한도를 추정치 + 여유로 올린다. 전체는 요금제 한도의 70% 안(사장님 결정, §12.4) |
| 덱 작업 충돌 | 다른 에이전트가 `lib/deck.ts`, `components/tarot/TarotCard.tsx`, `NowOracleEn.test.tsx`, `lib/birthCard.en.ts`, `content/kb/decision.en.json`, `content/i18n/review/en.json`, `scripts/i18n/{units/decision.ts,count.test.ts,draft.mjs}`, `scripts/check-decision-db.mjs` 등을 수정 중(12/07 `git status`) | 이 계획의 과제는 그 작업이 커밋된 뒤 시작. 겹치는 파일은 계획에 표시 |
| 환불 창 | 우리 정책 7일, 도도 판매자 환불 30일. 생성 실패는 자동 환불이 아니라 풀이권이 되돌아오고 그 밖은 손 환불이다(§5.6). 30일을 넘긴 손 환불은 도도에서 막힌다 | 그런 건은 도도 지원 문의. 건수를 운영 보고에 넣는다 |
| 테스트 결제 노출 | 워커가 하나라 테스트 키도 운영에 들어간다 | 테스트 키인 동안 사장님 기기와 심사 계정만 주문(§5.3). 테스트 결제로 연 풀이는 풀이권 mode로 판정해 무료처럼 센다(§5.3). 라이브 전 정리(§10) |
| 이중 환불 | 도도 환불이 비동기라 재시도나 동시 호출이 두 번 나갈 수 있다 | 선점 행(주문당 진행 중 하나) + 보내기 전 조회(§5.6). 멱등 키와 목록 반영 시점은 확인 필요 |
| 배포가 마이그레이션에서 멈춤 | 운영에 안 들어간 마이그레이션 파일이 있으면 배포 스크립트가 멈춘다 | 운영 적용을 두 번으로 정해 둠(§5.2). 그 사이의 커밋은 배포하지 않는다 |
| 크론 예산 | 하위 요청 50 중 46을 이미 쓴다 | 도도는 토스 몫 30 안에서 최대 8(§5.9) |
| 언어 섞임 | 한 계정에 두 언어 주문이 있으면 풀이권·내역이 섞인다 | 로케일로 나눔(§5.11) |
| 신년·궁합 상품이 예측으로 읽힘 | 달별·1년 구조. 묶음도 이 둘이다. 도도 거절 사유가 될 수 있다 | 성찰형으로 새로 설계(사장님 결정), 검증기 규칙과 평가 기준(§6.3, §6.5). 도도의 판단은 여전히 보장 못 한다 |
| 사전 고객 0 | 사이트는 noindex, 영어 계정은 사장님이 만들어야 생긴다 | 알림 문구를 약관보다 먼저 승인해 폼을 켠다(사장님 결정, §4.6, §4.7) |
| 확인 안 된 도도 사실 | 분쟁·환불 이벤트 이름과 환불 목록 조회는 독립 검토의 문서 확인에 기댔고 내가 원문을 다시 읽지 못했다 | 연동 첫 과제에서 원문·실측으로 닫는다(§5.10) |

## 14. 사장님 결정

### 정해진 것 (2026-12-07 질문 창 두 번)

| # | 결정 | 문서에 반영한 곳 |
|---|---|---|
| 1 | 언어별 완전 분리. 영어 주문·풀이권·풀이는 영어 화면에만. 한국어 화면은 그대로. 한 언어로 산 풀이권으로 다른 언어 풀이를 못 연다 | B10, §5.11, §6.1 |
| 2 | 신년·궁합을 영어판에 넣는다. 성찰형으로 새로 설계(달별·한 해의 눈여겨볼 주제, "이런 일이 생긴다" 없음). 묶음 유지. 검증기 규칙·평가 기준·상품 이름·도도 사업 설명에 반영 | §3.1, §6.2~6.5, §9.2, Q12 |
| 3 | 테스트 결제는 운영 워커에서 사장님만(아래 5번에서 심사 계정 추가). 별도 워커·D1 없음. 한국어의 M1 규칙을 `dodo_test`로 넓힌다. 테스트 → 라이브 정리 절차 유지 | B9, §5.3, §10 |
| 4 | 영어 법무 문서는 한국어 것을 바탕으로 내가 초안을 쓰고 차이를 한국어로 요약한다. 사장님이 읽고 승인한 뒤에만 게시. 변호사 검토 단계 없음 | D9, §9.1, §10 |
| 5 (옛 Q4) | 심사 계정은 테스트 모드에서 결제하고 실제 영어 풀이를 받을 수 있다. 하루 무료 비용 상한 안에서. 테스트 결제 = 사장님 기기 + 심사 계정 | B9, §5.3, §9.3, §10 |
| 6 (옛 Q9) | 워커 크기: 먼저 늘어날 크기를 재고, 자체 증가 한도를 추정치 + 여유로 올린다. 요금제 한도의 70% 안 | §12.4 |
| 7 (옛 Q13) | 상품 이름·결제·환불 문구의 원어민 검수가 끝나면 판매를 연다. 풀이 표본 검수는 판매와 나란히 | §10의 8번, §6.6 |
| 8 (옛 Q5) | 사전 고객 모으기: 영어 전용 계정(사장님이 만듦) + 알림 문구를 먼저 승인해 약관 전체보다 앞서 폼을 켬 → 우리 채널에 만드는 과정 글 | §4.6, §4.7, §10의 2번 |

### 아직 남은 것

계획은 "추천"을 기본값으로 가정하고 짰다. 답이 다르면 "달라지는 것"의 과제가 바뀐다. 계획의 과제에는 `[Q번호]`를 달았다. 번호는 1차 검토 때 붙인 것을 그대로 쓴다(Q1·Q2·Q3·Q4·Q5·Q7·Q9·Q13은 위에서 정해져 비었다).

| # | 정할 것 | 추천 | 다르게 정하면 달라지는 것 |
|---|---|---|---|
| Q6 | 출시 알림 이메일 보관 기간 | 알림 뒤 30일 또는 신청 뒤 12개월 | 개인정보 초안의 숫자와 크론 값이 바뀐다 |
| Q8 | 영어 사이트 고객지원 이메일 | 영어용 주소를 새로 | 한국어 주소를 같이 쓰면 설정은 없지만 문의가 섞인다 |
| Q10 | 영어 평가 표본과 예산 상한 | 상품당 10건, 상한은 5회 실측 뒤 견적을 보고 | 표본을 줄이면 싸지만 합격 판단이 약해진다 |
| Q11 | 출시 알림 메일을 무엇으로 보낼지 | 사장님이 직접 한 번 보냄(목록을 넘겨 드림) | 발송 서비스를 붙이면 개인정보 처리 위탁 고지와 연동 과제가 추가된다 |
| Q12 | 도도 신청서의 사업 설명 문구 | "AI-assisted tarot and Saju (Korean four-pillars) readings for entertainment and self-reflection. Readings describe themes to reflect on; they make no predictions or claims about outcomes." | 문구를 바꾸면 사이트 설명과 다시 맞춘다 |
| Q14 | 세무 확인 | 도도로 팔기 전에 세무사에게 한 번 | 토스 대안으로 팔 때는 필수다 |
| Q15 | 분쟁이 난 계정의 새 주문 차단 | 차단(B14) | 빼면 과제 하나가 줄어든다 |
| Q16 | 한국어 '등급 이유'(1,900원)의 영어판 | v1에서 뺌 | 넣으면 상품 7개가 되고 가격·프롬프트·화면 과제가 추가된다 |
| Q17 | 토스 해외 결제 문의 | 사전 문의 글을 보냄(운영 문서 폴더의 12/07 문의 글) | 안 보내면 도도가 거절됐을 때 대안이 없다 |
