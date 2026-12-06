# 해외 결제사 사전 문의 글 (2026-12-07)

사장님이 직접 보내는 글이야. 대괄호 `[ ]` 안은 보내기 전에 채워 줘. 답장을 받으면 원문을 그대로 알려 주면 설계에 반영할게.

보내기 전에 확인할 것:

- 영어 사이트 주소 `https://starlog.yeolmaeapps.kr/en` 이 열리는지
- 사업자 정보(상호, 대표자, 사업자등록번호)는 사장님이 직접 적기
- 비밀번호, API 키, 신분증 사진은 메일에 넣지 않기

---

## 1. 도도페이먼츠 (영어로 보냄)

- 받는 곳: `support@dodopayments.com` (도도 문서가 안내하는 지원 주소)
- 목적: 계정을 만들기 전에 우리 상품이 심사를 통과할 수 있는지, 한국으로 지급되는지 글로 답을 받아 두기
- 근거: 도도 문서의 가맹점 수락 기준에서 "Spiritual & Astrology services"는 심사 대상이고 조건이 "Entertainment only; no claims or predictions"야. 거절되면 이의신청은 한 번뿐이라 먼저 물어보는 거야.

```text
Subject: Pre-application question: AI tarot and Four Pillars readings (entertainment), seller based in South Korea

Hello,

Before I apply, I would like to check whether my product fits your merchant acceptance policy.

Who I am
- A registered business in the Republic of Korea: [상호 영문], owner [대표자 영문 이름].
- Website (live, English): https://starlog.yeolmaeapps.kr/en

What I sell
- A web app that gives written tarot readings and Korean Four Pillars (saju) readings.
- Each reading is digital content generated automatically by software right after purchase and shown in the buyer's account. There are no human advisors, no calls or chat with a person, no prayers, rituals or spiritual services.
- One-time purchases only, USD 3.99 to 19.99. No subscription and no auto-renewal.
- The readings are for entertainment and self-reflection. The site says so, and the readings make no predictions, guarantees or claims about outcomes, health, money or legal matters. Readings carry no scores or promises.
- Free features (a single tarot card, a birth card, a saju chart) work without payment, so reviewers can try the product.

Policies on the site
- Terms, privacy policy, refund policy and pricing are public in Korean today; the English versions will be live before I apply. Refund: full refund within 7 days if the reading has not been opened, and a refund if generation fails.
- A monitored support email is listed on the site.

My questions
1. Is this product acceptable under "Spiritual & Astrology services — Entertainment only; no claims or predictions"? Is there anything in the description above that would lead to a rejection?
2. Can a business registered in the Republic of Korea be the account holder, and are payouts sent to a Korean bank account? In which currency, with what payout fee and minimum? (Your pricing page and your payout documentation show different payout fees.)
3. Do you act as the merchant of record for these sales, handling VAT/GST/sales tax in the buyer's country?
4. Should a Korean sole proprietor apply as an individual or as a registered business, and which documents are needed?
5. Is a rolling reserve or a payout hold applied to new accounts in this category?
6. Which payment methods would my buyers in Singapore, Malaysia, the Philippines, the US, the UK and Australia see at checkout?

Thank you. I can provide a test login for the paid flow if that helps your review.

[이름]
[연락 이메일]
```

---

## 2. 토스페이먼츠 (한국어로 보냄)

- 받는 곳: 토스페이먼츠 고객센터 1544-7772 또는 상점관리자 문의 (계약 담당자가 있으면 담당자에게)
- 목적: 이미 계약한 상점에 해외 카드와 페이팔을 붙일 수 있는지, 운세 업종도 되는지 확인하기
- 근거: 설계 문서 `docs/superpowers/specs/2026-10-02-starlog-p6-languages-design.md` 434행에 해외 카드는 별도 계약(등록 2영업일 + 카드사 승인 10~14일), 페이팔은 2~3영업일로 적혀 있어. 운세 업종의 해외 결제 허용 여부는 아직 확인 못 했어.

```text
제목: 해외 카드·페이팔 결제 추가 문의 (운세 콘텐츠, 기존 가맹점)

안녕하세요. 토스페이먼츠 가맹점 [상호] (사업자등록번호 [번호], 상점 아이디 [MID])입니다.

저희는 타로·사주 풀이를 자동으로 생성해 제공하는 웹 서비스(https://starlog.yeolmaeapps.kr)를 운영하고 있고,
영어판(https://starlog.yeolmaeapps.kr/en)으로 해외 고객에게 판매하려고 합니다.
상품은 건별 결제 디지털 콘텐츠(상담원 없음, 구독·자동결제 없음)이고 가격은 건당 약 4~20달러 수준입니다.

아래 내용을 확인 부탁드립니다.

1. 저희 업종(운세·사주·타로 콘텐츠)으로 해외 발급 카드(VISA, Master, JCB, UnionPay 등) 결제 계약이 가능한가요?
2. 같은 업종으로 페이팔 결제 추가가 가능한가요? 페이팔 쪽 업종 제한에 걸리는지도 알고 싶습니다.
3. 가능하다면 필요한 서류, 심사 절차, 예상 기간을 알려 주세요.
4. 수수료(해외 카드, 페이팔 각각), 환전 수수료, 정산 통화와 정산 주기를 알려 주세요.
5. 결제 통화를 달러로 표시할 수 있나요, 아니면 원화로만 결제되나요?
6. 결제창을 영어로 띄울 수 있나요?
7. 해외 카드 결제의 환불과 차지백(분쟁)은 어떻게 처리되고, 가맹점이 해야 할 일은 무엇인가요?
8. 해외 고객에게 판매할 때 부가세 등 세금 처리에서 가맹점이 따로 챙겨야 할 것이 있나요?

감사합니다.
[이름] / [연락처]
```

---

## 답이 오면 정할 것

| 답 | 다음 행동 |
|---|---|
| 도도가 "가능"이라고 답함 | 도도를 1순위로 연동하고, 사장님이 계정 신청과 본인 확인을 진행 |
| 도도가 "불가" 또는 조건이 과함 | 토스 해외 결제를 1순위로 올리고 원화 결제로 연다 |
| 토스가 운세 업종 해외 결제 "불가" | 도도만으로 진행. 도도도 안 되면 다른 판매 대행사(PayPro Global, FastSpring)에 같은 글로 문의 |
| 둘 다 가능 | 달러 표시와 해외 세금 처리가 되는 도도를 기본으로 하고, 토스는 대안으로 유지 |
