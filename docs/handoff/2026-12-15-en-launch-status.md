# 영어판 유료 출시 현황 (2026-12-15, 읽기 전용 감사)

> 처음 작성 기준: HEAD `d73d2cb5`, 라이브 `294adc32`(영어 경로 켜짐, noindex, 영어 판매 플래그 전부 꺼짐). 12-17 기준: HEAD·라이브 모두 `d9140769`(영어 주소 starlog.studioyeolmae.com, noindex, 영어 결제는 사장님 전용), §8 참고. 운영 D1에 0027~0031 적용됨(감사 의뢰 때 받은 사실, 이번에 운영 D1을 다시 읽지는 않음).
> 계획서: `docs/superpowers/plans/2026-12-07-starlog-english-paid.md` (줄번호는 그 파일 기준). 설계: `docs/superpowers/specs/2026-12-07-starlog-english-paid-design.md`.
> 이 문서만 새로 만들었고 코드·계획서·다른 문서는 건드리지 않았어. 테스트·dev 서버·빌드도 안 돌렸어(근거는 커밋 메시지, 파일 존재, 코드·문서 읽기).

## 0. 먼저 알아둘 것

- **`docs/handoff/`에는 12월 인수인계가 없어.** 가장 새것이 `2026-10-20.md`이고(10-08/13/14/17/20 다섯 개), 영어판 내용은 하나도 없어(`grep -il "english\|/en"` 0건). `.starlog-ops/deploy/docs/handoff`, `.superpowers/`도 10월분뿐이야. 그래서 상태 근거는 커밋 메시지 + `docs/marketing/2026-12-14-en-marketing-update.md` + `content/eval/intl/runs/*/summary.md`였어. 이 문서가 12월분 첫 인수인계야.
- **계획서 체크박스는 하나도 안 켜져 있어**(전부 `[ ]`). 완료 여부는 아래 증거 열로만 판단해야 해.
- 워킹트리: 추적 파일 `apps/web/lib/ai/validateIntl.test.ts`가 수정된 채(다른 에이전트의 검증기 라운드). 그 외엔 추적 안 되는 `.vitest/`, `content/deck-starlog/review/batch-01-grid.png`, `content/eval/ab-2026-09-30/`뿐.
- 계획 3.1이 적은 `docs/ops/dodo-integration-notes.md`는 없고 `docs/ops/dodo-api-notes.md`가 그 자리를 해(파일 3행에 "사장님 지시로 이 이름"). 편차 아님.
- 증거에 쓴 "사장님 컨텍스트"는 이 감사를 맡길 때 받은 사실(dev e2e ko/en/en-commerce 12-14 통과, 운영 마이그레이션 0027~0031 적용, 6.10 미충족)이고 내가 다시 확인한 건 아니야.

## 1. 집계

과제 id 106개(소유자 과제 O1~O13 포함). 게이트 체크리스트 12줄은 따로 셈.

| 구분 | 개수 |
|---|---|
| DONE | 82 |
| OWNER-ONLY | 18 |
| DOABLE-NOW | 6 (이 중 6.10은 다른 에이전트가 진행 중이라 §5 목록에서 제외) |

게이트 체크리스트(계획 389~400, 12줄): DONE 5 / OWNER-ONLY 4 / DOABLE-NOW 3.

## 2. 출시를 막는 것

1. **법무 승인 대기(O1)**: `content/i18n/en/legal/`이 아예 없음 -> 1.7, 알림 폼 켜기, 환불 요약, Dodo 신청(11.1/O4)이 전부 이 뒤야.
2. **Dodo 테스트 계정·비밀값(O3)**: 3.9 실측과 3.1의 "아직 모르는 것" 5개가 이 뒤야.
3. **6.10 합격 기준 미충족**: 두 번째 파일럿 첫 시도 통과 2/5(기준 90%), 예측 위반 4건(기준 0), 비용 비율은 한국어 기준값이 없어 계산 불가.
4. 지원 이메일(O2), 원어민 검수(O7), 영어 계정(O11) 등 사장님 몫.

## 3. 과제별 표

상태: DONE / OWNER-ONLY / DOABLE-NOW. "줄"은 계획서 줄번호.

### 소유자 과제

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| O1 알림 동의 문구, 법무 초안 승인 | 76 | OWNER-ONLY | 초안 `docs/i18n/review/en-legal-2026-12-07.md`(713줄) 있음. `content/i18n/en/legal/` 없음(승인 전이라 정상) | 알림 문구 먼저, 그다음 약관·개인정보·환불 초안 읽고 승인 |
| O2 지원 이메일 | 77 | OWNER-ONLY | `apps/web/app/(intl)/en/contact/page.tsx:21` 주석 "No support address of its own until the owner…" | 주소 결정 -> 알려주면 반영 |
| O3 Dodo 테스트 계정, 비밀값 6개 | 78 | OWNER-ONLY | `docs/ops/dodo-api-notes.md:54-62`의 미확인 5개가 이 뒤. 런북 13절에 비밀값 이름·절차 | 사장님이 계정 생성, `wrangler secret put`(값은 채팅에 쓰지 말 것). `STARLOG_INTL_PAY`는 2.10·2.11·2.15 배포 확인 뒤(코드는 셋 다 있음) |
| O4 Dodo 라이브 신청 | 79 | OWNER-ONLY | 11.1 체크리스트 문서 없음 | 11.1 + O1 뒤 |
| O5 토스 해외 문의 | 80 | OWNER-ONLY | `docs/ops/2026-12-07-payment-provider-inquiries.md` 초안만 | 사장님이 발송 |
| O6 평가 표본·예산 승인 | 81 | OWNER-ONLY | 5회 실측 2번 완료(`content/eval/intl/runs/2026-12-14-173147`, `2026-12-15-005829`), 10건/상품 투영 $17.64 | 6.10 기준 충족 뒤 전량 실행 승인 |
| O7 원어민 검수(상품명·결제·환불 문구) | 82 | OWNER-ONLY | 판매 게이트. 검수 기록 없음 | 검수자 섭외 |
| O8 라이브 전환 | 83 | OWNER-ONLY | 런북 13절에 정리 SQL | O3~O7 뒤 |
| O9 세무 확인 | 84 | OWNER-ONLY | 기록 없음 | 세무사 1회 |
| O10 알림 메일 발송 방식, 보관(Q6, Q11) | 85 | OWNER-ONLY | 보관 30일/12개월은 기본값으로 구현(5dff914f) | 확정 |
| O11 영어 전용 SNS 계정 | 86 | OWNER-ONLY | 마케팅 문서 §5-1: 계정 없음 | 사장님이 직접 생성 |
| O12 운영 마이그레이션 사장님 OK | 87 | DONE | 사장님 컨텍스트: 0027~0031 운영 적용. 런북 13절 "0031 = owner OK + backup" | 새 마이그레이션이 생기면 그때 다시 |
| O13 설계 §14 남은 결정(Q6, Q8, Q10, Q11, Q12, Q14, Q15, Q16, Q17) | 88 | OWNER-ONLY | 설계 `:781-794` 전부 "추천 기본값" 상태 | 한 번에 답 받기(§6) |

### Stage 0

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 0.1 가격표, `formatMoney` | 94 | DONE | `3700108e`; `lib/intlPrice.ts`, `lib/pay/price.ts`, `lib/i18n/money.ts` + 테스트 | 없음 |
| 0.2 import 방향 테스트 | 98 | DONE | `3700108e`; `lib/i18n/koImports.test.ts`, `lib/i18n/testing/importWalk.ts` | 없음 |
| 0.3 영어 빌드 플래그 | 101 | DONE | `3700108e`; `lib/enFlags.ts`, `scripts/ops/deploy.sh:29-45` | 없음 |
| 0.4 서버 스위치 | 104 | DONE | `3700108e`; `lib/pay/mode.ts` | 없음 |
| 0.5 워커 크기 추정 | 107 | DONE | `6477cb3a`(700 KiB로 상향, 추정 근거 포함) | 없음 |
| 0.6 자체 한도 상향 | 109 | DONE | `scripts/worker-size-baseline.json` budget 1200, `77f61582`. 5127.65+1200 = 6327.65 KiB(요금제 한도 10240의 62%, 70% 상한 7168 안) | Stage 8~10 이후 실측은 6.14/11.3 |

### Stage 1

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 1.1 법무 초안 | 115 | DONE | `docs/i18n/review/en-legal-2026-12-07.md`(713줄) | 승인은 O1 |
| 1.2 마이그레이션 0027 | 117 | DONE | `apps/web/migrations/0027_launch_notify.sql`, `lib/notify/migrations.notify.int.test.ts` | 없음 |
| 1.3 알림 API, 해지 | 120 | DONE | `5dff914f`; `app/api/notify/route.ts`, `app/api/notify/unsubscribe/route.ts` | 없음 |
| 1.3b 해지 페이지 | 124 | DONE | `app/(intl)/en/notify/unsubscribe/page.tsx` + 테스트 | 없음 |
| 1.4 알림 보관 크론 | 127 | DONE | `lib/notify/retention.int.test.ts` | 없음 |
| 1.5 영어 메시지 파일 | 131 | DONE | `lib/i18n/messages/en/commerce.test.ts` | 없음 |
| 1.6 pricing, refund, contact 뼈대 | 134 | DONE | `app/(intl)/en/{pricing,refund,contact}/page.tsx`. 환불 요약은 1.7 전까지 안 그림(`pricing/page.tsx:58-59`) | 이메일(O2), 환불 요약(1.7) 대기 |
| 1.7 법무 본문 게시 | 138 | OWNER-ONLY | `content/i18n/en/legal/` 없음. `legal.en.test.tsx:72-78`이 아직 "본문 없음"을 강제 | O1 승인 뒤 JSON 넣고 테스트 뒤집기 |
| 1.8 Stage 1 게이트 | 140 | DONE | 기록된 출력은 없음. 목적(운영 적용·배포 전 점검)은 이미 지나감(0027 적용, 라이브 294adc32) | 최신 트리 재측정은 G1 |
| 1.9 운영 0027 적용 | 141 | DONE | 사장님 컨텍스트 | 없음 |

### Stage 2

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 2.1 특성 테스트 | 146 | DONE | `b0872e5a`; `app/api/pay/pay.characterisation.int.test.ts` 17개 | 없음 |
| 2.2~2.13 (과제 12개) | 149~191 | DONE | `87bf42d1`("tasks 2.2-2.13", 25파일 통과, characterisation 17/17, 재검토 APPROVE). 테스트 파일 존재 확인: `migrations.currency.int`, `migrations.events.int`, `currencyAudit.int`, `providers/toss.test`, `orders.intl.int`, `refundAmount.intl.int`, `localeSeparation.int`, `unbackedByLot.int`, `tossOnly.int`, `me.locale.int`, `orders.history.int` | 없음 |
| 2.14 Stage 2 게이트 | 195 | DONE | 기록된 출력 없음. 목적(운영 적용 전 확인)은 지나감(2.15 적용, 라이브 정상) | G1로 |
| 2.15 운영 0028~0030 적용 | 196 | DONE | 사장님 컨텍스트 | 없음 |

### Stage 3

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 3.1 도도 사실 확인 | 201 | DONE | `docs/ops/dodo-api-notes.md` F1~F21. §5.10 아홉 개 중 문서로 닫을 수 있는 건 전부 "확인(URL)". 실측이 필요한 5개가 `:54-62`에 남음 | 실측은 3.9 |
| 3.2 서명 검증 | 203 | DONE | `330cf80c`; `dodoSignature.test.ts` 9개 | 없음 |
| 3.3 도도 클라이언트 | 206 | DONE | `dodoClient.test.ts` 8개 | 없음 |
| 3.4 어댑터, 목업 | 209 | DONE | `dodo.ts`, `dodoMock.ts`, `dodo.test.ts` 16개 | 없음 |
| 3.5 결제창 세션 | 212 | DONE | `orders.intl.int` 12개 | 없음 |
| 3.6 주문 결제 반영 | 215 | DONE | `dodoOrders.int` 15개 | 없음 |
| 3.7 confirm, webhook | 218 | DONE | `dodo.int` 18개 | 없음 |
| 3.8 설정 점검 | 221 | DONE | `mode.test.ts` 29개 | 없음 |
| 3.9 운영 테스트 모드 걷기 | 224 | OWNER-ONLY | 커밋 메시지: "3.9 live test-mode measurement waits for the owner's Dodo test account" | O3 뒤, 사장님 기기로 |

### Stage 4

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 4.1~4.7 (과제 7개) | 228~246 | DONE | `f5baa630`(+`5075894e`, 0031). 테스트 존재: `registry.int`, `dodoRefunds.int`(25), `dodoRefundEvents.int`(6), `disputes.int`(14), `deletion.intl.int`(11), `maintenance.intl.int`(12), `disputeEvidence.int`(4). 재검토 APPROVE | 없음 |
| 4.8 런북 | 249 | DOABLE-NOW | 런북 13절 있음(`docs/runbook-payments.md:202-`). 과제의 Done(정리 SQL과 부분 환불 두 결과를 로컬 사본에서 걷고 출력 첨부)이 `f5baa630` 메시지에 없음 | 로컬 D1에서 걷고 기록 (S, §5-2) |

### Stage 5, 6a

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 5.1~5.3 (3개) | 254~260 | DONE | `b0872e5a`(재검토 10건 반영). `lib/api/inputsIntl.ts`, `lib/premium/inputsIntl.ts`, `lib/api/crisisIntl.ts`, `lib/sajuForm.intl.test.ts` 존재 | 없음 |
| 6.1 규칙 목록 | 268 | DONE | `docs/ops/en-validator-parity.md`(한국어 210규칙: 136 이식, 63 해당없음, 11 후속), `ea0cd56e` | 없음 |
| 6.2 코어, 스타일 | 270 | DONE | `lib/ai/prompts/intl/{style,core,lengths}.ts` | 없음 |
| 6.3 검증기 | 273 | DONE | `validateIntl.ts`, `validateSajuIntl.ts`, `validatePremiumIntl.ts`, `schemasIntl.ts`, `validatorParity.test.ts`, 회귀 코퍼스 1655문장(`5a9c4853`). 한계는 6.10 | 정밀도 개선은 다른 에이전트 라운드 |
| 6.4 타로, 사주 | 276 | DONE | `generateIntl.ts`, `mockIntl.ts`(`6ed2735b`) | 없음 |
| 6.5 신년 | 279 | DONE | `prompts/intl/newyear.ts`, `newyearIntl.test.ts` | 없음 |
| 6.6 궁합 | 282 | DONE | `prompts/intl/match.ts`, `matchIntl.test.ts` | 없음 |
| 6.7 딥타로, 후속 | 285 | DONE | `deepTarot.ts`, `followup.ts`, `generatePremiumIntl.ts` | 없음 |
| 6.8 골든 입력 | 288 | DONE | `content/eval/intl/golden.en.json`(26개), `goldenIntl.test.ts` | 없음 |

(6.1~6.8은 과제 8개. 계획에 없던 추가분: 의미 판정기 `83d5a67a`.)

### Stage 6b

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 6.9 풀이 언어별 저장 | 294 | DONE | `d38bc241`; `store.locale.int.test.ts` | 없음 |
| 6.10 평가와 비용 게이트 | 297 | DOABLE-NOW (진행 중, 다른 에이전트) | 러너 `294adc32`(`pnpm ai:eval:intl`), 가드 `intlSmoke.guard.test.ts`. 파일럿 2(`d73d2cb5`, `content/eval/intl/runs/2026-12-15-005829/summary.md`): 비용 $1.0021(상한 $2.5), **첫 시도 통과 2/5**(saju, tarot-deep), 실패 3건에 예측 규칙 위반 4건(tarot 1, match 2, newyear 1)과 날짜 규칙 | `lib/ai/`는 안 건드림. 기준 상태는 §4. 충족 뒤 O6 |
| 6.11 타로·사주 라우트 | 300 | DONE | `d38bc241`; `reading.intl.int.test.ts`(tarot, saju) | 없음 |
| 6.12a 프리미엄 티저 | 303 | DONE | `premium.teaser.intl.int.test.ts` | 없음 |
| 6.12b 프리미엄 본편 | 306 | DONE | `premium.reading.intl.int.test.ts` | 없음 |
| 6.12c 프리미엄 로트 | 309 | DONE | `premium.lots.intl.int.test.ts` | 없음 |
| 6.13 후속 질문 | 312 | DONE | `followup.intl.int.test.ts` | 없음 |
| 6.14 크기, 방향 점검 | 315 | DOABLE-NOW | 마지막 기록된 측정은 `d38bc241`의 5924.9 KiB(Stage 8~10 이전). 이후 측정 기록 없음 | G1 (§5-1) |

### Stage 7~10

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 7.1 체크아웃 | 319 | DONE | `d38bc241`; `EnCheckoutView.test.tsx`, `app/api/pay/intl/status.int.test.ts` | 없음 |
| 7.2 success, fail | 322 | DONE | `EnPaySuccess.test.tsx`(이메일 쿼리 제거 테스트 `:95`) | 없음 |
| 7.3 목업 페이지 | 325 | DONE | `app/(intl)/en/pay/mock/page.tsx` + 테스트 | 없음 |
| 7.4 주문 내역 | 328 | DONE | `app/(intl)/en/me/EnOrderHistory.tsx` + 테스트 | 없음 |
| 7.5 범위 | 331 | DONE | `d38bc241`, `scope.test.ts` | 없음 |
| 7.6 영어 탈퇴 화면 | 333 | DONE | `EnDeleteNotice.tsx`(금액을 주문의 `currencyCode`로 `formatMoney`: 10.1 노트의 USD 고정 문제 이미 해소), `EnAccountView.delete.test.tsx` | 없음 |
| 8.1 견본 | 339 | DONE | `content/i18n/en/samples.json`, `lib/i18n/samples.en.test.ts` | 견본 원어민 검수는 O7과 나란히 |
| 8.2 타로 흐름 | 342 | DONE | `4c5113af`; `app/(intl)/en/tarot/{new,draw,result}` | 없음 |
| 8.3 챕터, 사주 | 345 | DONE | `app/(intl)/en/chapter/[id]` + 테스트 | 없음 |
| 8.4 프리미엄 챕터 | 348 | DONE | `chapter/premium.en.test.tsx` | 없음 |
| 8.5 프리미엄 랜딩, 입력 | 351 | DONE | `premium/{newyear-2027,match,deep-tarot}`, `copyBans.en.test.tsx` | 없음 |
| 8.6 잠금 5곳 | 354 | DONE | `components/pay/EnLock.tsx` + 테스트; 커밋 메시지: chart/grade/now/birth-card/home | 없음 |
| 8.7 범위, catch-all | 357 | DONE | `4c5113af` | 없음 |
| 9.1 심사 로그인 | 362 | DONE | `c5bfd3e8`; `app/(intl)/en/login/review/`, `review.en.test.tsx` | 심사 비밀값은 O3/O4 때 사장님 |
| 9.2 분석 | 365 | DONE | `lib/analytics.en.ts` + 테스트 | 없음 |
| 10.1 토스 대안(원화) | 371 | DONE | `c5bfd3e8` | 라이브는 O5, O9 대기 |

### Stage 11, C

| 항목 | 줄 | 상태 | 증거 | 다음 행동 |
|---|---|---|---|---|
| 11.1 Dodo 신청 체크리스트 | 379 | DOABLE-NOW (부분) | 채워진 체크리스트 문서 없음. 예측어 검색은 이번에 JSON만 해봄: `apps/web/lib/i18n/messages/en`, `content/i18n/en`에서 `you will / will happen / is going to / guarantee / destined / certain to / predict / forecast / prophec / fortune`에 걸린 건 3건뿐 — `messages/en/grade.json:16` "doesn't decide … what will happen next"(부정문), `content/i18n/en/drafts/grade.json:6`(같은 문장 초안), `content/i18n/en/birthCards.json:92` "wheel-of-fortune"(카드 이름). 건강·결과 주장 전수와 `.tsx` 하드코딩 문자열은 안 봄 | §5-3 |
| 11.2 영어 판매 e2e | 380 | DONE | `4051a456`; `apps/web/e2e/en-commerce.spec.ts`(751줄), `gate3-lite.sh` 세 번째 모드. 사장님 컨텍스트: 12-14 dev e2e 통과 | 없음 |
| 11.3 게이트 | 381 | DOABLE-NOW | `ko-html-diff` 228, `check-client-bundle`, `check-worker-size`, `check-worker-env`, `I18N_GATE=en i18n:status`: Stage 4 이후 커밋에 결과 기록 없음(`c5bfd3e8`만 "한국어 CSS 청크 동일, 3쪽 측정") | G1 (§5-1). i18n status는 O7 때문에 실패가 정상일 수 있음 |
| 11.4 운영 스키마 점검 | 382 | DOABLE-NOW | 보류 마이그레이션 없음은 사장님 컨텍스트로 충족. 기록 없는 두 개: ① 운영 `PRAGMA table_info(readings)`에 `locale` ② `/en/pay/success`의 `email` 쿼리가 Cloudflare Web Analytics에 잡히는지(CSP가 `static.cloudflareinsights.com`을 허용: `next.config.ts:25`) | §5-4 |
| 11.5 모두 끈 채 배포, 푸시 | 383 | DONE | 라이브 294adc32 영어 플래그 꺼짐, `origin/feat/en-routes` = HEAD. 마케팅 문서 §1: `/en/pricing` 404 | 라이브 읽기 전용 확인(결제 페이지 버튼 없음)은 G1에 같이 |
| 11.6 판매 켜기 | 384 | OWNER-ONLY | O8 | 사장님 |
| 11.7 출시 후 보고 | 385 | OWNER-ONLY | 판매 시작 후 과제(11.6에 막힘) | 판매 후 에이전트가 수치 보고, 알림 목록은 사장님께 전달(Q11) |
| C.1 사전 홍보 초안 | 410 | DONE | `docs/marketing/en-prelaunch-2026-12.md`(`87ea62f3`), 12-14 수정본·카드 78장 사람 0장 확인(`d87e94ed`, `fc449cf9`), 영상 5개 `D:/Money/apps/saju-tarot-marketing/2026-12-en/` | 없음 |
| C.2 게시 | 411 | OWNER-ONLY | O11 + 글마다 사장님 OK | 사장님 |
| C.3 반응 읽기 | 412 | OWNER-ONLY | 알림 폼이 라이브에서 꺼져 있어 모이는 게 0(마케팅 문서 §5-2) | O1 -> 폼 켜기 -> 주간 보고 |

### 게이트 / 배포 체크리스트 (계획 389~400)

| 줄 | 항목 | 상태 | 증거 |
|---|---|---|---|
| 389 | 한국어 HTML 228 변경 0, 특성 테스트 | DOABLE-NOW | 최신 트리 기록 없음 (G1) |
| 390 | koImports, enLinks, scope, LangSwitch, localeSeparation, unbackedByLot, tossOnly | DOABLE-NOW | `f5baa630` 시점 통과 기록만. 이후 변경 많음(G1) |
| 391 | 워커 크기 <= 7168 KiB, 클라이언트 번들 | DOABLE-NOW | 마지막 측정 5924.9 KiB(`d38bc241`) (G1) |
| 392 | 운영 보류 마이그레이션 없음 | DONE | 사장님 컨텍스트 |
| 393 | `STARLOG_INTL_PAY` 꺼짐, 커밋에 판매 값 없음 | DONE | 라이브 판매 플래그 꺼짐(사장님 컨텍스트) |
| 394 | 법무 본문은 O1 뒤에만, 알림 폼은 문구 승인 뒤에만 | DONE | `content/i18n/en/legal/` 없음, 폼 꺼짐 |
| 395 | Dodo 상품 ID 6개, 웹훅 등록, 변조 재전송 401 | OWNER-ONLY | O3 |
| 396 | 테스트 주문 정리, `sending`/`needs_review` 행 없음 | OWNER-ONLY | O8(런북 13절 SQL) |
| 397 | 사장님 실결제·환불 1건 | OWNER-ONLY | O8 |
| 398 | 판매 빌드에 `NEXT_PUBLIC_SAJU_ABROAD=1` | OWNER-ONLY | 코드는 있음(`deploy.sh:43-45`). 11.6 배포 로그에서 확인할 몫 |
| 399 | 영어 noindex 유지 | DONE | 마케팅 문서 §1: 4개 경로 noindex 확인 |
| 400 | 브랜치 푸시 | DONE | origin = HEAD (`d73d2cb5`) |

## 4. 6.10 합격 기준 현재 상태 (계획 297)

| 기준 | 상태 | 근거 |
|---|---|---|
| 첫 시도 검증기 통과 >= 90% | 미충족 | 파일럿 2: 5개 중 2개(40%). 파일럿 1은 `fc449cf9`에 저장, 이후 `ecdcce5b`가 오탐 수정 |
| 예측 위반 0건 (규칙 + 사람이 모든 출력 읽기) | 미충족 | 파일럿 2에서 규칙이 잡은 NP-01/02 4건. 사람이 전부 읽은 기록 아직 없음 |
| 영어 중앙값 비용 <= 한국어 x 1.3 | 계산 불가 | `summary.md`에 한국어 기준 열이 없음. 영어 실측(1호출): tarot $0.12, saju $0.29, tarot-deep $0.24, match $0.17, newyear $0.17 |
| 재시도 포함 100% | 측정 안 됨 | 파일럿은 재시도를 껐음("no validation retry") |

## 5. DOABLE-NOW 순위 (사장님 없이, 돈·외부 게시 없이 에이전트가 할 수 있는 것)

`lib/ai/`는 제외(다른 에이전트). 아래는 전부 제안이고 실행한 건 없어.

1. **G1 게이트 재측정 (6.14 + 11.3 + 체크리스트 389~391)** — 작업량 S, 기계 시간 큼. 기본 빌드와 `LOCALES_PREVIEW=en` 빌드로 `node scripts/i18n/ko-html-diff.mjs`(228쪽 0), `node scripts/check-client-bundle.mjs`, `node scripts/check-worker-size.mjs`(한도 7168 KiB, 자체 상한 6327.65), `node scripts/check-worker-env.mjs`, typecheck, `I18N_GATE=en pnpm i18n:status`. 바꿀 파일: 없음(결과는 이 문서에 추기). 크기가 넘으면 `scripts/worker-size-baseline.json`을 올리지 말고 사장님께 묻기(계획 0.6/6.14 규칙). 메모리가 빠듯하고 다른 에이전트가 테스트 중이라 그쪽이 끝난 뒤에 해야 해.
2. **4.8 걷기 기록** — S. 로컬 D1에 시드 행(`dodo_test` 주문, 부분 환불 `needs_review` 행)을 넣고 런북 13절의 정리 SQL 3개와 부분 환불 두 결과(유지/회수)를 실행, 출력을 기록. 바꿀 파일: `docs/runbook-payments.md`(SQL 오타가 나올 때만), 기록은 이 인수인계 문서. 코드 변경 없음.
3. **11.1 체크리스트 문서** — S. 설계 §9.2 열 줄을 항목 | 증거 주소/화면 | 상태 표로. 지금 채울 칸(예측어 검색, 견본 공개, "Entertainment and self-reflection" 고지 위치, 도메인)과 O1·O2에 막힌 칸(약관·개인정보·환불 공개, 지원 이메일)을 분리. 새 파일: `docs/ops/dodo-application-checklist.md`(이름은 제안). 완전하려면 `apps/web/lib/i18n/messages/en/*.json`, `content/i18n/en/**/*.json`에 더해 `apps/web/app/(intl)/en/**/*.tsx`의 하드코딩 문자열까지 검색해야 해.
4. **11.4 운영 읽기 전용 점검** — S~M. ① `wrangler d1 execute starlog --remote --command "PRAGMA table_info(readings)"`로 `locale` 확인(읽기만). ② 쿼리 제거(`app/(intl)/en/pay/success/EnPaySuccess.tsx`)가 Web Analytics 비콘보다 먼저인지 코드로 확인(비콘 허용은 `next.config.ts:25`). 비콘이 먼저 읽는다면 서버에서 쿼리를 지우는 처리가 필요한데 `apps/web/middleware.ts`가 없어 새 파일이 되고 한국어 라우팅에 영향 가능하니 사장님께 먼저 물을 것. Cloudflare 대시보드에서 실제로 잡히는지는 사장님 몫.
5. **3.9 준비물 (계획 밖 추가)** — S. O3 이후 사장님이 따라 할 한 장 목록: 계획 3.9의 확인 8개 + `dodo-api-notes.md:54-62`의 미확인 5개를 한 표에, 칸마다 "눈으로 볼 것"(`total_amount = 399`, `currency = USD`, `payments.mode = dodo_test`, 무료 일일 상한 카운터 전후)과 읽을 SQL. 새 파일: `docs/ops/dodo-test-walk.md`(제안). 비밀값·구매자 이메일은 적지 않기.
6. **한국어 비용 기준값 (계획 밖 추가, 6.10 기준 3번에 필요)** — S~M. 한국어 상품별 중앙값 호출 비용을 기존 자료(`content/eval/`, 운영 사용 로그, `lib/ai`는 읽기만)에서 뽑아 영어 실측과 같은 표로. 자료가 없으면 "한국어 5회 실측 필요(돈 듦, 사장님 승인)"로 보고만. 새 문서 하나(예: `docs/ops/en-cost-baseline.md`). 다른 에이전트의 6.10 라운드와 겹칠 수 있으니 시작 전에 조율.
7. **계획서 체크박스 갱신 (정리)** — S. 이 문서의 DONE 82개를 근거로 `docs/superpowers/plans/2026-12-07-starlog-english-paid.md`의 `[ ]`를 켜기. 이번엔 수정 금지라 안 했어.

## 6. 사장님께 한 번에 묻기 (O13 + 막힌 것)

- 가장 많이 풀리는 순서: (1) O1 알림 문구 승인 -> 알림 폼 켜기(지금은 모이는 사람이 0) -> (2) O2 지원 이메일 -> (3) O1 나머지 법무 승인 -> 1.7 게시, 11.1 완성, O4 신청 -> (4) O3 Dodo 테스트 계정(3.9와 미확인 5개 해소) -> (5) O7 원어민 검수 섭외 -> (6) O11 영어 계정 -> C.2 게시.
- 레딧 규칙 원문은 이번에도 못 읽었어(로그인 벽). R1(12/18) 전에 사장님이 사이드바 확인(마케팅 문서 §5-5).
- Mirr 예약 게시는 요금제를 올려야 도구가 열려(선택).
- Q6(보관 기간), Q11(알림 메일 발송), Q12(Dodo 사업 설명 문구), Q14(세무), Q15(분쟁 계정 주문 차단)는 코드가 이미 "추천 기본값"으로 구현돼 있어서, 답이 다르면 다시 고칠 과제가 생겨(설계 `:785-794`).

## 7. 확인 못 한 것

- 운영 D1 상태(0027~0031 적용, `readings.locale`)와 라이브 응답은 이번에 직접 안 봤어. 사장님 컨텍스트와 마케팅 문서 §1(12-14 확인)에 의존.
- dev e2e 12-14 통과도 직접 안 돌렸어.
- 테스트 파일은 **존재만** 확인했고 통과는 안 돌렸어(통과 개수는 각 커밋 메시지에 적힌 값).
- 검증기·프롬프트 품질, 영어 문구 품질은 평가 안 했어.

## 8. 갱신 (2026-12-17)

위 1~7절은 12-15 감사 그대로 두고, 이후 바뀐 것만 적어. 근거 없이 적은 칸은 없고, 확인 못 한 건 "확인 못 함"으로 남겼어.

| 5절 항목 | 지금 상태 | 근거 |
|---|---|---|
| 1. G1 게이트 재측정 | 게이트 3종(한국어, 영어 주소, 영어 상거래) 통과 후 `9d5fca03` 배포. 이번 커밋도 같은 3종을 다시 돌림 | `C:/starlog-ops/log`, `log2`, `log3`의 `gate3` |
| 2. 4.8 걷기 기록 | 완료. 메모리 SQLite에서 돌렸고 wrangler 로컬 D1은 아님 | `docs/ops/runbook-4.8-walk-2026-12-17.md`, 같은 이름 `.py`·`.out.txt` |
| 3. 11.1 체크리스트 문서 | 문서 있음. 법무·지원 메일 칸은 O1·O2에 막혀 있음 | `docs/ops/dodo-application-checklist.md` (`7f2a854d`) |
| 4. 11.4 운영 읽기 전용 점검 | ① 운영 D1 `readings`에 `locale` 열 있음, 마지막 마이그레이션 0031 ② 결제 성공 화면은 `useLayoutEffect`로 그리기 전에 쿼리를 지움. 12-17 curl 기준 영어 `/pay/success?orderId=x`·영어 홈·한국어 홈 HTML에 Cloudflare 비콘이 없음(비콘이 켜지면 순서를 다시 볼 것) | `wrangler d1 execute starlog --remote` 읽기 전용 2회(PRAGMA, d1_migrations), `app/(intl)/en/pay/success/EnPaySuccess.tsx:76-78` |
| 5. 3.9 준비물 | 문서 있음 | `docs/ops/dodo-test-walk.md` |
| 6. 한국어 비용 기준값 | 문서 있음 | `docs/ops/en-cost-baseline.md` |
| 7. 계획서 체크박스 | 일부 갱신(4.8 켬). 1.8·2.14는 사장님 확인 대기 | 계획서 4.8 줄 |

6.10 합격 기준(4절):
- 첫 시도 파일럿 `content/eval/intl/runs/2026-12-17-031922`에서 나온 지적 5건은 독립 검토에서 전부 오탐으로 판정됐어.
- 검사기는 16번 고쳤고(17차 검토 APPROVE, `d9140769`), 검토 이력은 같은 폴더 `summary.md`에 있어.
- 저장된 첫 초안을 다시 검사하면 5개 중 5개 통과야. 다만 이건 오프라인 재검사라, 새 표본으로 잰 90% 기준은 아직 측정 안 했어(돈 드는 실행이라 보류).

영어 주소 DNS·라우트: 끝남. 12-17 `https://starlog.studioyeolmae.com/api/version` → `{"build":"d9140769aacb"}`, 한국어 주소 `/en` → 영어 주소로 307(배포 로그 `deploy-d914.out`). 남은 사장님 몫은 아래 "공개 전 할 일"과 6절(구글 로그인 주소 등록, 서치 콘솔, 애드센스, Turnstile)이야.

판매 상태: 영어 결제는 사장님 전용(Toss)이고 손님에게는 닫혀 있어(`/api/pay/intl/status` → `{"open":false}`, 12-17 배포 후 확인).

영어 주소를 손님에게 공개하기 전에 할 일 (12-17 독립 검토. 지금은 noindex 미리보기에 판매 꺼짐이라 막는 문제는 아니야):
- 영어 주소의 `/llms-full.txt`, `/rss.xml`이 한국어 파일로 떨어짐(`lib/hostRoutes.ts`, 점 있는 경로는 영어로 다시 쓰지 않음).
- `/`, `/pricing`, `/tarot/new`에 canonical이 없음.
- 영어 `/tarot`, `/saju`가 404(`next.config.ts:97-98`).
- 공개 모드로 배포하는 경로가 아직 없음(`scripts/ops/deploy.sh:29,64`).
- 한국어 쪽 hreflang 짝이 없음.
- 동의 저장이 출처(origin)별로 따로 됨.
- 영어 미리보기 이미지(og)가 한국어 카드임. 영어 카드를 만들어야 함(사장님 그림 사용 여부 확인 필요).
- 루트 도메인 `studioyeolmae.com/ads.txt`가 404. 영어 광고를 켜기 전에 필요하고, 루트 도메인은 사장님만 손댐.
- 작성자 영문 표기는 사장님이 정할 일.
- 예전 `/en/...` 주소는 307을 두 번 거침. 공개 때 308 한 번으로 바꿀 것.
- 해외 출생지: 말레이시아 3곳(George Town, Johor Bahru, Ipoh → Kuala_Lumpur 이력)과 Kota Kinabalu(→ Kuching)도 다른 도시의 시간대 이력을 씀. 말레이반도는 연방 표준시를 함께 써서 차이가 없을 가능성이 크지만 확인은 안 했어(US-007 범위 밖).
- 영어 검사기의 원래 구멍(12-17 5차 검토에서 발견, 파일럿 전부터 있던 것)은 고쳤어. "The chance of meeting someone will grow."처럼 chance가 주어 자체인 문장을 "Chances are …"의 끊김 단어로 읽어서 주어가 비고, 미래 예측이 통과했어. 이제 `subjectOf`가 한정사+chance(s)/odds를 주어로 잡아. of/for 구가 독자 본인의 차분함·쉼·시간 단어(INNER_OBJ와 night·weekend·pace: a calmer evening, some rest, a good night's sleep, a quiet weekend)로 끝날 때만 예전처럼 마음 상태로 두고, 나머지(good news, a reply, a second date, the deal, a fresh start, a big day, a special evening …)는 전부 세상일로 봐(6~9차 검토). chance만 주어일 때는 "Your chance will feel bigger than it is"처럼 크기 비교 뒤에 "than it is"가 붙거나, 일반 한정사나 your chance(단수) + feel + easier/lighter 류 뒤에 "at first / with practice"가 붙거나(14차: your chances는 앞일의 가능성이라 예측), "Every chance will feel a little easier"처럼 일반 한정사+feel+easier/lighter 류일 때만 허용해. 날짜가 있으면 안 돼(10·12·13차 검토 HIGH: "Your chances will look better after the interview", "Your chances will look bigger.", "… bigger than they were / with time"는 잡아야 함). "more/less"는 manageable·scary 같은 마음 상태 형용사 앞에서만 허용해(11차 HIGH: "more promising"은 예측). 소유격("your ex's chances")도 주어로 봐. 복수형은 every/each/some chances만 일반 주어로 봐(15차: "the chances"는 확률). 꼭 잡을 문장 59개와 그대로 둘 문장 31개를 테스트로 남겼어(5~16차 검토). 검토자가 함께 낸 "The odds of getting back together will rise."는 전체 검사에서 이미 KV-01(하드)로 잡혀. 현재형 "The chance of meeting someone grows."는 날짜도 will도 없는 일반 문장이라 그대로 둬.
