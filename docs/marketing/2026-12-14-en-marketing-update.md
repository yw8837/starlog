# 스타로그 영어판 마케팅 업데이트 (2026-12-14)

> 12-09 플레이북(`2026-12-09-en-benchmark-and-playbook.md`) 위에 쌓는 문서야. 거기 달력·규칙은 그대로 두고, 오늘 새로 확인한 데이터와 첫 주 초안 수정본만 적었어.
> 출처는 URL을 달았고, 원문을 못 연 건 "확인 못 함", 내 판단은 "추정"이라고 붙였어.

---

## 0. 한 장 요약

- **새 데이터:** 인스타 바이럴 타로 릴스 800~900개 분석(Aubrium, 10/31·11/12)을 원문으로 읽었어. **얼굴 없는 릴스가 더 멀리 퍼졌어**(팔로워 대비 16배, 얼굴 나온 건 8배). 덱 소개·언박싱 릴스는 팔로워 1만 미만 계정에서 24배. 우리처럼 마스코트 그림만 쓰는 계정한테 유리한 숫자야(추정: Aubrium이 그림 캐릭터를 '얼굴 없음'으로 세는지는 원문에 없음).
- **우리가 탈 줄기 3개:** ① 덱 소개·넘기기(17배) ② 공감형 훅 "my tarot deck when…"(4%만 쓰는데 18배) ③ 자기성찰 메시지(최근 60일 비중 8%→16%, 가장 빨리 큼). 셋 다 예언 없이 만들 수 있어.
- **피하는 줄기:** "Will they come back?" 같은 연애 결과 예언형은 조회가 커도 우리 규칙상 못 써.
- **첫 주 초안 6개를 고쳤어** (2장). 다른 계열 AI(모노지피티의 GPT-6.3 Astra)한테 독립 검토를 맡기고, 받은 지적 13개 중 10개는 반영하고 3개는 이유를 달아 안 받았어.
- **막힌 것:** 영어 계정이 아직 없고, 출시 알림 신청 칸이 꺼져 있어서(실서비스 확인, 1장·5장) 지금은 사람이 와도 남는 게 없어. 사장님 결정 2개가 먼저야.

---

## 1. 오늘 쓴 도구와 결과

| 도구 | 한 일 | 결과 |
|---|---|---|
| 퍼플렉시티(앱 브라우저) | 커뮤니티 규칙·릴스 형식·12월 신규 앱 조사 | 규칙 원문은 못 찾음. 릴스 데이터와 신규 앱 목록을 받음. **요약에 오류 1개:** "63%가 얼굴을 보여 준다"만 적고, 얼굴 없는 쪽이 더 멀리 퍼졌다는 원문 내용은 빠져 있었음 |
| 원문 확인(jina 리더) | Aubrium 글 2개 끝까지 읽음 | 아래 3장 숫자는 전부 원문 기준 |
| 모노지피티(GPT-6.3 Astra) | 첫 주 초안 6개 독립 검토 | 지적 13개, 반영 10 / 미반영 3 (2장) |
| insane-search | 레딧 r/SideProject·r/alphaandbetausers·r/IMadeThis 규칙 | 세 곳 다 **로그인 화면으로 넘어감**. 규칙 원문 못 읽음 (도구는 성공으로 표시했지만 내용이 로그인 페이지) |
| 앱 브라우저 | Product Hunt 검색 | **봇 확인 화면** 때문에 못 들어감 (그 확인은 내가 대신 통과하면 안 되는 거라 멈춤) |
| 앱 브라우저 | 구글 플레이에서 경쟁 앱 LUNARCANA 검색 | 안 나옴 → "확인 못 함" |
| Mirr | 연결된 SNS 계정 조회(읽기만) | **무료 요금제라 MCP 도구가 막혀 있음.** 예약 게시를 쓰려면 사장님이 요금제를 올려야 함 (https://www.mirra.my/en/settings/plan). 안 써도 사장님이 직접 올리는 데 지장은 없음 |
| 실서비스 확인 | `/en`, `/en/now`, `/en/birth-card`, `/en/saju/new` | 4개 다 200, 검색 제외(noindex), 알림 신청 칸 없음. `/en/pricing`은 404(판매 꺼짐, 정상) |

---

## 2. 첫 주 초안 수정본 (검토 반영)

### 2-1. 검토 지적과 처리

| # | 지적 | 처리 | 이유 |
|---|---|---|---|
| 1 | T1이 자기소개로 시작해서 덱 차별점이 늦게 나옴 | 반영 | 덱 소개 17배 / 1만 미만 24배 |
| 2 | T1에 설명이 너무 많음 | 반영 (AI 공개는 유지, 뒤로) | AI 공개는 우리 필수 규칙 |
| 3 | T2를 질문형 훅으로 | 반영 | 질문형 14배 |
| 4 | T3 "Korea에서 다르게 느껴지는 점"은 근거 없는 일반화 | 반영 (삭제) | 12-09에도 사장님 확인 항목이었음. 사장님이 원하면 되살림 |
| 5 | T3를 질문형으로 시작 | 반영 | |
| 6 | T4를 질문형으로, 자기성찰 질문 붙이기 | 반영 | 자기성찰 8%→16% |
| 7 | T4에 "22면 The Fool" 예외 넣기 | 반영 | 사이트 규칙 확인함: `apps/web/lib/birthCard.ts:216` (`sum === 22 ? 0`) |
| 8 | V1 첫 화면을 공감형으로, 인스타 음악·느린 전환 | 반영 | 공감형 18배, 음악 18배 vs 자기 목소리 7배, 느린 속도 22배 |
| 9 | V2 결과를 자기성찰 질문으로 | 반영 | 예언 걱정도 줄어듦 |
| 10 | 모든 글에 해시태그 2~3개 | 반영 | 12-09 공통 규칙인데 T 초안에 빠져 있었음 |
| 11 | `/en/now` 같은 하위 주소를 기본 주소로 통일 | **미반영** | 우리 규칙은 "주소를 글자로 쓴다"이지 하위 주소 금지가 아님. 바로 그 화면으로 가는 게 전환에 나음(추정) |
| 12 | T1 "Paid readings will be written with AI help" → "use AI assistance" | **미반영** | 뜻이 같고, 12-09 공통 문구와 맞추는 게 나음 |
| 13 | 해시태그 `#TarotCards #TarotCommunity` | **미반영** | 12-09 해시태그 목록(`#tarot #pickacard`, `#bazi #fourpillars`, `#buildinpublic`)을 유지. 바꿀 근거 데이터 없음 |

### 2-2. 수정본 (영어는 올릴 문안 그대로)

**T1 첫 글** — 그림: 덱 몇 장(The Fool, The Star, The Moon)
```
What if every person in a tarot deck were a cat or a rabbit?

I'm one person in Korea building exactly that. It's called Starlog: tarot and Korean saju (BaZi) in plain English.

For the next 30 days I'll post how it's made, what breaks, and what testers tell me.

Being upfront: the deck was made with AI image tools and picked card by card. Free results use fixed rules and lines I wrote ahead. Paid readings will be written with AI help.

Free, no sign-up: one card, your birth card, your saju chart.

For entertainment and self-reflection.
starlog.yeolmaeapps.kr/en

#tarot #buildinpublic
```
확인: "every person … a cat or a rabbit"는 아직 근거가 없어. 78장 영어판 그림(`apps/web/public/cards/starlog-en/`)에 사람이 남은 카드가 없는지 사장님이 직접 봐 줘. 있으면 "most people"로 바꿔. 영상·그림은 한글 이름이 박힌 `starlog/`가 아니라 영어 이름이 박힌 `starlog-en/` 이미지를 써(예: `major-09-hermit.webp` = The Hermit, 등불 든 고양이).

**T2 테스터 모집**
```
Does a one-line tarot reading actually match the card?

Pick one of 78 cards, read the line, and tell me what feels off.

I'm looking for a handful of testers so I can read every reply myself.

1. Where did you hesitate?
2. Did the line fit the card?
3. Any English that sounds off?

Art made with AI image tools. For entertainment and self-reflection.
starlog.yeolmaeapps.kr/en/now

#tarot #pickacard
```
숫자는 뺐어(인원 한정처럼 읽힐 수 있어서). 숫자를 넣고 싶으면 실제로 답할 수 있는 수로. 12-09 초안의 "full reading free" 문장은 쿠폰 방법이 정해질 때까지 뺐어.

**T3 캐러셀 (싱가포르·홍콩)**
```
Slide 1: Ever wondered what the eight characters in BaZi are?
Slide 2: Four pillars. Two characters each. 八字.
Slide 3: Year · Month · Day · Hour
Slide 4: The top character of your Day Pillar stands for you. The site calls it your Day Master.
Slide 5: Don't know your birth time? You can still read three pillars. Free, no sign-up: starlog.yeolmaeapps.kr/en/saju/new

Caption: These are the same pillars Korea calls saju. Which words did you grow up hearing for BaZi? Art made with AI image tools. For entertainment and self-reflection. #bazi #fourpillars
```
5장 "출생 시간 몰라도 기둥 3개" 확인: `apps/web/lib/i18n/messages/en/sajuForm.json` ("If you don't know the time, your chart is worked out from three pillars instead of four.").

**T4 탄생 카드**
```
Which of the 22 Major Arcana is your birth card?

All it takes is addition. Add every digit of your birth date (solar calendar). If the total is over 22, add its digits again. 21 or under: that's your card number. Exactly 22 is The Fool.

1994-07-15 → 1+9+9+4+0+7+1+5 = 36 → 3+6 = 9 → The Hermit.

A question from The Hermit: when did you last enjoy your own company?

Do the math, or let the site do it: starlog.yeolmaeapps.kr/en/birth-card

Art made with AI image tools. For entertainment and self-reflection.
#tarot #birthcard
```
계산 예시 검산: 1+9+9+4+0+7+1+5 = 36, 3+6 = 9, 9번 = The Hermit. 맞아.

**V1 덱 넘기기 (20초, 얼굴 없음, 인스타 음악, 느리게)**
```
0-3s   On screen: "my tarot deck after I swapped every person for a cat or a rabbit"
3-13s  Cards turn slowly, one by one: The Fool. The Star. The Moon.
13-17s On screen: "Made by one person in Korea. Art made with AI image tools."
17-20s On screen: "Pull one free: starlog.yeolmaeapps.kr/en/now"
Caption: 78 cards, played by cats and rabbits. Which card should I show next? #tarot #pickacard
```

**V2 픽어파우 (25초)**
```
0-2s   On screen: "Overthinking something today?"
2-5s   On screen: "Pick a paw: 1, 2 or 3. Pause now."
5-20s  Flip 1, 2, 3 slowly. Under each card, one question:
       1: "What can you let go of?"
       2: "What deserves more of your attention?"
       3: "What small step feels doable today?"
20-25s On screen: "Pull your own card, free, no sign-up: starlog.yeolmaeapps.kr/en/now"
Caption: Which paw did you pick, and why? Art made with AI image tools. For entertainment and self-reflection. #pickacard #tarot
```

### 2-3. 30일 계획에 넣을 새 영상 3개

12-09 달력의 빈 날(12/17·12/20·12/23의 틱톡 칸)에 넣는 걸 추천해. 날짜는 사장님이 계정 만든 날에 맞춰 밀어도 돼.

**V-A 타로로의 급한 질문 (공감형 스킷, 15초)**
```
On screen: "me: I need an answer right now"
On screen: "my tarot deck:"  → The Hermit card, slow reveal
On screen: "me: ...so, some quiet time?"
End: "starlog.yeolmaeapps.kr/en/now"
Caption: My deck has jokes. Art made with AI image tools. #tarot #pickacard
```
근거: 스킷 30배(단, 19개뿐이라 표본 작음), 공감형 18배. Aubrium 예시 "my tarot deck when i need an answer urgently"(664K)와 같은 틀.

**V-B 같은 카드, 반대 방향 (느린 회전, 20초)**
```
On screen: "Same card. Two questions."
The Magician turns slowly upright → reversed.
Upright: "Where can I take the first step?"
Reversed: "Where am I trying too hard?"
End: "starlog.yeolmaeapps.kr/en/now"
Caption: Same card, two questions. Art made with AI image tools. For entertainment and self-reflection. #tarot #pickacard
```
근거: 느린 속도 22배, 자기성찰 증가.

**V-C 사주주의 네 기둥 (서사형, 24초, 싱가포르·홍콩)**
```
On screen: "Don't know your birth time?"
Four Sajuju cards in a row, the last one face down.
"Year. Month. Day." (three flip) "Hour: leave it blank."
"You can still read three pillars."
End: "starlog.yeolmaeapps.kr/en/saju/new"
Caption: Three pillars still tell a story. Art made with AI image tools. For entertainment and self-reflection. #bazi #fourpillars
```
근거: 서사형(Aubrium 'Story') 21배, 질문형 14배. 타로 데이터라 BaZi 시청자에게도 맞는지는 추정이야.

---

## 3. 데이터 원문 정리 (Aubrium)

출처: https://aubrium.com/blog/how-to-go-viral-in-tarot (2026-10-31, 800+ 릴스, 600+ 제작자, 팔로워 1천~10만 계정), https://aubrium.com/blog/tarot-reel-ideas (2026-11-12, 900+ 릴스). 둘 다 "이미 뜬 릴스"만 센 거라 새 계정의 성공 확률은 아니야(원문도 그렇게 적음).

| 항목 | 숫자 (팔로워 대비 조회 배수) |
|---|---|
| 얼굴 | 없음 16배 / 있음 8배 (63%가 얼굴 보임) |
| 형식 | 토킹헤드 44%·6배, 스토리 20%·21배, 슬라이드쇼 15%·15배, 스킷 2%·30배 |
| 화면 글자 | 97%가 씀 |
| 소리 | 인스타 음악 35%·18배 / 자기 목소리 62%·7배 |
| 속도 | 느림 12%·22배 / 보통 86%·9배 |
| 훅 | 호기심 30%·10배, 질문 17%·14배, 공감 4%·18배, 경고 6%·14배. 가운데 훅 길이 13단어 |
| 주제(11/12) | 덱 소개 17배(1만 미만 24배), 숫자·엔젤넘버 16배, 픽어카드 13배, 자기성찰 8배(비중 8%→16%, 최대 성장), 촛불 의식 25배 |
| 계정 크기 | 바이럴의 47%가 팔로워 1만 미만. 2천 미만은 36배 |

스타로그에 안 맞는 것: 연애 결과형("Will they come back?" 2M), 예언형("what comes next")은 규칙상 제외. 촛불·주술(25배)은 우리 덱·톤과 안 맞아서 제외(추정).

---

## 4. 경쟁·시장 업데이트 (퍼플렉시티, 12월)

| 이름 | 내용 | 확인 |
|---|---|---|
| LUNARCANA | 한국 전통화풍 78장 타로, 한 장씩, 12/5 Product Hunt | **확인 못 함** (PH 봇 확인, 구글 플레이 검색에 없음). 사실이면 "한국풍 타로" 자리를 겹치는 가장 가까운 경쟁자 |
| Tarot Relay | 친구 둘이 매일 한 장씩 뽑고 점수 공유 | 확인 못 함. 점수는 우리가 안 하는 방식 |
| Uber "tarot personality" (12/8) | 대형 앱이 타로 카드 형식을 연말 회고에 씀 | 확인 못 함. 사실이면 타로 카드 틀이 대중 밈이라는 신호 |
| 영어 BaZi 신규 | 싱가포르·홍콩 대상 영어 사주 신규 앱은 못 찾음(퍼플렉시티) | 없다는 증명은 아님 |

---

## 5. 지금 막힌 것과 사장님이 정할 것

1. **영어 계정** (12-09 D13): 계정이 없어서 T1을 못 올림. 이름 후보는 `en-prelaunch-2026-12.md` 1장. 계정 만들기는 사장님이 직접 해(내가 계정을 만들면 안 돼).
2. **출시 알림 신청 칸**: 실서비스에서 꺼져 있음. 동의 문구 승인(D9)이 먼저야. 이게 꺼져 있으면 30일 동안 모이는 사람이 0이야.
3. ~~**T1의 "every person"**: 78장 실제 그림에 사람이 없는지 확인.~~ **끝남(12/14 오후, 7장):** 78장 중 사람 0장. T1·V1 문구 그대로 써도 돼.
4. **T2 테스터 수 "20"**: 실제 답할 수 있는 수로.
5. **레딧**: 규칙 원문을 이번에도 못 읽었어(로그인 벽). R1(12/18) 전에 사장님이 사이드바 확인.
6. **Mirr 예약 게시**(선택): 쓰려면 요금제 올리기. 안 써도 됨.

## 6. 점검 (모든 영어 문안)

독립 대조 검토(별도 검증 담당, 12/14): Aubrium 숫자 23개·코드 근거 7개 전부 일치. 고칠 문장 11개 지적 → 11개 반영. V1 캡션 "played by cats and rabbits"도 78장 확인 대상에 포함.


- 예언·결과 약속("you will", 연애·돈·건강 결과): 0개
- 점수·할인·타이머·희소성: 0개 (검토에서 경계로 짚은 "Free now", "20 testers"는 빼거나 바꿨어)
- "beta", AI 회사·모델 이름, "link in bio": 0개
- AI 그림 공개 문구: 그림 쓰는 문안 9개(T1~T4, V1, V2, V-A~V-C) 모두 있음
- 말레이시아 겨냥: 없음

## 7. 12/14 오후 추가

### 7-1. 영어판 카드 78장 사람 확인 (5장 3번)

- **대상:** `apps/web/public/cards/starlog-en/`의 큰 그림 78장(작은 그림 78장은 같은 그림이라 뺌). 12장씩 모은 확인용 이미지 7장으로 전부 봤어.
- **확대해서 다시 본 곳 7군데:** 컵 6의 뒤쪽 인물, 죽음 카드 오른쪽 아래, 펜타클 3의 두건 쓴 인물, 소드 4의 스테인드글라스, 소드 5의 뒤쪽 인물, 소드 6의 배 위 인물, 소드 9의 침대 조각. 7군데 모두 고양이·토끼였어.
- **결과:** 사람이 나오는 카드 0장. 에이스 4장에서 구름 밖으로 나온 손은 하얀 고양이 발이야. 해·달 카드에는 얼굴이 그려진 해와 달이 있지만 사람은 아니야.
- 그래서 T1 "every person"과 V1 캡션 "played by cats and rabbits"는 그대로 써도 돼.

### 7-2. AI 그림 라벨 규칙 (퍼플렉시티로 조사한 뒤 공식 원문과 대조)

| 플랫폼 | 확인한 것 | 근거 | 할 일 |
|---|---|---|---|
| 틱톡 | 그림·만화풍으로 AI가 만든 것도 AI 생성 콘텐츠에 들어감. 완전히 AI로 만든 건 라벨을 권장하고, 사실적인 건 의무. 설명란 문구도 공개로 인정. 라벨을 켜도 노출에는 영향 없음 | 틱톡 공식 도움말 "AI 생성 콘텐츠 정보"(앱 브라우저로 원문을 직접 읽음, 12/14) | 올릴 때 다음 → 옵션 더 보기(…) → "AI 생성 콘텐츠" 켜기 |
| 인스타 릴스·스레드 | 사실적인 AI 콘텐츠는 라벨이 의무이고, 그림·만화는 예외. 라벨은 누구나 자율로 켤 수 있음 | **2차 기사 기준**(퍼플렉시티가 인용). 메타 공식 도움말은 앱 브라우저에서 내용이 안 떠서 원문을 못 읽었어 | 안전하게 "AI 라벨 추가"를 켜기. 그림이라 켜도 손해 없음 |

캡션의 "Art made with AI image tools"는 9개 문안에 다 들어 있어(6장). 앱의 라벨 설정은 이와 별도로 켜면 돼.

### 7-3. 영상 5개 실물

- **위치:** `D:/Money/apps/saju-tarot-marketing/2026-12-en/`. mp4 5개와 이름이 같은 캡션 txt 5개가 있고, 사장님용 올리기 안내는 `README.md`에 있어.
- **규격:** 1080×1920(세로), 길이 V1 20초, V2 25초, V-A 15초, V-B 20초, V-C 24초. 무음 트랙만 넣었어. 음악은 올릴 때 앱 안에서 고르면 돼(3장: 앱 음악 18배 vs 직접 녹음한 소리 7배).
- **그림:** 사장님 카드(`starlog-en`), 카드 뒷면(`backs/constellation`), 사주주 그림(`characters/rabbit-hanbok.v2-600`)만 썼어. 새 캐릭터 그림은 만들지 않았어.
- **기획과 다른 점:**
  - V-C: 사주주 카드 그림이 없어서 사주주 그림에 글자 기둥 4개를 붙였어.
  - V2: 기획에 카드가 정해져 있지 않아서 컵 8, 여사제, 펜타클 에이스를 골랐어.
- **레딧:** 앱 브라우저에서도 접근이 막혀 있어서 규칙은 이번에도 못 읽었어(5장 5번 그대로).
