# 스타로그 영어판 사전 홍보 초안 (2026-12)

> 계획서 Stage C의 C.1 산출물이야. 전부 초안이고, 올리기 전에 사장님이 글마다 문구를 확인해야 해(첫 글은 반드시).
> 설명은 한국어, 올릴 글은 영어. 영어 글 아래 "요지"는 한 줄 한국어 풀이야.

## 먼저 알아둘 것

- **링크는 두 개만 써.** `https://starlog.yeolmaeapps.kr/en` 과 `https://starlog.yeolmaeapps.kr/en/now`. 가격 페이지(`/en/pricing`)와 출시 알림 폼은 아직 안 켜졌어. 켜지면 링크를 `/en/pricing`으로 바꾸는 판을 따로 만들어야 해(설계서 4.7의 3번).
- **영어 사이트는 지금 검색에 안 잡혀(noindex).** 그래서 글에 적은 주소로만 사람이 들어와.
- **캐릭터 이름은 사이트에 이미 쓰인 그대로 썼어.** 고양이는 "Taronyang, the cat astrologer", 토끼는 "Sajuju, the white rabbit librarian" (`apps/web/lib/i18n/messages/en/home.json`, `login.json`).
- **그림 묘사는 실제 카드 두 장을 보고 썼어.** The Fool(고양이가 달·별 무늬 모자를 쓰고 봇짐을 메고 절벽 끝을 걷고, 토끼가 옆에서 뛰어감), The Star(토끼가 밤 호숫가에서 큰 별 아래 물병 두 개로 물을 붓고 있음).
- **사장님이 확인해 줄 사실 3개** (내가 문서로 확인 못 한 것):
  1. "카드 그림을 AI 그림 도구로 만들고 한 장씩 골랐다"는 문장이 실제 제작 과정과 맞는지.
  2. "사이트를 AI 코딩 도움으로 만들었다"는 표현 수위가 괜찮은지.
  3. 인디해커스 글의 "유료 풀이는 한 번 결제, 구독 없음"을 지금 밝혀도 되는지(가격 숫자는 일부러 안 넣었어).
- 영어 글에는 긴 줄표, 과장 단어, 결과 약속, "맞힌다" 류 표현을 안 썼어. "For entertainment and self-reflection"은 플랫폼 묶음마다 한 번 이상 들어가 있어.

---

## 1. 계정 이름 후보와 소개 문구

**사용 가능 여부는 확인 안 했어.** 외부 서비스를 열지 말라는 조건이라 조회를 안 했고, 사장님이 가입 화면에서 직접 확인해야 해. 인스타·스레드·틱톡에서 같은 이름을 쓰려면 마침표 없는 이름이 안전해(X까지 쓰려면 15자 이하, 마침표 불가).

| 순위 | 후보 | 글자 수 | 메모 |
|---|---|---|---|
| 1 | `starlogtarot` | 12 | 가장 짧고 무엇을 하는지 바로 보임. 사주가 이름에 안 들어가는 게 단점 |
| 2 | `starlog_tarot` | 13 | 1번이 이미 쓰이고 있을 때 대안 |
| 3 | `starlogcards` | 12 | 타로·사주 둘 다 덮는 중립 이름 |
| 4 | `starlogreadings` | 15 | 상품(풀이) 중심. X 글자 수 한도에 딱 맞음 |
| 5 | `taroro_sajuju` | 13 | 캐릭터 이름. 기억에 남지만 처음 보는 사람은 뜻을 모름 |
| 6 | `starlog_en` | 10 | 한국어 계정과 구분하기 쉬움. 무엇을 하는지는 안 보임 |

표시 이름(프로필에 보이는 이름) 제안: `Starlog | Tarot & Saju`

**소개 문구 (150자 이하, 실제 139자):**

```
Tarot and Korean saju in plain words. Our own cat and rabbit deck. For entertainment and self-reflection. https://starlog.yeolmaeapps.kr/en
```

요지: 쉬운 말로 푸는 타로와 한국 사주. 고양이와 토끼가 나오는 자체 덱. 재미와 자기 성찰용. 주소를 그대로 적음.

메모: 인스타는 소개 문구 속 주소가 눌리지 않을 수 있어. 그래도 "프로필 링크"라는 말은 안 쓰고 주소를 글로 적어 둬.

---

## 2. 우리 채널 첫 글 3개

인스타·스레드용은 스레드 한도(500자) 안에 들어가게 썼어. 틱톡 설명은 더 짧게. 틱톡 설명의 주소는 눌리지 않으니 영상 화면에도 주소를 글자로 넣어 줘.

### (a) 만드는 과정

**인스타·스레드**

```
Starlog is made by one person in Korea.

It is a web app for tarot and Korean Four Pillars (saju) readings. I made the deck art with AI image tools and built the site with AI coding assistance. I am saying this up front so you know what you are looking at.

Free today, no sign-up: a one-card draw, a birth card and a saju chart.

For entertainment and self-reflection.

https://starlog.yeolmaeapps.kr/en
```

요지: 한국의 1인 스튜디오가 만들었고, 카드 그림과 사이트 모두 AI 도움을 받았다고 먼저 밝힘. 지금 무료인 것 3가지 안내.

**틱톡 설명**

```
One person in Korea, one tarot deck, made with AI assistance. For entertainment and self-reflection. Try a free one-card draw: https://starlog.yeolmaeapps.kr/en/now
```

요지: 혼자 만든 타로 덱, AI 도움을 받았음. 무료 한 장 뽑기 주소.

### (b) 영어 카드 그림

**인스타·스레드**

```
Our tarot deck has no people on it.

The figures are Taronyang, a cat astrologer, and Sajuju, a white rabbit librarian. On The Fool, Taronyang walks along a cliff edge in a moon-and-star hat with a bundle on a stick, and Sajuju runs alongside. On The Star, Sajuju sits by a lake at night and pours water from two jugs under one big star.

The art was made with AI image tools and chosen card by card by one person.

For entertainment and self-reflection.

https://starlog.yeolmaeapps.kr/en/now
```

요지: 덱에 사람이 없고 고양이 타로냥과 토끼 사주주가 나온다. 바보 카드와 별 카드 그림을 있는 그대로 묘사. AI 그림 도구로 만들었다고 밝힘.

메모: 캐릭터 성별을 정한 적이 없어서 he/she 없이 썼어. "사람이 없다"는 문장은 카드 78장 전부를 사장님이 아는 대로 한 번 확인해 줘(문장 검사와 그림 11장 확인으로는 사람이 없었어). 같이 올릴 그림은 `apps/web/public/cards/starlog-en/`의 `major-00-fool`, `major-17-star`.

**틱톡 설명**

```
A tarot deck with a cat and a rabbit instead of people. Meet Taronyang and Sajuju. Art made with AI image tools. For entertainment and self-reflection. https://starlog.yeolmaeapps.kr/en/now
```

요지: 사람 대신 고양이와 토끼가 나오는 타로 덱. AI 그림 도구로 만듦.

### (c) 무료 한 장 뽑기 피드백 요청

**인스타·스레드**

```
Could you try one thing and tell me what you think?

Starlog has a free one-card tarot draw. Think of a question, pick one of 78 cards, and you get one line and the reason for it. No sign-up.

I would like to know:
1. Was anything confusing?
2. Did the line fit the card you saw?
3. Does the English sound natural?

Reply here with anything, including the blunt version.

For entertainment and self-reflection.

https://starlog.yeolmaeapps.kr/en/now
```

요지: 무료 한 장 뽑기를 써 보고 헷갈린 곳, 문장이 카드와 어울렸는지, 영어가 자연스러운지 알려 달라는 부탁.

**틱톡 설명**

```
Free one-card tarot draw, no sign-up. Try it and tell me what confused you. For entertainment and self-reflection. https://starlog.yeolmaeapps.kr/en/now
```

요지: 가입 없이 무료 한 장 뽑기. 써 보고 헷갈린 점을 알려 달라.

해시태그는 넣는다면 2~3개만: `#tarot #saju #indiedev`. 해시태그 줄에 주소를 섞지 마.

---

## 3. 프로덕트헌트 등록 초안

프로덕트헌트는 AI가 쓴 댓글을 금지해(설계서 2.4). 등록 문안은 초안으로 쓸 수 있지만, 첫 댓글과 그 뒤 답글은 사장님이 자기 말로 써야 해.

**이름:** Starlog

**한 줄 소개 (60자 이하, 실제 54자):**

```
Tarot and Korean saju readings with a cat and a rabbit
```

요지: 고양이와 토끼가 함께하는 타로와 한국 사주 풀이.

**설명 (260자 이하, 실제 254자):**

```
Starlog is a web app for tarot and Korean Four Pillars (saju) readings in plain words. Free today: a one-card draw, a birth card and a saju chart, no sign-up. Our own deck shows a cat and a rabbit instead of people. For entertainment and self-reflection.
```

요지: 쉬운 말로 푸는 타로·사주 웹앱. 지금 무료인 것 3가지, 가입 없음. 사람 대신 고양이와 토끼가 나오는 자체 덱.

**주소:** `https://starlog.yeolmaeapps.kr/en`

**첫 메이커 댓글 (사장님이 직접 고쳐 쓰고 올림)**

아래는 뼈대일 뿐이야. 그대로 붙여 넣으면 규칙 위반이 될 수 있으니, 사장님 말투로 처음부터 다시 써 줘.

```
Hi, I am the maker. I run a one-person studio in Korea.

Starlog reads tarot and the Korean Four Pillars (saju) in plain words. The free parts work today with no sign-up: a one-card draw, a birth card and a saju chart.

Two things I want to be open about. First, I made this with AI assistance, both the code and the card art. Second, readings here are for entertainment and self-reflection. They do not tell you what will happen.

Things I left out on purpose: subscriptions, countdown timers, made-up visitor counts and scores.

I would like feedback on the one-card draw: https://starlog.yeolmaeapps.kr/en/now
What was confusing, and where did you lose interest?
```

요지: 1인 스튜디오 소개, 무료 기능, AI 도움을 받았다는 점과 재미·자기 성찰용이라는 점을 밝힘, 일부러 뺀 것(구독·타이머·가짜 숫자·점수), 한 장 뽑기 피드백 요청.

메모: 등록 날짜는 유료 판매가 열린 뒤가 낫다고 봐. 지금 올리면 방문자가 살 것이 없고 알림 폼도 꺼져 있어. 판단은 사장님 몫이야.

---

## 4. 인디해커스 제작 일지 초안 (약 250단어)

사장님 계정으로 올려. 인디해커스는 제작 일지를 받는 곳이라 초안을 써도 되지만(설계서 2.4), 숫자나 경험담은 사장님이 실제 값으로 채우면 훨씬 좋아.

**제목:**

```
Building Starlog: tarot and Korean saju readings, made by one person
```

**본문:**

```
Hi, I run a one-person studio in Korea. I have been building Starlog, a web app for tarot and Korean Four Pillars (saju) readings. The Korean version is already running. The English version is at https://starlog.yeolmaeapps.kr/en and I am getting it ready for paid readings.

What is free today:
- One card for right now: think of a question, pick one of 78 cards, get one line and the reason for it.
- Your birth card: the Major Arcana card worked out from your date of birth.
- Your Four Pillars chart, from the date and time you were born.

None of these need a sign-up. The free results come from fixed rules and lines written ahead of time.

How it is made: I work alone, and I use AI assistance for both the code and the card art. The deck is my own. Instead of people, the cards show a cat called Taronyang and a white rabbit called Sajuju. I say this plainly because I would want to know it as a user.

What I decided not to do: no subscription, no countdown timers, no made-up visitor counts, no scores. Paid readings will be one-time purchases. Readings are for entertainment and self-reflection. They do not tell you what will happen.

What I am unsure about:
- Does saju make sense to someone who has never heard of it?
- Is the English natural? The Korean version came first.
- Is one line enough for a free draw, or does it feel thin?

If you try the one-card draw at https://starlog.yeolmaeapps.kr/en/now, I would like to hear where you got confused or lost interest. Blunt feedback is welcome.
```

요지: 1인 스튜디오가 타로·사주 웹앱을 만드는 중. 무료 기능 3가지, AI 도움을 받은 제작 방식, 일부러 안 하는 것(구독·타이머·가짜 숫자·점수), 자신 없는 점 3가지를 적고 한 장 뽑기 피드백을 부탁.

메모: "Paid readings will be one-time purchases"는 아직 안 열린 상품 얘기야. 밝히기 이르다고 보면 그 문장만 지워도 글이 성립해.

---

## 5. 레딧·해커뉴스 메모 (사장님이 직접 다시 쓰고 올림)

여기는 올릴 글이 아니라 **말할 거리 목록**이야. 두 곳 모두 사장님이 자기 말로 처음부터 다시 쓰고 직접 올려야 해.

### 레딧

- **레딧 규칙은 읽지 못했어.** 조사 때 앱 브라우저에서 안전 제한으로 안 열렸어(설계서 2.4). 그래서 어느 서브레딧이 맞는지도 추천하지 않을게.
- **올리기 전에 서브레딧마다 자기 홍보 규칙을 먼저 확인해.** 사이드바 규칙, 고정 글, 자기 홍보 전용 요일·스레드가 있는지, 새 계정 제한(가입 기간·카르마)이 있는지. 규칙이 금지하면 올리지 않아.
- 말할 거리(영어, 참고용):
  - `I made a tarot deck where the figures are a cat and a rabbit instead of people.`
  - `I work alone and used AI assistance for the art and the code. I would rather say so than have people guess.`
  - `There is a free one-card draw with no sign-up: https://starlog.yeolmaeapps.kr/en/now`
  - `It is for entertainment and self-reflection. It does not tell you what will happen.`
  - `I am looking for feedback on the wording of the card lines, not customers.`
- 요지: 고양이·토끼 덱, AI 도움을 밝힘, 가입 없는 무료 한 장 뽑기, 재미·자기 성찰용, 손님이 아니라 문장 피드백을 구함.
- AI로 만든 그림을 금지하거나 표시를 요구하는 타로·그림 커뮤니티가 있을 수 있어. 그런 곳에는 그림을 올리지 않아.
- 같은 글을 여러 서브레딧에 복사해 올리지 않아. 댓글 답도 사장님이 직접.

### 해커뉴스

- **해커뉴스는 AI가 쓴 글과 댓글을 금지해**(설계서 2.4). 아래는 주제만 적은 거야. 문장은 사장님이 써.
- 그곳 독자는 점술보다 만드는 방식에 관심이 있을 가능성이 커. 말할 거리:
  - 무료 결과가 고정 규칙으로 나온다는 점: 78장 각각의 정방향·역방향 문장을 미리 써 두고, 고른 카드와 방향에 맞는 한 줄을 보여 준다(`now.json`의 about 문구와 같은 내용).
  - 탄생 카드 계산법: 생년월일 여덟 자리를 더하고, 22를 넘으면 한 번 더 더한다.
  - 일부러 안 넣은 것: 구독, 타이머, 가짜 방문자 수, 점수.
  - 혼자 만들면서 AI 도움을 어디에 썼는지(코드, 카드 그림). 회사 이름이나 모델 이름은 적지 않아.
  - 고지 문장 하나: `Readings are for entertainment and self-reflection.`
  - 주소: `https://starlog.yeolmaeapps.kr/en`
- 요지: 고정 규칙으로 결과를 내는 방식, 탄생 카드 계산법, 일부러 뺀 것, AI 도움을 쓴 곳을 사장님 말로 설명.
- "Show HN"으로 올릴지는 그곳 안내문을 사장님이 읽고 정해. 나는 그 안내문을 이번에 읽지 않았어.

### 하지 않는 곳

- HardwareZone, Lowyat: 약관상 광고 금지라 안 해(설계서 2.4).
- 말레이시아를 겨냥한 글·광고·해시태그: 안 해.

---

## 6. 글 올리기 전 점검표

글 하나 올릴 때마다 전부 확인해.

- [ ] 사장님이 **이 글의 정확한 문구**를 보고 OK 했다 (첫 글은 예외 없이).
- [ ] 사실적으로 보이는 AI 그림·영상에는 그 플랫폼의 **AI 표시**를 켰다.
- [ ] 가짜 방문자 수, 타이머, 할인·줄 그은 가격이 **없다**.
- [ ] 앞날을 맞힌다는 말, 결과를 약속하는 말, 점수가 **없다**. "For entertainment and self-reflection"이 들어 있다.
- [ ] "link in bio", "link in profile"을 **안 썼다**. 주소를 글자로 적었다.
- [ ] 주소가 `https://starlog.yeolmaeapps.kr/en` 또는 `https://starlog.yeolmaeapps.kr/en/now` 다 (가격 페이지와 알림 폼은 아직 안 켜짐).
- [ ] 말레이시아를 겨냥한 내용·해시태그·위치 태그가 **없다**.
- [ ] AI 회사 이름, 모델 이름이 **없다** ("AI assistance", "AI image tools"까지만).
- [ ] "beta"라는 단어가 **없다**.
- [ ] 사장님 이름, 개인 정보가 **없다**.
- [ ] 레딧·해커뉴스·프로덕트헌트 댓글은 사장님이 **직접 쓴 글**이다. 레딧은 그 서브레딧의 자기 홍보 규칙을 읽었다.
