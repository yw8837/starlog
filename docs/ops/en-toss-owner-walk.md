# 영어판 원화(토스) 결제: 사장님 1건 직접 걸어 보기 (2026-12-17)

사장님 결정(12-16 밤): 글로벌판 결제는 "사장님만 먼저 열기". 달러 결제(Dodo)는 운영 비밀값 4개(`DODO_PAYMENTS_API_KEY`, `DODO_PAYMENTS_WEBHOOK_KEY`, `DODO_PRODUCT_IDS`, `DODO_ENV`)가 아직 없어서, 지금 있는 토스 키로 원화 결제를 먼저 연다. 누구나 사는 건 아니고 사장님 확인(또는 검토 계정)만 살 수 있다.

## 켜진 상태 (배포 뒤)
- 빌드: `LOCALES_PREVIEW=en EN_HOST=starlog.studioyeolmae.com EN_COMMERCE_PAGES=1 EN_SALES=1 INTL_PROVIDER=toss` (`scripts/ops/deploy.sh`; `LOCALES_PREVIEW=en`이 없으면 `:44`·`:64`에서 멈춤).
- 워커 비밀값: `STARLOG_INTL_PROVIDER=toss`(빌드와 같아야 함, 다르면 판매가 닫힘: `lib/pay/mode.ts` intlSalesOpen), `STARLOG_INTL_PAY=owner`(비면 아무도 못 삼, `owner`면 사장님 확인과 검토 계정만, `on`이면 누구나, 단 운영에서는 토스 키가 live일 때만: `lib/pay/mode.ts` intlSalesOpen 마지막 줄, `app/api/pay/intl/status.int.test.ts:67-91`).
- 가격은 한국어판과 같은 원화(`lib/pay/price.ts:28`). 제일 싼 건 타로 전체 풀이 2,900원(`lib/config.ts:51`).

## 사장님이 할 일 (5분)
1. `https://starlog.studioyeolmae.com/login/review`를 연다. 검토 계정 ID와 비밀번호는 사장님이 워커 비밀값에 넣은 그 값이다(채팅에 쓰지 말 것). 구글 로그인은 새 주소의 콜백(`https://starlog.studioyeolmae.com/api/auth/google/callback`)을 구글 콘솔에 등록하기 전엔 안 된다(`lib/account/google.ts:59-62`). 검토 계정은 등록 없이 된다.
2. 타로를 한 번 뽑고 잠긴 풀이에서 구매 버튼, 또는 `https://starlog.studioyeolmae.com/pricing`에서 타로 전체 풀이를 고른다.
3. 결제 화면에서 약관·환불 안내를 보고 사장님 카드로 결제한다.
4. 결제가 끝나면 풀이가 열리는지 본다. 그리고 "결제했어"라고만 알려 준다.

## 내가 할 일 (읽기만)
결제 뒤 운영 D1에서 읽기만 한다(쓰기 없음):
```sql
SELECT id, product_id, amount_krw, currency_code, provider, market, locale, status, created_at
FROM orders WHERE market = 'intl' ORDER BY created_at DESC LIMIT 3;
```
볼 것: `amount_krw = 2900`, `currency_code = 'KRW'`, `provider = 'toss'`, `market = 'intl'`, `locale = 'en'`, `status = 'paid'`.

## 환불
테스트 결제는 영어 내 정보(`https://starlog.studioyeolmae.com/me`, 주문 내역의 환불: `app/(intl)/en/me/EnOrderHistory.tsx:99`), 또는 토스 상점관리자에서 사장님이 취소한다. 나는 결제·환불 버튼을 누르지 않는다.

## 아직 안 된 것
- 해외 카드가 토스에서 승인되는지 모른다. 사장님 국내 카드 1건은 흐름 확인일 뿐이다.
- 영어 약관·개인정보·환불 문구는 사장님 승인 전(O1). 모두에게 열기(`STARLOG_INTL_PAY=on`) 전에 필요하다.
- 달러 결제: Dodo 승인 + 비밀값 4개(사장님) → `INTL_PROVIDER=dodo`로 다시 배포하고 `docs/ops/dodo-test-walk.md`대로 테스트 모드부터.
