# 도도페이먼츠 라이브 신청 체크리스트 (계획 11.1, 설계 §9.2, 2026-12-15)

신청(O4) 전에 사장님이 제출할 것과, 신청 전에 사이트가 보여 줘야 할 것을 한 장에 모은다. 근거는 `docs/superpowers/specs/2026-12-07-starlog-english-paid-design.md`(§2.1, §3.1, §9, §14 Q12), 같은 날 계획서(11.1, O1~O4), `docs/handoff/2026-12-15-en-launch-status.md`, `docs/ops/dodo-api-notes.md`다. 코드는 2026-12-15 워킹트리를 읽었다. 테스트·빌드·라이브 접속은 하지 않았다.

- 신청서에 적는 도메인은 최종 도메인이어야 한다. 12-15 결정: 영어판은 `https://starlog.studioyeolmae.com`(`docs/seo/en-domain-decision-2026-12-15.md`). 루트 `studioyeolmae.com`은 사장님 포트폴리오라 쓰지 않는다.
- 상태: ✅ 코드·문구 확인됨, ❌ 안 됨 또는 없음, owner 사장님만 할 수 있음. 라이브는 영어 플래그(`NEXT_PUBLIC_EN_COMMERCE_PAGES`)가 꺼진 배포(294adc32)라서 `/en/pricing`, `/en/refund`, `/en/contact`가 404다(핸드오프 §3 11.5, 마케팅 문서 §1 기준. 이번에 직접 열어 보지는 않았다). 그래서 "코드 ✅"여도 신청 전에 플래그를 켠 배포로 실제 화면을 한 번 걸어야 한다(계획 11.1).
- 증거 경로는 별도 표기가 없으면 `D:/Money/apps/saju-tarot/` 아래다.

## 1. 사업자·제출 자료 (사장님 몫)

| 항목 | 어디에 | 상태 | 증거 |
|---|---|---|---|
| 사업자 이름·대표·등록번호·통신판매업 신고번호·주소·전화·호스팅 | 사이트 푸터에 이미 표시(한국어 값 그대로, 영어 라벨). 신청서에는 같은 값을 적는다 | ✅ 사이트 / owner 신청서 | `apps/web/lib/config.ts:39-46`, `apps/web/components/layout/Footer.en.tsx:56-110` |
| 사장님 신분증, 은행 계좌(정산) | Dodo 신청 화면에 직접 입력. 채팅·저장소에 남기지 않는다 | owner | 설계 `:642` |
| 지원 이메일 (영어 사이트용) | `/en/contact` 본문에 표시. **아직 정해지지 않음** | owner | 값: `__________` (사장님이 채움). 결정 Q8·O2(설계 `:788`), `apps/web/app/(intl)/en/contact/page.tsx:21`이 "영어용 주소 없음"을 주석으로 적음 |
| 사업 설명 문구(신청서 칸) | 신청서에 아래 문장을 그대로. 사이트 설명과 같아야 한다 | owner (문구 승인 Q12) | 설계 `:791`, 아래 §4 |
| 심사 계정 ID·비밀번호 | 신청서의 심사자 안내 칸에 사장님이 직접 적는다(채팅·커밋 금지) | owner | 설계 `:656`, `docs/runbook-payments.md` 4절, `apps/web/app/(intl)/en/login/review/page.tsx:20-31` |
| 법무 초안 승인(O1) | 승인 전에는 약관·개인정보·환불 본문을 못 올린다. 신청의 선행 조건 | owner | 설계 `:644`, 초안 `docs/i18n/review/en-legal-2026-12-07.md` |
| 세무사 확인(O9) | 신청과 별개. 도도로 팔기 전에 한 번 | owner | 계획 O9, 설계 Q14(`:792`) |

신청서 사업 설명 문구(설계 Q12, 사장님 확정 전 추천 기본값):

> AI-assisted tarot and Saju (Korean four-pillars) readings for entertainment and self-reflection. Readings describe themes to reflect on; they make no predictions or claims about outcomes.

## 2. 사이트에 보여야 할 페이지

주소는 영어 주소 뒤에 붙는다(`https://starlog.studioyeolmae.com` + 경로, `/en` 접두사 없이). 옛 `starlog.yeolmaeapps.kr/en/...`은 새 주소로 넘어간다(`lib/hostRoutes.ts` enHostRedirects). 영어판은 지금 `noindex`라서 검색에는 안 잡히지만 열린다(설계 `:644`).

| 항목 | 어디에 | 상태 | 증거 |
|---|---|---|---|
| 로그인 없이 보이는 가격 페이지 | `/en/pricing` | ✅ 코드 / ❌ 라이브(플래그 꺼짐, 404) | `apps/web/app/(intl)/en/pricing/page.tsx:63`(플래그 꺼지면 `notFound`), 상품 6줄 `:82` |
| 환불 정책 페이지 | `/en/refund` | ❌ 본문 없음(제목·시행일·"한국어 원문이 우선" 안내만). 라이브도 404 | `apps/web/app/(intl)/en/refund/page.tsx:20-35`, `apps/web/app/(intl)/en/PolicyShell.tsx:16-47`, 본문 승인은 1.7·O1 |
| 이용약관 | `/en/terms` | ❌ 본문 없음(뼈대만). 라이브에는 뼈대가 열려 있음 | `apps/web/app/(intl)/en/terms/page.tsx:17-24`, `content/i18n/en/legal/` 폴더 없음(핸드오프 §2), `apps/web/app/(intl)/en/legal.en.test.tsx:72-78`이 "본문 없음"을 강제 |
| 개인정보처리방침 | `/en/privacy` | ❌ 본문 없음(뼈대만). 출시 알림 이메일·결제사로 넘어가는 정보를 초안에 넣어야 함 | `apps/web/app/(intl)/en/privacy/page.tsx`, 설계 `:622` |
| 고객지원 이메일이 사이트에 보임 | `/en/contact`와 모든 영어 페이지 푸터 | ❌ `/en/contact`는 제목만. 푸터의 "Contact" 링크는 한국어 사업자 이메일(`mailto:`)을 쓰고 있어서 영어용 주소가 정해지면 바뀐다 | `apps/web/app/(intl)/en/contact/page.tsx:21`, `apps/web/components/layout/Footer.en.tsx:56,93`, 값 `apps/web/lib/config.ts:44`. owner (Q8) |
| 가격·환불·문의 링크가 푸터에 있음 | 모든 영어 페이지 푸터 | ✅ 코드 / ❌ 라이브(플래그 꺼짐) | `apps/web/components/layout/Footer.en.tsx:26-31,81-88` |
| 환불 요약이 가격·결제 화면에 있음 | `/en/pay/checkout`(환불 요약 한 줄·약관·환불 링크). `/en/pricing`에는 아직 없음 | ❌ 가격 페이지에는 1.7 전까지 안 그림. 결제 화면은 코드 ✅ | `apps/web/app/(intl)/en/pricing/page.tsx:58-59`, `apps/web/app/(intl)/en/pay/checkout/EnCheckoutView.test.tsx:167` |
| 심사자가 유료 화면을 보는 길 | `/en/login/review` (링크 없음, `noindex`, 비밀값 두 개가 있어야 열림) | ✅ 코드 / owner 비밀값·테스트 키(O3) | `apps/web/app/(intl)/en/login/review/page.tsx:20-31`, 설계 §9.3 `:646-656` |

## 3. 운영 중인 상품과 도메인

| 항목 | 어디에 | 상태 | 증거 |
|---|---|---|---|
| 자체 도메인 | `https://starlog.studioyeolmae.com` | ✅ 12-15 결정 | `docs/seo/en-domain-decision-2026-12-15.md`. 라우트는 `apps/web/wrangler.jsonc`(`a7be389b`), 배포는 `EN_HOST` 지정 필수(`scripts/ops/deploy.sh`). |
| 운영 중인 상품이 보임(영어 상품 이름·설명) | `/en/pricing` | ✅ 코드 / ❌ 라이브 | 이름·요약 `apps/web/lib/i18n/messages/en/products.json` 전체, 원어민 검수 O7 대기(핸드오프 O7) |

상품 목록(도도 대시보드에도 같은 금액으로 만든다. 한 상품, 일회성, 세금 포함, USD, 할인 코드 끔, 적응형 통화 끔 — `docs/runbook-payments.md` 13절 "Products"):

| 상품 ID | 영어 이름(초안) | USD | 센트 | 화면 표기 위치 | 상태 | 증거 |
|---|---|---|---|---|---|---|
| `tarot` | Tarot reading | 3.99 | 399 | `/en/pricing`, 잠금, 결제, 타로 결과 | ✅ 코드 | `apps/web/lib/intlPrice.ts`(`INTL_USD_CENTS`), `products.json:2-5` |
| `saju` | Four Pillars (Saju) reading | 9.99 | 999 | 위와 같음 | ✅ 코드 | `products.json:6-9` |
| `tarot-deep` | Deep tarot (10-card Celtic Cross) | 7.99 | 799 | 위와 같음 + `/en/premium/deep-tarot` | ✅ 코드 | `products.json:10-13` |
| `match` | Compatibility: how you two work together | 9.99 | 999 | 위와 같음 + `/en/premium/match` | ✅ 코드 | `products.json:14-17` |
| `newyear-2027` | Your 2027: themes to watch | 12.99 | 1299 | 위와 같음 + `/en/premium/newyear-2027` | ✅ 코드 | `products.json:18-21` |
| `set-2027` | 2027 + Compatibility set | 19.99 | 1999 | `/en/pricing`, 프리미엄 소개 | ✅ 코드 | `products.json:22-25`, 설계 `:164`(낱개 합 22.98, 차액 2.99) |

가격표는 코드(`INTL_USD_CENTS`)와 도도 대시보드 두 곳이 같아야 한다. 어긋난 결제는 자동 환불된다(`AMOUNT_MISMATCH`, 런북 13절). 도도 상품 ID 6개는 비밀값 `DODO_PRODUCT_IDS`에 넣는다(owner, 값은 적지 않음).

## 4. 문구 조건: "Entertainment only; no claims or predictions"

도도 심사 문서는 "Spiritual & Astrology services"를 "자주 심사가 필요한 분류" 4번에 두고 조건을 "Entertainment only; no claims or predictions"로 적는다. 금지 목록 15번은 영적 상담·유료 기도·의례, 3번은 "AI-generated PDFs with little value"다(설계 `:102`, 출처 https://docs.dodopayments.com/miscellaneous/merchant-acceptance).

### 4.1 "Entertainment and self-reflection" 고지가 있는 곳

문구는 다섯 메시지 파일에 같은 한 줄로 있다: "For entertainment and self-reflection."

| 화면 | 문구 위치 | 그리는 곳 | 상태 |
|---|---|---|---|
| 가격 페이지 `/en/pricing` | `apps/web/lib/i18n/messages/en/pricing.json:5` | `apps/web/app/(intl)/en/pricing/page.tsx:87` | ✅ 코드 |
| 결제 화면 `/en/pay/checkout`, 타로 결과 | `apps/web/lib/i18n/messages/en/pay.json:5` | `apps/web/app/(intl)/en/pay/checkout/EnCheckoutView.tsx:314`, `apps/web/app/(intl)/en/tarot/result/EnTarotResult.tsx:209` | ✅ 코드 |
| 잠금 자리(홈·차트·등급·지금·생일 카드) | `apps/web/lib/i18n/messages/en/lock.json:4` | `apps/web/components/pay/EnLock.tsx:89` | ✅ 코드 |
| 프리미엄 소개 3곳, 사주 풀이 확인 화면 | `apps/web/lib/i18n/messages/en/premium.json:4` | `apps/web/app/(intl)/en/premium/EnPremiumLanding.tsx:162`, `apps/web/app/(intl)/en/saju/reading/page.tsx:72` | ✅ 코드 |
| 풀이 본문(챕터) 맨 아래 | `apps/web/lib/i18n/messages/en/chapter.json:48` | `apps/web/app/(intl)/en/chapter/[id]/parts.tsx:75` | ✅ 코드 |

체크리스트가 요구하는 "가격·결제·풀이 화면" 세 곳 모두 코드에 있다. 라이브에서 눈으로 본 증거는 아직 없다(플래그 꺼짐). 플래그 켠 배포에서 세 화면 캡처를 이 표에 붙인다.

### 4.2 예측어·결과 약속 검색

`apps/web/lib/i18n/messages/en/*.json`(JSON 28개)과 `content/i18n/en/**/*.json`에서 `you will`, `will happen`, `is going to`, `guarantee`, `destined`, `certain to`, `predict`, `forecast`, `prophec`, `fortune`, `cure`, `heal`, `diagnos`를 대소문자 무시로 찾았다(2026-12-15). 걸린 것은 다섯 줄이고 모두 문제가 아니다.

| 걸린 줄 | 판단 |
|---|---|
| `apps/web/lib/i18n/messages/en/grade.json:16` "doesn't decide … what will happen next" | 부정문. 예측을 안 한다는 안내 |
| `content/i18n/en/drafts/grade.json:6` | 위와 같은 문장의 초안 |
| `content/i18n/en/birthCards.json:92` `wheel-of-fortune` | 카드 이름 |
| `apps/web/lib/i18n/messages/en/now.json:78` "…health, money or the law, please talk to a professional." | `heal`이 `health`에 걸림. 전문가 상담 권유 |
| `apps/web/lib/i18n/messages/en/pay.json:4` "secure payment window" | `cure`가 `secure`에 걸림 |

- 안 본 것: `apps/web/app/(intl)/en/**/*.tsx`와 `apps/web/components/**/*.en.tsx`에 직접 박힌 영어 문자열, 위 단어 목록에 없는 결과·건강 주장 표현 전수, 풀이 본문(AI가 쓰는 글: 검증기 NP 규칙이 맡음, 평가 6.10은 합격 기준 미충족이라 진행 중). 상태 ❌ 미완: 신청 전에 `.tsx` 문자열과 풀이 표본을 사람이 읽고 이 표에 "읽음"을 적는다.
- 풀이 표본은 `content/i18n/en/samples.json`(검증기를 통과한 초안, 원어민 검수 O7 대기)이고 `/en/pricing`에 상품마다 붙는다(`apps/web/app/(intl)/en/pricing/page.tsx:28-40,83`).

### 4.3 신청서 문구와 사이트 설명이 같은가

| 항목 | 상태 | 증거 |
|---|---|---|
| 사이트 어디에도 신청서 사업 설명(§1의 영어 문장)이 없다. 영어판 소개 한 줄은 "Your story, told in tarot cards and the Four Pillars"뿐 | ❌ owner: 문구 확정(Q12) 뒤 `/en/pricing`·`/en/contact` 소개에 같은 뜻의 문장을 넣을지 정한다 | `apps/web/lib/i18n/messages/en/common.json:2`, 설계 체크박스 `:636` |
| 상품 이름·요약이 "예측"처럼 읽히지 않는가: `Your 2027: themes to watch`("한 달에 주제 하나와 해 볼 일 하나"), `Compatibility: how you two work together` | ✅ 문구 / owner 원어민 검수(O7) | `products.json:14-21`, 설계 `:168` |

## 5. 견본(값어치 없는 AI 생성물이 아님을 보이기)

| 항목 | 어디에 | 상태 | 증거 |
|---|---|---|---|
| 견본 풀이 공개 | `/en/pricing` 각 상품 줄의 "Sample reading"(세트는 낱개 두 개라 따로 없음) | ✅ 코드 / ❌ 라이브 / owner 원어민 검수 | `content/i18n/en/samples.json`, `apps/web/app/(intl)/en/pricing/page.tsx:28-40,83`, `apps/web/lib/i18n/samples.en.test.ts` |
| 풀이가 실제로 생성됨(결정적 목업이 아님) | 심사 계정이 테스트 결제로 연 풀이는 실제로 생성(하루 무료 비용 상한 안) | ✅ 설계 / 걷기 3.9에서 확인 | 설계 `:650-655`, `docs/ops/dodo-test-walk.md` |

## 6. 신청 전에 막힌 것 (❌ / owner만 추림)

1. **법무 본문 없음(O1)**: `/en/terms`, `/en/privacy`, `/en/refund` 세 곳이 뼈대뿐이다. 승인 뒤 `content/i18n/en/legal/<policy>.json`을 넣고 `apps/web/app/(intl)/en/legal.en.test.tsx:72-78`을 뒤집는 것이 1.7이다.
2. **지원 이메일(O2, Q8)**: `/en/contact`가 비어 있다. 값 `__________`.
3. **사업 설명 문구 확정(Q12)**과 사이트 반영.
4. **플래그를 켠 배포로 실제 화면 걷기**: `/en/pricing`, `/en/refund`, `/en/contact`, 결제 화면, 풀이 화면에서 고지 한 줄을 눈으로 확인하고 캡처(§4.1).
5. **`.tsx`에 박힌 영어 문자열과 풀이 표본의 예측·결과 주장 읽기**(§4.2).
6. **원어민 검수(O7)**: 상품 이름·결제 문구·환불 문구가 판매 게이트.
7. **도메인**: 12-15에 `starlog.studioyeolmae.com`으로 정해졌다. 신청서 웹사이트 칸에 이 주소를 쓴다(사장님).
8. **심사 계정 비밀값·테스트 키(O3)**와 사장님 신분증·계좌(신청 화면에서 직접).
9. 신청 순서: 법무 승인 → `/en/terms`·`/en/privacy`·`/en/refund` 게시 → 이 표의 ❌ 해소 → 신청(O4). 거절되면 이의는 1회(설계 `:744`).
