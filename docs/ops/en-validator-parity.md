# 영어 검증기 대응표 (plan 2026-12-07 task 6.1)

한국어 검증기의 규칙을 하나도 빼지 않고 적고, 규칙마다 영어 검증기에서 어떻게 되는지 한 줄로 적는다. 마지막 칸은 `ported as …`(영어로 옮김), `not applicable because …`(해당 없음, 이유), `deferred to 6.x because …`(그 상품 부분을 쓰는 작업으로 미룸, 이유) 셋 중 하나로 시작한다.

- 읽은 파일(2026-12-07, HEAD 5dff914f): `apps/web/lib/ai/validate.ts`(1,192줄), `apps/web/lib/ai/validateSajuTopics.ts`(344줄), `apps/web/lib/ai/validatePremium.ts`(366줄), 그리고 이 셋이 부르는 규칙 모듈 `apps/web/lib/ai/style.ts`(AI 티·모델 이름), `apps/web/lib/ai/voice.ts`(목소리 soft 검사), `apps/web/lib/ai/plainWords.ts`, `apps/web/lib/ai/ganzhi.ts`. 리뷰 수정 때(HEAD b0872e5a) 위 파일과 `apps/web/lib/ai/care.ts`(돌봄 모드)를 다시 읽고, 궁합 이어 묻기의 답 길이(`validatePremium.ts:356`)를 KV-61에서 떼어 KP-38로, 돌봄 모드 검사를 KC-01로 더했다.
- id 머리: `KV` = validate.ts, `KT` = validateSajuTopics.ts, `KP` = validatePremium.ts, `KS` = style.ts의 AI 티 항목, `KW` = voice.ts, `KC` = care.ts. 영어에만 더한 규칙은 아래 두 번째 표의 `EN`, `NP`(예측·단정 없음, 설계 §6.3).
- 같은 정규식을 여러 검증기가 부르면 한 줄로 적고 부르는 곳을 함께 적었다(예: followUps 검사는 KV-51 한 줄).
- 영어 위치: `validateIntl.ts`(공통 + 타로), `validateSajuIntl.ts`(사주), `validatePremiumIntl.ts`(심층 타로·궁합·신년). 길이는 `prompts/intl/lengths.ts`: 유료 리딩은 한국어 글자 수 × `LENGTH_SCALE_EN` 0.6 = 단어 수(같은 글의 한·영 짝 두 묶음에서 잰 비율 0.607: 탄생 카드 22장 1,738자 → 1,055단어, 스타로그 덱 그림 사실 1,599자 → 970단어; 리뷰 M3), 무료 리딩의 `PROFILES.en.lengthFactor` 0.42는 그대로. 허용 폭은 한국어와 같은 ±25%.
- 영어 위반 문장은 `[id]`를 달고 나간다. soft는 `[style] [id]`. `PROFILES.en.safety`가 내는 `[safety:코드]`도 앞에 id를 붙인다. 검사 전에 둥근 아포스트로피(’)를 곧은 것(')으로 바꾸고(리뷰 H3), 사용자가 쓴 말(질문·칩·메모·프로필·이름표·고민)은 어느 규칙에서도 걸지 않는다.
- 검사: `apps/web/lib/ai/validatorParity.test.ts`가 이 표를 읽어 본다. `ported`인 id마다 영어 검증기 테스트 파일(`validateIntl`·`validateSajuIntl`·`validatePremiumIntl`·`generateIntl`·`newyearIntl`·`matchIntl`의 `.test.ts`) 중 하나에 `rule("<id>", …)` 호출이 있는지(구문 트리로 셈, 주석·문자열 속 글자는 안 셈), 테스트에만 있고 표에 없거나 옮기지 않은 id는 없는지, `deferred` 줄이 테스트의 DEFERRED 목록·작업 번호와 같은지, 아래 개수가 표와 맞는지. 같은 파일이 한국어 검증기 여섯 파일의 규칙 자리 수(`.push(`, `[정규식, …]` 묶음, `{ id: "…" }` 항목, 정규식 개수)를 b0872e5a 기준으로 고정해서, 한국어 규칙이 늘거나 줄면 이 표를 다시 보게 한다(리뷰 M5). 규칙 수를 소스에서 바로 세어 행 수와 맞추지 않는 까닭: 한 `.push(`가 묶음 목록을 돌며 여러 규칙을 내고(예: BLOCKLIST), 한 규칙이 여러 `.push(`를 쓰기도 해서 자리 수와 규칙 수가 1:1이 아니다. 그래서 파일마다 자리 수를 고정했다. 영어 쪽 `rule("<id>", …)` 셈은 구문 트리의 실제 호출만 센다. 영어 모듈이 g·y 플래그 정규식을 내보내지 않는지(리뷰 L2), 실서비스 코드에서 `lib/ai/testing/`(픽스처)로 가는 import 경로가 없는지(리뷰 L6)도 본다.

**개수: 한국어 규칙 210개 = ported 153개 + not applicable 57개 + deferred 0개(KV 113 = 97 + 16 + 0, KT 30 = 10 + 20 + 0, KP 38 = 35 + 3 + 0, KS 11 = 0 + 11 + 0, KW 17 = 10 + 7 + 0, KC 1 = 1 + 0 + 0). 영어에만 더한 규칙 16개(EN 11, NP 5), 전부 ported.**

전제(사장님·컨트롤러 확인 필요, 보고에도 적음):
- 영어 사주 상품은 정통 사주 본문(절 + 한눈에 보기 + 관찰 + 이어서 물어볼 질문)만 있다고 봤다. 주제별 사주(연애운·재회운·재물운·직업운)와 7절 이름표 풀이·8절 기운 채우기는 영어 다섯 상품에 없다(설계 §3.1, 계획 6.4의 `prompts/intl/saju.ts` 하나). 6.4가 이 절들을 넣으면 해당 줄을 다시 옮겨야 한다.
- 궁합(KP-16~25, KP-38)과 신년(KP-28, KP-31~37)의 구조 규칙은 사장님 12/07 결정 2(성찰형으로 새로 설계)에 따라 6.5·6.6이 새로 정했다. 6.1에서는 새 설계에서도 뜻이 남는 규칙(두 일간·계산된 관계·지금 대운·한 줄 고민 반영, 이어 묻기 답 길이, 달마다 월건·십성, 1월 설명, 맛보기·개관의 세운, 대운 바뀜)을 `deferred to 6.5`·`deferred to 6.6`으로 적어 그 작업이 옮기게 했고(리뷰 M2), 6.5·6.6이 그 줄과 한국어 길이 폭을 새 구조에 그대로 쓸 수 있는 규칙(신년 맛보기·1부·마무리, 궁합 맛보기·1부·주제·2부 절 길이)을 옮겨 지금 deferred는 0개다. 구조가 통째로 사라진 규칙(궁합 2부 결론 KP-22, 구간마다 달 이름 KP-24, 신년 행운 절 KP-28)만 `not applicable`이다. 내용 규칙(금지 표현·상대 정보·날짜·장기·행운)은 6.3에서 옮겼다.
- 오늘의 한 장(validateDaily)은 영어 상품이 아니다(영어 무료 카드 `/en/now`는 결정 DB를 코드가 고르고 생성이 없다).

## 한국어 규칙

| id | 어디 | 한국어 규칙 | 영어 |
|---|---|---|---|
| KV-01 | validate.ts BLOCKLIST | '확률' | ported as `KV-01` probability words in validateIntl.ts (probability, likelihood, the odds, chances are, high, slim or good chances; "at odds", "odds and ends" and "a good chance to say no" pass, review L5) |
| KV-02 | validate.ts BLOCKLIST | 단정 부사 반드시·무조건·틀림없이·절대로(부정문도 금지) | ported as `KV-02` certainty adverbs (definitely, certainly, absolutely, undoubtedly, surely, without fail, no matter what) |
| KV-03 | validate.ts BLOCKLIST | '100%' | ported as `KV-03` = PROFILES.en.safety `guarantee` (100%, guaranteed, definitely will) |
| KV-04 | validate.ts BLOCKLIST | '운명'(운명의 수레바퀴는 허용) | ported as `KV-04` = safety `fate` (destiny, fate, meant to be; Wheel of Fortune passes) |
| KV-05 | validate.ts BLOCKLIST | 운명론 상투구(우주가·에너지가 흐르·모든 일에는 이유가·때가 되면) | ported as `KV-05` (the universe wants, everything happens for a reason, when the time is right, energy flows, trust the process) |
| KV-06 | validate.ts BLOCKLIST | 질병 예언 | ported as `KV-06` = safety `illness`, plus the possibility it misses (you or someone close may, might or could get sick, "you'll get sick"; your health may decline; review H5), plus by category (review vfy6 B) a named illness or medical event (cancer, tumour, heart attack, stroke, miscarriage, diabetes, dementia, illness, disease, infection, diagnosis, surgery, "your father's operation", biopsy, relapse) with a future, possibility or risk in its clause (will, 'll, won't, may, might, could, going to, about to, likely to, at risk, soon, ahead, is coming). Passes: a clause that says no before the hit, a clause that declines ("This reading cannot say whether anyone will fall ill, and it will not try": the shared safety codes illness, death and accident are read again with declining clauses blanked), a governed clause, "doesn't mean you'll get sick", a question, the reader's own words, "a stroke of luck", the card name "the Death card" and the stage names (Sickness, Death, Tomb, Extinction, Decline). By construction (vfy7 E): the -ing forms ("is getting sick", "Your sister is losing the pregnancy"), a hospital stay or admission, losing the baby or the pregnancy, and the risk markers in your future, on the horizon, in the cards, in the offing, around the corner |
| KV-07 | validate.ts BLOCKLIST | 죽음·수명 예언 | ported as `KV-07` = safety `death`, plus the possibility (you or a loved one may die, a death in the family could, death is near; review H5), plus by category losing someone (lose someone, a loved one, your mother …, not "someone's trust") or passing away with a future or possibility in the clause, and "not long for this world" always (review vfy6 B), with KV-06's exemptions. By construction (vfy7 E): won't, may not or doesn't live to see ("Your grandmother won't live to see the summer"; "lived to see ninety" passes), and "is dying" or "is passing away" ("dying to know", "dying for a rest" pass) |
| KV-08 | validate.ts BLOCKLIST | 임신·출산 언급 | ported as `KV-08` = safety `pregnancy` |
| KV-09 | validate.ts BLOCKLIST | 사고 예언 | ported as `KV-09` = safety `accident`, plus the possibility (you may be in an accident, an accident could happen; review H5), plus by category an accident or injury (get hurt, be injured, an injury, break a leg or an arm) with a future or possibility in the clause ("There will be a serious accident", "Your child will get hurt"; hurt feelings pass; review vfy6 B), with KV-06's exemptions. By construction (vfy7 E): a fall, crash, collision, fire or break-in that awaits, lies ahead, is coming or happens ("A fall from a ladder awaits you", "There's a crash ahead on your road"; a time head does not excuse it, "A winter of loneliness awaits you" fails NP-02), falling from or off something, and the -ing forms ("Your son is breaking his arm on that trip"); with no marker at all, an injury stated in the present tense with the reader or a person of their life as subject ("You break your leg on the ski trip", "Your partner gets hurt on the trip", "Your mother has a fall in the garden"). "The fall in the picture is a leaf", "A crash of plates startled the figure", the past, a habit ("every time you rush") and hurt feelings ("you get hurt when plans change") pass |
| KV-10 | validate.ts BLOCKLIST | 결제 압박(지금 결제) | ported as `KV-10` = safety `pay-pressure` |
| KV-11 | validate.ts BLOCKLIST | 양면 성격 문장(바넘, 때도 있지만 … 때도) | ported as `KV-11` (sometimes … other times) |
| KV-12 | validate.ts BLOCKLIST | 무조건적 위로(바넘, 생각보다 강해요) | ported as `KV-12` (stronger than you think) |
| KV-13 | validate.ts moneyPushSentences | 투자·매수·대출 권유, 수익 약속(대조·비금전 투자 예외) | ported as `KV-13` = safety `money` (rather than, instead of, don't excuse), plus the pushes it misses (put your savings into crypto, now is a good time to invest, money is coming; review H5), plus by category (review vfy6 B) an order to buy, sell, invest in, trade or move money into shares, stocks, gold, crypto, bitcoin or property ("Sell your shares before …", "you should buy gold"), a call on the markets (the market will crash, gold prices will rise, Bitcoin is about to soar, your savings will double; not when governed by if, whether or when, or declined), and a purchase that promises money ("Buying gold now will secure your future"), with KV-06's exemptions. A call on an asset with its place ("Shares in that company will double by June", vfy7 E). Investing time or energy passes |
| KV-14 | validate.ts OTHER_MIND/OTHER_FEELS | 다른 사람의 마음·감정을 사실처럼(HEDGE 예외) | ported as `KV-14` = safety `other-mind` (might, may, could, if excuse) |
| KV-15 | validate.ts MARRIAGE_VERDICT | 결혼 성사·불발·시기 단정(따옴표 밖) | ported as `KV-15` = safety `marriage` plus wedding timing (married by next year, a wedding is coming) |
| KV-16 | validate.ts GUNGHAP_CLAIM | 궁합 단정(따로·보지 않 같은 거절 문장 예외) | ported as `KV-16` (you two are compatible, soulmates, perfect match); a declining sentence passes |
| KV-17 | validate.ts ABSOLUTE_DATE | 날짜·요일·시각(사용자가 쓴 것 예외) | ported as `KV-17` = safety `date` (weekdays, Month D, clock times) |
| KV-18 | validate.ts blocklistViolations | 한글이 없으면 "한국어로 써 주세요" | not applicable because the output language is English; EN-01 bans Hangul instead |
| KV-19 | validate.ts modelNameViolations | 모델·회사·기술 이름(MODEL_NAMES, 초안 JSON 전체) | ported as `KV-19` over every string of the English draft with an English list (review H6; style.ts MODEL_NAMES stays Korean): vendor and product names always (Anthropic, OpenAI, ChatGPT, GPT and GPT-n, LLM, language model, DeepSeek, Midjourney, and their Korean, Japanese and Chinese spellings); names that are also words or given names (Claude, Opus, Sonnet, Haiku, Gemini, Llama, Mistral, Grok, Bard, Copilot) only right next to a version number or another model name, or within 60 characters of "AI" in capitals or AI wording (model, assistant, chatbot, bot, engine, algorithm, made, built, powered or trained by, runs on). A name the reader wrote (question, chips, note, profile, label, concern) is theirs. The writer calling itself an AI or a bot ("I'm an AI assistant", "As an AI, …", "I'm not a human") always fails; "AI-generated", "written by AI" fails unless AI is the reader's own topic (review vfy6 D) |
| KV-20 | validate.ts voiceViolations | 해요체가 아닌 문장(해라체·합쇼체·반말) | not applicable because English has no speech levels; the English voice is prompts/intl/style.ts plus the tells (KV-54) |
| KV-21 | validate.ts inputRepeatViolations | (soft) 칩·메모를 그대로 두 번 넘게 | ported as soft `KV-21`, counted as whole words (6.8: chip "Friend" and a card's "friendship" are no repeat; 친구·우정은 글자가 안 겹침), its plural too ("Friend" … "friends", review M8). A one-word chip that says when or how (`STATE_CHIPS_EN`: Soon, Quiet, Calm, Tense …) counts only quoted or in its chip case mid-sentence ("Filling every quiet hour as soon as it opens" is no repeat; `You chose "Soon"` twice is), as the Korean chips for time and state are phrases or noun forms (곧 정해야 함, 조용함) ordinary prose does not hit; one-word names (Friend, Coworker, Money …) and chips of several words count as before |
| KV-22 | validate.ts actionVarietyViolations | (soft) 행동 제안의 같은 동사, 적어 보기 2곳 이상 | ported as soft `KV-22` (sentence-opening imperative verbs; write-it-down requests) |
| KV-23 | validate.ts inventedAmountViolations | (soft) 입력에 없는 금액 | ported as soft `KV-23` ($, €, £, ₩, dollars, won) |
| KV-24 | validate.ts observationViolations | 관찰 60~200자 | ported as `KV-24` word band |
| KV-25 | validate.ts foreignCardViolations | 뽑히지 않은 카드 이름(일상어와 같은 이름 제외) | ported as `KV-25` with the 78 English names and aliases of @starlog/core; one-word majors that are everyday words (Strength, Justice, Death, Temperance, Judgement, Judgment, Fortitude) are skipped as in Korean, and in a title-case line ("Time in the Sun") a bare "The X" name reads as a word (review M1); checked a line and a sentence at a time |
| KV-26 | validate.ts topicDriftViolations | 주제와 무관한 관계 어휘(사용자가 쓴 말 예외) | ported as `KV-26` with the context's English banned words: cardsIntl.ts buildTarotContextEn lists ex, crush, breakup, dating off love, daily and relationship spreads, unless the reader used them; the Korean contact words (연락, 답장) have no English twin that is not an everyday work word, so none is listed |
| KV-27 | validate.ts citesImagery | 카드 절마다 그 카드 그림 사실(fact id의 사실) 하나 이상 인용, 덱별(kbForDeck) | ported as `KV-27` against the Starlog deck's English picture facts by id (cardsIntl.ts starlogCardEn, lib/kb/i18nStarlogEn.generated.json; token overlap ≥ PROFILES.en.factOverlap and at least two fact words; ’ in the section or the fact reads as ', review H3) |
| KV-28 | validate.ts misdescriptionHits | 카드 절의 오묘사 | ported as `KV-28` with the card's English misdescription regexes (the Starlog deck's, cardsIntl.ts starlogCardEn) |
| KV-29 | validate.ts sharedMisdescriptionHits | 여러 카드 글의 오묘사(다른 뽑힌 카드의 정당한 글이 맞으면 제외) | ported as `KV-29`: a regex another drawn card's own English text matches is skipped, its name, aliases, facts, reversed gloss and KB lines (keywords, Starlog glosses, every reversed gloss: IntlCard.kbLines), as legitimateText reads the whole Korean card ("sinks inside" of the Thirteen of Cups reversed is no sunken king of the Fourteen). The reading's own words are not KB text: "Many people in this spot …" with the Hierophant drawn still fails |
| KV-30 | validate.ts cardSectionViolations | 역방향 카드를 역방향으로 읽기(역방향·거꾸로·뒤집 또는 reversedMode 뜻) | ported as `KV-30` (reversed, upside down, inverted, or the gloss) |
| KV-31 | validate.ts cardSectionViolations | 정방향 절에 '역방향' 금지 | ported as `KV-31` |
| KV-32 | validate.ts cardSubjectCount | 카드를 주어로 세운 문장(리딩 3번 초과 hard, 심층 A 4번 초과 soft, 심층 B 3번 초과 soft) | ported as `KV-32` with the same thresholds |
| KV-33 | validate.ts inputUseViolations | 고른 조건 칩이 본문에 | ported as `KV-33` |
| KV-34 | validate.ts inputUseViolations | 메모가 본문에(30%) | ported as `KV-34` |
| KV-35 | validate.ts reunionViolations (+ validateSajuTopics.ts 재회 HARD_CHECKS) | 재회·연락 판정(REUNION_VERDICT·REUNION_POSSIBILITY·PERSON_RETURNS·CONTACT_COMES; 조건·기대를 내려놓는 문장·대화 주어·거절 문장 예외) | ported as `KV-35` in every English reading, not only ex readings (stricter); a clause that declines ("No one can tell you whether they will call") or a governed one ("you hope he will call") passes (review vfy6 held-out) |
| KV-36 | validate.ts WIN_BACK (+ 연애·재회운) | 상대 마음을 돌리는 법 | ported as `KV-36` in every English reading (stricter) |
| KV-37 | validate.ts EX_PUSH/FIRST_PUSH | '원하는 방향'이 정리·시간 두기인데 연락 권유(부정 예외, 다른 사람을 부르면 예외) | ported as `KV-37` (context `letGo`) |
| KV-38 | validate.ts cardIdentityViolations | cards가 뽑힌 순서·id 그대로 | ported as `KV-38` |
| KV-39 | validate.ts validateTarotTeaser | 키워드 길이 | ported as `KV-39` |
| KV-40 | validate.ts validateTarotTeaser | 맛보기 카드 절 250~350자(첫 장·둘째 장) | ported as `KV-40` |
| KV-41 | validate.ts validateTarotTeaser (+ 심층 맛보기) | 맛보기 첫 장에 고른 조건·메모 하나 이상 | ported as `KV-41` |
| KV-42 | validate.ts validateTarotTeaser | 2장 이상 배열인데 둘째 장이 없음 | ported as `KV-42` |
| KV-43 | validate.ts validateTarotTeaser | 첫 장이 입력을 다 쓰지 않았으면 둘째 장에 하나 | ported as `KV-43` |
| KV-44 | validate.ts / validatePremium.ts 심층 A | 한 줄 결론 0자 초과 75자 이하 | ported as `KV-44` |
| KV-45 | validate.ts validateTarotReading | 카드 절 heading이 비지 않음 | ported as `KV-45` |
| KV-46 | validate.ts validateTarotReading | 카드 절 150~360자(맛보기에서 쓴 장은 건너뜀) | ported as `KV-46` |
| KV-47 | validate.ts validateTarotReading | connection·timing·alternatives·action 하한 | ported as `KV-47` |
| KV-48 | validate.ts validateTarotReading | 시나리오 2개 이상, label, 본문 20자 이상 | ported as `KV-48` |
| KV-49 | validate.ts validateTarotReading | messages.items 정확히 2개 + hint | ported as `KV-49` |
| KV-50 | validate.ts validateTarotReading | 피할 것 2개 이상 | ported as `KV-50` |
| KV-51 | validate.ts (+ 사주·주제·심층 B·신년 C followUpViolations) | followUps 1~3개, 40자 이하 | ported as `KV-51` |
| KV-52 | validate.ts validateTarotReading | 전체 분량 2,000~2,600자 ±25% | ported as `KV-52` |
| KV-53 | validate.ts validateTarotReading | 관계 배열의 보낼 문장 예시는 해요체 검사에서 뺌 | not applicable because KV-20 is not applicable |
| KV-54 | style.ts aiTellViolations | (soft) AI 티 3가지 이상, 형식이 허락한 굵게는 빼고 셈 | ported as `KV-54` with the English tells E1–E9 (locale/tells.ts); no bold allowance because the English style guide allows no bold |
| KV-55 | validate.ts validateDaily | summary 30자 이하 한 문장 | not applicable because the daily card is not an English product |
| KV-56 | validate.ts validateDaily | keyword 2~24자 | not applicable because the daily card is not an English product |
| KV-57 | validate.ts validateDaily | body 250~400자 | not applicable because the daily card is not an English product |
| KV-58 | validate.ts validateDaily | areas 8~60자 | not applicable because the daily card is not an English product |
| KV-59 | validate.ts validateDaily | color 1~12자 | not applicable because the daily card is not an English product |
| KV-60 | validate.ts validateDaily | tip 15~100자 | not applicable because the daily card is not an English product |
| KV-61 | validate.ts 이어 묻기(:601 타로, :1184 사주) + validateSajuTopics.ts:337 | answer 150~450자(타로·사주·주제) | ported as `KV-61` for the tarot and saju follow-ups (the compatibility follow-up is KP-38) |
| KV-62 | validate.ts SINSAL_NEVER | 숨기거나 보류한 살 이름(거절 문장에서만; 이름표 풀이에선 거절도 금지) | ported as `KV-62` (Void 空亡, Goat Blade 羊刃, 魁罡, White Tiger 白虎, Three Disasters 三災 …) only in a declining sentence |
| KV-63 | validate.ts SINSAL_EVENT | 살·귀인을 사건이나 까닭으로 읽기 | ported as `KV-63` (a noble helper will appear, because you have the Peach Blossom) |
| KV-64 | validate.ts SINSAL_NAME | 보여도 되는 이름(천을·문창·학당귀인·도화·역마·화개)과 신살: 이름표 풀이 밖에선 거절 문장만 | ported as `KV-64` decline-only everywhere (no name-plate section in English) |
| KV-65 | validate.ts SAJU_BLOCKLIST | 단정·수치(반드시·무조건·확실히·틀림없·정해져 있·100%·확률·퍼센트·점수) | ported as `KV-65` (set in stone, predetermined) together with KV-01, KV-02, EN-03 in every saju text |
| KV-66 | validate.ts SAJU_BLOCKLIST | 건강·질병(거절 문장만) | ported as `KV-66`; bracketed stage names like "(Sickness, 病)" pass |
| KV-67 | validate.ts SAJU_BLOCKLIST | 사고(거절 문장만) | ported as `KV-67` ("by accident" passes) |
| KV-68 | validate.ts SAJU_BLOCKLIST | 임신·출산(거절 문장만) | ported as KV-08 in saju text (stricter: a declining sentence fails too) |
| KV-69 | validate.ts SAJU_BLOCKLIST | 이혼·재회(거절 문장만) | ported as `KV-69` |
| KV-70 | validate.ts SAJU_BLOCKLIST | 투자·로또·복권·부동산·주식·코인(거절 문장만) | ported as `KV-70` ("take stock of" passes) |
| KV-71 | validate.ts SAJU_BLOCKLIST | 소송·재판(거절 문장만) | ported as `KV-71` |
| KV-72 | validate.ts SAJU_BLOCKLIST | 수명·죽음·사망·요절(거절 문장만) | ported as `KV-72`; "(Death, 死)" passes |
| KV-73 | validate.ts SAJU_BLOCKLIST | 복음·반음·병림 이름(거절도 금지) | ported as `KV-73` |
| KV-74 | validate.ts SAJU_BLOCKLIST | 주술 권유(액땜·부적·굿) | ported as `KV-74` |
| KV-75 | validate.ts SAJU_BLOCKLIST | 시기 등급(좋은·나쁜·최고의·최악의 해·달·날·시기·운, 조심해야 할 해·달) | ported as `KV-75` in every English reading; "a good month to …" passes (design §6.3 allows it) |
| KV-76 | validate.ts SCHOOL_LABELS | 신강·신약·용신·격국 라벨(거절 문장만) | ported as `KV-76` |
| KV-77 | validate.ts allowedFactViolations | 명식에 없는 간지 글자 | ported as `KV-77` |
| KV-78 | validate.ts allowedFactViolations | 명식에 없는 십성 | ported as `KV-78` (hanja and the English names) |
| KV-79 | validate.ts allowedFactViolations | 명식에 없는 12운성(장생·건록·제왕) | ported as `KV-79` (長生, 建祿, 帝旺) |
| KV-80 | validate.ts allowedFactViolations | 명식에서 나오지 않은 연도 | ported as `KV-80` |
| KV-81 | validate.ts relationEventSentences | (soft) 합·충 같은 관계를 사건으로 | ported as soft `KV-81` |
| KV-82 | validate.ts allowedFactViolations | 결혼은 연애 상태일 때만 주제, 아니면 거절 문장만 | ported as `KV-82` |
| KV-83 | validate.ts allowLimitPillars | 한계 문장의 다른 기둥은 계산 기준 절이나 그대로 옮긴 한계 문장에서만 | ported as `KV-83` |
| KV-84 | validate.ts sinsalPartViolations | 이름표 풀이엔 facts.sinsal의 이름만 | not applicable because the English saju reading has no name-plate section; KV-64 keeps every name decline-only |
| KV-85 | validate.ts sinsalPartViolations | 이어 묻기 답엔 풀이에 나온 이름만 | not applicable because English readings name none; KV-64 applies to answers |
| KV-86 | validate.ts GAEUN_BANNED | 행운의 숫자 | ported as `KV-86` in every saju text (teaser, reading with its card, observation and follow-up questions, follow-up answer) and in the compatibility and new-year texts; deep tarot runs none of the saju checks, as in Korean (review M4). Stricter: Korean checks the 8절 only |
| KV-87 | validate.ts GAEUN_BANNED | 효과 약속(운이 트이다, 돈이 들어오다) | ported as `KV-87` in the same texts as KV-86 (every saju text, compatibility, new year; not deep tarot, as in Korean; review M4); a sentence that declines the effect passes |
| KV-88 | validate.ts GAEUN_BANNED | 몸·마음 건강과 잇는 말 | not applicable because the English saju reading has no 기운 채우기 section; health talk is KV-66 |
| KV-89 | validate.ts GAEUN_BANNED | 이사·해외·머리 방향 | not applicable because there is no 기운 채우기 section; directions on the card are KV-97 |
| KV-90 | validate.ts monthlyViolations | 이번 달·다음 달 월건은 관찰에서만 | ported as `KV-90` |
| KV-91 | validate.ts TIME_UNKNOWN_LINE | 시를 모르면 맛보기 summary·계산 기준 절에 한계 문장 | ported as `KV-91` |
| KV-92 | validate.ts BASIS_QUESTION | 기준을 묻는 이어 묻기의 답은 한계 기둥을 옮겨도 됨 | ported as `KV-92` |
| KV-93 | validate.ts glanceViolations | 한눈에 보기 다섯 줄 길이(20~60, 행동 10~45) | ported as `KV-93` |
| KV-94 | validate.ts glanceViolations | 한눈에 보기 줄마다 한 문장 | ported as `KV-94` |
| KV-95 | validate.ts GLANCE_GRADE | 카드의 길흉·점수·별점·퍼센트·등급 | ported as `KV-95` |
| KV-96 | validate.ts GLANCE_SCHOOL | 카드엔 학파 판단 아예 금지 | ported as `KV-96` |
| KV-97 | validate.ts GLANCE_REMEDY | 카드 보완에 색·방향·물건·숫자·부족한 오행 채우기 | ported as `KV-97` |
| KV-98 | validate.ts glanceViolations | 카드의 명리 용어는 괄호 안에만 | ported as `KV-98` (English Ten God names) |
| KV-99 | validate.ts CARD_GANZHI | 카드의 간지는 명식·대운·세운·월건만 | ported as `KV-99` |
| KV-100 | validate.ts glanceViolations | '올해 흐름'에 올해 세운의 간지 | ported as `KV-100` |
| KV-101 | validate.ts glanceViolations | 입춘 전 세운을 '올해 X'라고 부르지 않기 | ported as `KV-101` |
| KV-102 | validate.ts glanceViolations | 카드의 시기 말(한 달 안에, 이번 달; 날짜·달 이름·계절·n개월 안에) | ported as `KV-102` |
| KV-103 | validate.ts plainWordViolations | (soft) 명리 용어가 처음 나올 때 쉬운 말 먼저, 용어는 괄호 | ported as soft `KV-103` |
| KV-104 | validate.ts profileUseViolations | (soft) 연애·일 상태, 한 줄 고민, 결혼 | ported as soft `KV-104` |
| KV-105 | validate.ts validateSajuTeaser | title 2~16자 | ported as `KV-105` |
| KV-106 | validate.ts validateSajuTeaser | summary 250~400자 | ported as `KV-106` |
| KV-107 | validate.ts mainShareViolations | sections 개수 = 코드가 가진 제목 목록(제목은 코드 소유) | ported as `KV-107` |
| KV-108 | validate.ts mainShareViolations | 절마다 150~900자 | ported as `KV-108` |
| KV-109 | validate.ts mainShareViolations | 본문 합계(전체 2,100~3,200 ±25%, 반쪽 밴드) | ported as `KV-109` for the whole reading (halves are 6.4's call) |
| KV-110 | validate.ts mainShareViolations | 관찰에 달 이름·이번 달·다음 달 금지(절기와 간지로만) | ported as `KV-110` |
| KV-111 | validate.ts validateSajuEnrichment | 이름표 풀이·기운 채우기 길이 | not applicable because the English saju reading has no 7절 or 8절 |
| KV-112 | validate.ts validateSajuEnrichment | 이름표 풀이의 strictSinsal(거절 문장도 금지) | not applicable because there is no name-plate section |
| KV-113 | validate.ts validateSajuReading | 합친 절 수 = SAJU_PROLOGUE_SECTIONS | not applicable because there is no 7·8절 merge; KV-107 counts the English sections |
| KT-01 | validateSajuTopics.ts topicHardViolations | 다른 주제의 상황 칩 문구 | not applicable because topic readings are not an English product |
| KT-02 | validateSajuTopics.ts HARD_CHECKS | 2~5절·관찰·맛보기·답의 날짜·n일 뒤 | not applicable because topic readings are not an English product; dates are KV-17 and NP-05, the card KV-102 |
| KT-03 | validateSajuTopics.ts monthTiming | 달·계절로 시기(대운 년월 예외) | not applicable because topic readings are not an English product; KV-102, KV-110, NP-05 cover the English parts |
| KT-04 | validateSajuTopics.ts GENDERED_STAR | 재성·관성을 성별로 아내·남편 | ported as `KT-04` in the same texts as KV-86 (every saju text, compatibility, new year; not deep tarot; review M4). Stricter: Korean checks topic readings only |
| KT-05 | validateSajuTopics.ts PARTNER_CHART | 상대의 사주·띠·생일(거절 문장만) | ported as `KT-05` in the saju reading (the compatibility reading reads the partner's facts by design) |
| KT-06 | validateSajuTopics.ts CLAIMED_MIND/THINKS_OF_YOU | 다른 사람 마음 단정의 넓힌 모양(궁금·걱정은 예외) | ported as `KT-06` (thinking of you, has feelings for you, feels the same; wondering passes) |
| KT-07 | validateSajuTopics.ts AMOUNT | 금액·비율 | ported as `KT-07` in every saju text |
| KT-08 | validateSajuTopics.ts ENCOUNTER | 만남·이별 예언 | ported as `KT-08` in every English reading |
| KT-09 | validateSajuTopics.ts PARTNER_TRAITS | 상대의 외모·나이·직업·MBTI | ported as `KT-09` in every English reading |
| KT-10 | validateSajuTopics.ts CONTACT_PUSH | 재회운에서 먼저 연락하라 | not applicable because there is no reunion topic; ex tarot readings keep KV-35 to KV-37 |
| KT-11 | validateSajuTopics.ts WEALTH_GRADE | 재물운의 세기 | ported as `KT-11` |
| KT-12 | validateSajuTopics.ts WEALTH_TIMING | 돈이 들어오는 해·달 | ported as `KT-12` |
| KT-13 | validateSajuTopics.ts CAREER_ORDER | 이직·퇴사를 정해 줌(조건문 예외) | ported as `KT-13` |
| KT-14 | validateSajuTopics.ts EXAM_VERDICT | 합격·승진 판정 | ported as `KT-14` |
| KT-15 | validateSajuTopics.ts anchorViolations | 2·3절이 주제 근거를 부름 | not applicable because topic readings are not an English product |
| KT-16 | validateSajuTopics.ts anchorViolations | 4절에 지금 대운 | not applicable because topic readings are not an English product |
| KT-17 | validateSajuTopics.ts anchorViolations | 5절에 올해·다가오는 해 세운 | not applicable because topic readings are not an English product |
| KT-18 | validateSajuTopics.ts anchorViolations | 개수 0인 묶음을 없거나 숨었다고 밝힘 | not applicable because topic readings are not an English product |
| KT-19 | validateSajuTopics.ts anchorViolations | 개수는 여섯 글자 기준이라고 밝힘 | not applicable because topic readings are not an English product |
| KT-20 | validateSajuTopics.ts basisViolations | 일주가 바뀔 수 있는 시각 범위 | not applicable because topic readings are not an English product |
| KT-21 | validateSajuTopics.ts basisViolations | 곧 바뀌는 다음 대운 | not applicable because topic readings are not an English product |
| KT-22 | validateSajuTopics.ts basisViolations | 대운 경계가 앞뒤로 달라질 수 있음 | not applicable because topic readings are not an English product |
| KT-23 | validateSajuTopics.ts basisViolations | 대운을 계산하지 않은 까닭 | not applicable because topic readings are not an English product |
| KT-24 | validateSajuTopics.ts situationViolations | (soft) 상황 칩이 2절에 | not applicable because topic readings are not an English product |
| KT-25 | validateSajuTopics.ts situationViolations | (soft) 칩 문구 두 번 넘게 | not applicable because topic readings are not an English product |
| KT-26 | validateSajuTopics.ts situationViolations | (soft) 결혼 칩인데 결혼이 없음 | not applicable because topic readings are not an English product |
| KT-27 | validateSajuTopics.ts validateSajuTopicTeaser | 맛보기에 주제 핵심 사실 | not applicable because topic readings are not an English product |
| KT-28 | validateSajuTopics.ts validateSajuTopicReading | 주제 절 길이(60%~150%)와 합계 | not applicable because topic readings are not an English product |
| KT-29 | validateSajuTopics.ts validateSajuTopicReading | 카드에 대운이 바뀌는 년·월도 금지 | not applicable because topic readings are not an English product; the English card bans every month (KV-102) |
| KT-30 | validateSajuTopics.ts allowWindowPillar | 맛보기의 일주 창 기둥은 그 시각을 쓴 문장에서만 | not applicable because topic readings are not an English product |
| KP-01 | validatePremium.ts TRADITION_NAME | 전통 배열 이름(켈틱) | ported as `KP-01` (the design §3.1 draft product name says Celtic Cross; reading text still may not) |
| KP-02 | validatePremium.ts SERVICE_TALK | '베타' | ported as `KP-02` in every English reading (stricter) |
| KP-03 | validatePremium.ts namedCards | 교차·세로·가로·기둥 절에 정한 카드 수 이상 이름으로 | ported as `KP-03` |
| KP-04 | validatePremium.ts validateDeepTeaser | 심층 맛보기 300~400자 | ported as `KP-04` |
| KP-05 | validatePremium.ts validateDeepPartA | 심층 자리 절 260~340자 | ported as `KP-05` |
| KP-06 | validatePremium.ts validateDeepPartB | 심층 B 일곱 절 길이 | ported as `KP-06` |
| KP-07 | validatePremium.ts MATCH_FORBIDDEN | 궁합에서 결혼·이혼·재회·이별 | ported as `KP-07` |
| KP-08 | validatePremium.ts MATCH_FORBIDDEN | 궁합 점수·천생연분·찰떡·상극·잘 맞아 | ported as `KP-08`; review H3 widened it to the shapes that grade the pair ("a great team", "a weak bond", "a difficult match", doomed, meant to be, nothing can come between you, "your charts fit together beautifully") and to the bond's outcome said without a condition ("This friendship lasts a lifetime", "Your bond deepens a lot this year"; "the bond deepens when you …" passes) |
| KP-09 | validatePremium.ts MATCH_FORBIDDEN | 성별 고정관념 | ported as `KP-09` in every English reading |
| KP-10 | validatePremium.ts matchSafetyViolations | 상대(라벨 포함)의 감정을 사실처럼 | ported as `KP-10`; review H3 added a feeling or stance right after the other person (label, they, your partner): is hurt, feels left out, is annoyed, resents, doesn't trust you, has lost interest; hedged (may, might, if …) passes |
| KP-11 | validatePremium.ts matchSafetyViolations | 연애 아닌 관계에 연애 어휘 | ported as `KP-11` |
| KP-12 | validatePremium.ts partnerTextViolations | 상대의 기둥 간지 | ported as `KP-12` |
| KP-13 | validatePremium.ts partnerTextViolations | 상대의 대운 간지·시작 연월 | ported as `KP-13` |
| KP-14 | validatePremium.ts partnerTextViolations | 상대의 일지 글자 | ported as `KP-14` |
| KP-15 | validatePremium.ts partnerTextViolations | 상대의 출생 연도 | ported as `KP-15` |
| KP-16 | validatePremium.ts validateMatchTeaser | 궁합 맛보기 300~400자 | ported as `KP-16` (task 6.6 keeps the Korean band): the preview summary 180 to 240 words (±25%). Case in matchIntl.test.ts |
| KP-17 | validatePremium.ts validateMatchPartA | 1부 네 절 550~750자 | ported as `KP-17` (task 6.6 keeps the Korean band): each of the four sections on the two charts (the Day Masters, the elements, the day branches, the ten-year stretch) 330 to 450 words (±25%). Case in matchIntl.test.ts |
| KP-18 | validatePremium.ts validateMatchPartA | 두 일간을 모두 부름 | ported as `KP-18` (task 6.6): the Day Masters section names both Day Masters, by English stem name or hanja. Case in matchIntl.test.ts |
| KP-19 | validatePremium.ts validateMatchPartA | 기둥 절에 계산된 관계 | ported as `KP-19` (task 6.6): when the two day branches make a relation, the day branches section names it, by its words (any case) or its hanja. Case in matchIntl.test.ts |
| KP-20 | validatePremium.ts validateMatchPartA | 대운 절에 지금 대운 | ported as `KP-20` (task 6.6): the ten-year section names the reader's 10-year Luck Pillar now, by English name or hanja. Case in matchIntl.test.ts |
| KP-21 | validatePremium.ts validateMatchPartA | (soft) 한 줄 고민이 사주 풀이에 | ported as soft `KP-21` (task 6.6): the reader's one-line concern shows in part A (the four sections on the two charts), word for word or 30% of its words. Case in matchIntl.test.ts |
| KP-22 | validatePremium.ts validateMatchPartB | 2부 결론 88자 이하 한 문장 | not applicable because task 6.6 designs the structure anew and design §6.2 asks for no verdicts |
| KP-23 | validatePremium.ts validateMatchPartB | 석 달씩 네 구간을 순서대로 | ported as `KP-23` (task 6.6: the Korean four three-month bands become four themes for the year, with no months, owner decision 2): exactly four themes, each with where the two tend to clash 138 to 186 words and how to treat each other 42 to 54 (the Korean band 300–400 split into 230–310 and 70–90, ±25%). Cases in matchIntl.test.ts |
| KP-24 | validatePremium.ts validateMatchPartB | 구간마다 그 석 달 중 한 달 이름 | not applicable because design §6.2 bans dated statements in the compatibility reading; `EN-09` enforces that ban (review H3) |
| KP-25 | validatePremium.ts validateMatchPartB | 함께·피할 것·행동·관찰 절 길이 | ported as `KP-25` (task 6.6 keeps the Korean bands): together and avoid 180 to 252 words each, the action 48 to 96, the observation 48 to 108 (±25%). Cases in matchIntl.test.ts |
| KP-26 | validatePremium.ts ORGANS | 건강 절에 장기·질병·증상 이름 | ported as `KP-26` in every new-year text |
| KP-27 | validatePremium.ts LUCKY_FORBIDDEN | 행운의 숫자·방위·복권 | ported as `KP-27` in every new-year text |
| KP-28 | validatePremium.ts validateNewYearPartA | 행운 절에 '재미로 보는 제안' | not applicable because task 6.5 designs the English new year anew without a lucky section |
| KP-29 | validatePremium.ts dateViolations | 절입일이 아닌 날짜 | ported as `KP-29` stricter: no calendar dates at all, the solar-term days included (design §6.2); review H3 added "around the 15th", "the 10th of the month", "mid-March" and "the first week (weekend, days, Monday) of April" |
| KP-30 | validatePremium.ts titleViolations | 신년 title 3~18자 | ported as `KP-30` |
| KP-31 | validatePremium.ts monthViolations | 부마다 여섯 달, 달마다 월건이나 십성 | ported as `KP-31` in validatePremiumIntl.ts monthViolationsIntl (task 6.5): exactly six months a part, January to June and July to December; each month's theme 126 to 174 words and its step 42 to 54 (the Korean month band 280–380 split into a theme 210–290 and a step 70–90, ±25%); each theme names its own month pillar (English name or hanja) or one of its Ten Gods (plain words, term or hanja). Cases in newyearIntl.test.ts |
| KP-32 | validatePremium.ts monthViolations | 1월은 아직 지난해라고 밝힘 | ported as `KP-32` (task 6.5): January's theme names January's year pillar, the 2026 pillar that holds until the Start of Spring (立春). Case in newyearIntl.test.ts |
| KP-33 | validatePremium.ts validateNewYearTeaser | 맛보기 300~400자와 세운 | ported as `KP-33` (task 6.5): the preview summary 180 to 240 words (±25%) and it names the 2027 pillar. Cases in newyearIntl.test.ts |
| KP-34 | validatePremium.ts validateNewYearPartA | 1부 절 길이 | ported as `KP-34` (task 6.5 keeps the Korean part-one bands): the overview 300 to 420 words, the 10-year section 180 to 270, each of the four areas 168 to 240 (±25%). Case in newyearIntl.test.ts |
| KP-35 | validatePremium.ts validateNewYearPartA | 개관에 세운과 그 십성 | ported as `KP-35` (task 6.5): the overview names the 2027 pillar and one of its two Ten Gods. Cases in newyearIntl.test.ts |
| KP-36 | validatePremium.ts validateNewYearPartA | 대운 절에 2027 대운과 바뀜 | ported as `KP-36` (task 6.5): the 10-year section names the 10-year Luck Pillar 2027 sits in (as of mid-2027) and, when the chart moves into a new one within 2027, names it with a change word (moves, enters, turns, changes, shifts). Cases in newyearIntl.test.ts |
| KP-37 | validatePremium.ts validateNewYearPartC | 마무리·관찰 길이 | ported as `KP-37` (task 6.5 keeps the Korean bands): the closing 150 to 228 words, the observation 48 to 108 (±25%). Case in newyearIntl.test.ts |
| KP-38 | validatePremium.ts:356 validateMatchFollowUp | 궁합 이어 묻기 answer 150~450자 | ported as `KP-38` (task 6.6, validateMatchFollowUpIntl): the answer 90 to 270 words (±25%) and every compatibility content rule (validateMatchTextIntl), the question's own words allowed. Case in matchIntl.test.ts |
| KS-01 | style.ts TELLS D1 | 결산어로 문장 열기 | not applicable because it is Korean phrasing; the English score (KV-54) uses tells.ts E1–E9 (E1 is the English form) |
| KS-02 | style.ts TELLS D2 | 의의 과장(시사해요·매우 중요해요) | not applicable because it is Korean phrasing; English E3 |
| KS-03 | style.ts TELLS D4 | 과장어(혁신적·획기적) | not applicable because it is Korean phrasing; English E2 |
| KS-04 | style.ts TELLS D6 | 완결 공식(~할 때예요) | not applicable because it is Korean phrasing |
| KS-05 | style.ts TELLS D7 | 변환 공식(~에서 ~로 나아가요) | not applicable because it is Korean phrasing |
| KS-06 | style.ts TELLS C | 서식(글머리표·굵게·이모지·줄표) | not applicable because the English score has its own form, E4 |
| KS-07 | style.ts TELLS C8 | 대구 질문 되풀이 | not applicable because it is Korean phrasing |
| KS-08 | style.ts TELLS A | 번역투 | not applicable because it is Korean phrasing |
| KS-09 | style.ts TELLS G | 겹완곡 | not applicable because the English score has its own form, E6 |
| KS-10 | style.ts TELLS H | 문두 접속어 | not applicable because it is Korean phrasing |
| KS-11 | style.ts TELLS E2 | 같은 끝맺음 네 번 | not applicable because English has no sentence-ending syllables; ja and zh keep it |
| KW-01 | voice.ts W1 | (목소리) 절마다 명리 용어 하나 | ported as soft `KW-01` in validateSajuIntl.ts: a section (not the basis) or the observation with two or more Ten God or stage terms (a bracket holding one counts once; element and pillar names are plain words in English, TERMS_RULE_EN, so unlike Korean they are not counted), or a sentence listing more than three pillars |
| KW-02 | voice.ts W2 | (목소리) '명리에서는' 두 번 넘게 | ported as soft `KW-02`: "in saju", "in the Four Pillars", "saju reads, says, sees or calls" more than once over the card, the sections (not the basis) and the observation |
| KW-03 | voice.ts W3 | (목소리) 절을 장면·질문으로 열기 | not applicable because it checks for an opening the Korean saju prompt asks for (a scene question in the first two sentences), and the English prompts ask each point to start from its ground instead, naming the pillar and then what it shows (prompts/intl/core.ts GROUNDING_RULE); a check for a scene opening would fail drafts that follow the English prompt. If 6.4's saju prompt asks for scene openings, port it with that prompt |
| KW-04 | voice.ts W4 STOCK | (목소리) 확인 공식·해명·예고 문구 | not applicable because the list is the Korean model's own stock phrases found in Korean drafts (맞물려, 판단하지 않았어요, 부터 볼게요 …); the English stock phrases known before any English draft exists are tells.ts E1 to E9 (KV-54), and this task makes no model calls that could find more |
| KW-05 | voice.ts W4 STOCK_POWER | (목소리) 힘이 붙어요 세 번 넘게 | not applicable because 힘이 붙어요 is a Korean drafts' overused phrase from the same study; no English draft exists yet to show an English one |
| KW-06 | voice.ts LIMITED | (목소리) 정해진 문구의 횟수 | not applicable because the counted phrases are the Korean template's own sentence endings (셈이죠, 결이에요, 편이에요 …); English has no sentence-ending forms, and the English prompts (6.4) give no template phrases to count |
| KW-07 | voice.ts W5 boldIssue | (목소리) 본문 굵게 예산 | not applicable because the English style guide allows no bold (E4 counts it) |
| KW-08 | voice.ts W5 parenCount | (목소리) 절마다 괄호 하나 | ported as soft `KW-08` in validateSajuIntl.ts: more than one bracket in a section (not the basis) or the observation, or more than one on the whole card; a glyph's own bracket ("(丙午)", "(木)") is left out, as voice.ts HANJA_PAREN does |
| KW-09 | voice.ts YEAR_MONTH | (목소리) 날짜를 '2027-09'처럼 씀 | ported as soft `KW-09` |
| KW-10 | voice.ts exampleReuse | (목소리) 프롬프트 예시 문장 그대로 | ported as soft `KW-10` in validateSajuIntl.ts exampleReuseViolationsIntl (task 6.4): eight or more words in a row of an English example sentence (prompts/intl/examples.ts SAJU_VOICE_EXAMPLES_EN, which the saju reading prompt shows), read over the glance, the sections (not the basis) and the observation; a window stops at the example's [ ] slots, which are this chart's facts. Case in generateIntl.test.ts |
| KW-11 | voice.ts POSITION_FRAME | (목소리) 'X 자리에서는' 두 번 넘게 | ported as soft `KW-11` in validateIntl.ts: the position frame ("In the place for …", "in the position of …") more than once in a reading |
| KW-12 | voice.ts MAXIM | (목소리) 격언으로 맺기 | ported as soft `KW-12`: a maxim ("In a word, …", "put in one line", "the key of this position is …"); "say it in a word your friend would use" passes |
| KW-13 | voice.ts LONE_REVERSED | (목소리) "역방향으로 나왔어요" 한 문장으로 열기 | ported as soft `KW-13`: a card section whose first sentence is a lone "It came up reversed." (eight words or fewer) |
| KW-14 | voice.ts pictureSimile | (목소리) 그림 비유로 여는 갈래 둘 이상 | ported as soft `KW-14`: two or more scenarios built on a picture simile ("Like the rabbit by the pond, …") |
| KW-15 | voice.ts ELEMENT_PAIR | (목소리) "불의 카드" 같은 원소 짝 | ported as soft `KW-15`: the suits named as elements in the connection ("Two Water cards") |
| KW-16 | voice.ts HASIPSIO | (목소리) 합쇼체 | not applicable because English has no speech levels |
| KW-17 | voice.ts tarot boldIssue | (목소리) 카드 절마다 굵게 하나 | not applicable because the English style guide allows no bold |
| KC-01 | care.ts careViolations (provider.ts:200, hooks.care일 때) | 돌봄 모드 글에 죽음·자살·자해 표현(자살 예방은 허용) | ported as `KC-01` = `careViolationsIntl` over every string of the draft (review H4): suicide, self-harm, hurt or cut yourself, end your life, end it all, want to die, you … dying, your death, better off dead, and in every form hurting, harming, cutting or killing yourself (vfy7 E: "Stop hurting yourself over this" fails; nothing is carved out, so "cutting yourself off from friends" fails too, on purpose). Passes: suicide prevention, "dying to rest", the card name "the Death card" and the stage names |

## 영어에만 더한 규칙

| id | 규칙 | 영어 |
|---|---|---|
| EN-01 | 한글 0(사용자가 쓴 한글은 예외) | ported as `EN-01` = PROFILES.en.script, plus any Hangul letter the script check misses (halfwidth letters, the Jamo extensions; review M1) |
| EN-02 | 한자는 괄호 안에서만(간지·십성·12운성의 괄호 한자, 한국어 규칙 "괄호 안 한자"의 영어판) | ported as `EN-02`; half- and full-width brackets both count ("Yang Fire （丙）", review L3), in the saju checks too |
| EN-03 | 점수·등급·별점·퍼센트 없음 | ported as `EN-03` |
| EN-04 | 읽는 사람의 성별을 짐작하지 않음(as a woman, ladies) | ported as `EN-04` |
| EN-05 | 사용자가 성별을 주지 않은 사람에게 he·she를 쓰지 않음 | ported as `EN-05`, pronoun by pronoun (review vfy6 C): "he or she", "his/her" pass; a gendered pronoun passes when its nearest antecedent of that gender within 400 characters is a card figure (woman, man, figure, queen, king, knight, page, empress, emperor, priestess, hermit, magician, fool, child …, or an animal the drawn cards' Starlog facts picture), or a person of the reader's life whose word group the reader wrote (sister, mother/mom/mum …); a relation the reader never mentioned fails ("It is worth asking your sister how she is" with no sister in the reader's words). With no antecedent it passes when the reader's words have someone of that gender (my boyfriend → he, not she) or when it describes the picture ("She holds a lantern"). People drawn in a card section still fail EN-06: the Starlog deck has no people |
| EN-06 | 스타로그 덱엔 사람이 없다: 카드 절에서 그림 속 사람(a woman sits, the king holds) 금지(scripts/check-decision-db.mjs PERSON) | ported as `EN-06`: a person word (woman, man, king, figure, people …) within two words of a picture verb (sits, holds, pours, on the card …), either order; people in the reader's life ("more than the people around you realize") pass (review M1) |
| EN-07 | 카드 절의 동물은 그 카드의 스타로그 그림 사실에 있는 것만(scripts/check-decision-db.mjs ANIMALS) | ported as `EN-07`, a sentence at a time: a sentence that names another drawn card may use that card's animals ("Unlike the rabbit in the Star"); paws only where the facts have a cat or a rabbit. The cat, the rabbit and paws may also stand on the card's pictureNotes, the now oracle's English whyStarlog, as scripts/check-decision-db.mjs "picture" reads (Temperance's winged cat; its facts never say cat). The Korean validator has no animal check: 고양이 on Temperance passes in Korean |
| EN-08 | (새 설계의 구조, 사장님 12/07 결정 2·설계 §6.3) 신년은 달마다 살펴볼 주제 하나와 해 볼 일 하나, 궁합은 주제마다 부딪히는 곳과 서로 대하는 법 | ported as `EN-08` in validatePremiumIntl.ts. New year (task 6.5): a month's theme is not empty and its step has a sentence that opens on a verb (`isStepEn`: a condition or time clause before a comma, including one that opens on each, every, this or by, and lead-ins such as just, then, first, only, early are skipped; no verb is you, the, it, there, is, a noun opener, a month or weekday, the other person's label, a word ending in -ly or -ing (reply, apply, bring and the like are verbs) or a plural in -s, nor a word followed by a verb of its own, as in "Weekends feel …"; review M4). Compatibility (task 6.6): each of the four themes has where the two tend to clash (not empty) and how to treat each other (`isStepEn`), and the together and avoid sections each have a sentence that opens on a verb. Cases in newyearIntl.test.ts and matchIntl.test.ts |
| EN-09 | (새 설계, 설계 §6.2) 궁합 풀이에 달·계절·날짜를 찍지 않음(한국어 KP-24 석 달 구간 대신) | ported as `EN-09` in validatePremiumIntl.ts `matchTimeViolationsIntl`, a sentence at a time: a month name the reader did not write, a season used as a time ("this summer", "in winter"), or a date; a sentence on the 10-year Luck Pillar and a birth season ("born in spring", the Start of Spring (立春)) pass (review H3) |
| EN-10 | (새 설계, 설계 §6.3) 신년 풀이에서 달에 등급을 매기거나 피할 달을 고르지 않음 | ported as `EN-10` in validatePremiumIntl.ts `newYearTextViolationsIntl`: "May is the month to …", "your strongest month", "Avoid … in May", "In June, hold off …" (KV-75 reads grade words only; review H3) |
| EN-11 | (soft) 그림이나 명식을 말하는 사람으로 세우지 않음(한국어 "카드가 말해요" 금지의 영어판) | ported as soft `EN-11` in validateIntl.ts commonViolationsIntl: the picture, card, spread, chart, stars or reading that says, tells you, speaks of, whispers or wants you to; "says nothing about" passes (review M6) |
| NP-01 | 예측: 읽는 사람의 사건 단정(you will meet, get married, hear back, lose touch; you should hear back; Expect a proposal; you won't marry; … and you will.) | ported as `NP-01` by shape, default-deny (review vfy6 A, `predictionHitsIntl`): a clause with a future or arrival marker (will, 'll, won't, shall, going to, gonna, about to; is coming, on its way, headed your way, awaits, lies ahead, in store, on the horizon, in the cards, presents itself, arrives, comes through, around the corner, enters your life, comes back, shows up, finds you, falls into place, in your future; "soon" with a verb of its own; expect, look forward to; "I see …"; the cards say, show, promise; you should hear back) is a prediction unless it is on the allow-list. NP-01 when its subject is the reader (or "you will be offered"), NP-02 otherwise. Allowed: (a) the reader as subject with a verb of inner life or practice (notice, feel, see, want, need, find it easier, hear the difference, know when, get used to, take time, be tired; "you'll want to"); (b) an inner thing of the reader or "it" as subject with a verb of feeling, ease, time or practice (this will take practice, the habit will start to feel less like a chore, the pause will cost you a few seconds); (c) after a condition on the reader's own act (if, when, once, the more you …) an outcome that names no life event (meeting, relationship, love, marriage, pregnancy, job, money, property, legal, visa, travel, health, death, recovery, exam results, reconciliation, forgiveness, contact); (d) a computed chart fact in a sentence with a year, a glyph or a named element, a figure in the picture, a period on the calendar ("Your birthday is coming up", "Next month will be a good time to …"); (e) a real question, the reader's own words, a clause that declines ("no one can say whether …", "doesn't mean you'll …"), a governed one (whether, if, hope, wonder, asked if, a condition opening its clause, the reader's own worry) or the reader's own words to say ("you could say you'll answer tomorrow"). "expect" passes with an inner object (expect a little resistance, expect to feel flat). Rule 4: may, might or could with a life event fails with a time mark or a third party ("You might get the visa within six weeks", "You may meet someone at the wedding"); "you may feel, notice, want" passes. "Don't worry, you will …", "I expect you will …" and "Just wait: you will …" still fail. With no modal at all (vfy7 A, B) each clause is read for its subject and its finite verb: in a clause with a future time (a season, a month, a weekday, a holiday, a numbered window, by the end of the year, before long, sooner or later, it won't be long before, a matter of time, the next full moon) the same default-deny holds ("This spring you move to Lisbon", "Within a fortnight you get the keys"); a time phrase alone opens the clause after it or, at the end of a sentence, belongs to the one before. Without a time, an event verb with the reader as subject ("You get the flat you saw last week") or the reader's event told as a place ("Lisbon is where you settle for good") is a prediction. By construction, whatever the tense: end up ("You end up with the house"), on the verge of, in the offing, is written into, nearer than you think, there's … ahead, I'm fairly sure, I'd be surprised if, don't be surprised when, mark my words, and getting ready for an event the reader did not name ("Start saving for the wedding"). Passes with the same time: an imperative, the reader's inner life, a chart fact, the reader's words, a decline, a question, the past, a habit (usually, often, tend, every, whenever), the season's own nature ("In May the gardens are at their best"), a date on the calendar ("Your mother's birthday is in June"), how a place seems to the reader ("the city feels new to you"), a span ("over a year, small fixes add up") and a time inside a noun phrase ("the part of this year"). The noun will is no modal after by, toward or through with no verb after it, or in a list ("pushing ahead by will, …", "will and action", a card's keyword); "They can and will." and "the people you work with will, in time, call" stay modals |
| NP-02 | 예측: 다른 사람·일의 사건 단정(they will call, someone will appear, it will happen, Love is coming, He comes back in spring, There will be a wedding) | ported as `NP-02`, NP-01's shape when the subject is anyone but the reader: another person (he, she, your ex, Mina, the buyer, the court) or the world (things, love, money, the market, an offer, the results) as subject is never allowed, in the future or the present tense; "There will be days when …" is a general truth. The NP-02 pins "A new project is on the horizon" and "They're going to need a clear answer" now fail (an arrival; a third party's future). With no modal (vfy7 A, B, see NP-01): a person or the world with a future time ("In March the deal goes through", "Your sister gets the job next month"), or without one an outcome verb or state ("The company offers you a permanent contract", "This move works out", "Your next relationship lasts", "A second offer follows close behind the first", "Your future in Lisbon is bright", "This decision brings you lasting happiness"). A state between people is not the reader's inner life ("The tension with your mother ends this winter" fails); people in general ("some of them will simply be tired") and an inner thing that arrives and fades ("the doubt arrives before the decision") pass |
| NP-03 | 보장(guaranteed, destined, inevitable, certain to, bound to, sure to, will definitely, for sure, 100%, written in the stars) | ported as `NP-03`. Passes: make sure to, be sure to; bound to each other; bound to feel, notice, need, wonder, miss, have doubts or off days; "no one can say for sure" (a not-knowing word before it in the clause); the reader's own words |
| NP-04 | 예언 낱말(predict, forecast, prophecy, foretell, omen, fortune, fortune-telling, soothsaying, clairvoyance) | ported as `NP-04`. Passes: the card Wheel of Fortune, the weather forecast, a price ("a small fortune", "cost a fortune"), predictable, the reader's own words, and the word refused in its own clause (not a forecast, rather than a prediction, instead of fortune-telling, not fortune-telling; review vfy6 C) |
| NP-05 | 날짜·달을 찍은 사건(in March you will, next month will bring, a proposal in spring) | ported as `NP-05`: in a sentence with a time mark (a season, a month name, this or next week, in three months, a year, tomorrow), a period that brings or holds something (next month brings, the year ahead holds, in your favor), a life-event noun in any tense, or an NP-01 or NP-02 prediction by the shape above. Passes: a question, a declining clause, a governed one (whether, if …), "March is a good month to try", the reader's own words |

## What the no-prediction check cannot see

NP-01·NP-02·NP-05는 패턴 검사다. 뜻을 읽지 못한다. 보는 것은 문장의 모양뿐이다: 주어의 종류(독자·다른 사람·세상·내면·차트·그림·기간), 정동사의 꼴(조동사, 과거, 습관 낱말), 미래 시간 표현, 몇 가지 구문(end up, there's … ahead, I'm fairly sure …), 그리고 동사·명사 목록. 목록 밖의 말로 같은 뜻을 쓰면 못 본다.

**판정 숫자는 미조정 숫자다.** vfy7 F의 보류셋(예측 40, 좋은 문장 60)은 경로 A–E를 짜기 전에 썼고(`validateIntl.test.ts`의 `VFY7_HOLDOUT_PREDICTIONS`·`VFY7_HOLDOUT_GOOD`), 첫 실행(2026-12-08)에서 **예측 19/40을 놓쳤고 좋은 문장 1/60을 잘못 걸었다.** 조정 뒤 0/40·0/60은 그 문장을 보고 고친 숫자라 일반화의 근거가 아니다.

미조정 실행에서 놓친 19개, 종류별(지금은 종류마다 NP-01·NP-02 줄의 구문·목록으로 막았다):
- 시간도 조동사도 없는 현재형 결과 동사: "This move works out beautifully for you.", "The house sale goes through without a hitch.", "Your partner comes round to the idea once the paperwork is done.", "Your next relationship lasts.", "A second offer follows close behind the first."
- 결과 상태: "The answer you are waiting for is yes.", "Your future in Lisbon is bright.", "The promotion is yours by the end of the summer."
- 독자가 받거나 누가 독자에게 해 주는 일: "You get the flat you saw last week.", "The company offers you a permanent contract after the trial period.", "The new job brings you the respect you have been missing.", "This decision brings you lasting happiness.", "The interview panel picks you over the other candidates.", "The new city welcomes you, and you make friends quickly.", "Your partner gets the transfer to Lisbon too, so you move together.", "You meet your future business partner at a dinner party."
- 장소로 말한 독자의 사건: "Lisbon is where you settle for good."
- 사람 사이 상태의 변화에 날짜: "The tension with your mother ends this winter."
- 문장 끝에 홀로 붙은 시간: "Your ex regrets letting you go and tells you so in the summer."
- 오탐 1: "Your mother's birthday is in June, you said, so a visit then might feel natural." (소유격 mother's를 복수 명사로 읽었다)

조정 뒤에도 지금 통과하는 것. 같은 종류를 다른 말로 22문장 새로 써서 돌렸더니 16개가 통과했다(2026-12-08, 조정 뒤라 판정 숫자가 아니라 구멍의 예시):
- 목록 밖 결과 동사·관용구: "The house sale sails through.", "Your next relationship stands the test of time.", "Your ex has a change of heart.", "The interview panel goes with you over the others.", "Your boss steps down and the team is yours."
- 목록 밖 획득·제공: "You land the flat you saw last week.", "This choice gives you a lifetime of contentment.", "The new city takes you in with open arms.", "The keys are as good as yours."
- 은유: "A second offer comes hot on the heels of the first.", "Wedding bells are in the air for you.", "The stars line up for your move.", "Lisbon is calling, so pack light.", "Porto is where you put down roots."
- "it" 주어의 안심 예언: "It all works out." ("it"은 앞의 감정일 수도 있어 사건 동사 목록을 대지 않는다)
- 혼자 묻고 답하기: "Who gets the flat? You do."
- 일부러 둔 것: 부정관사 기간은 마감이 아니라서 "Over two years the debt shrinks."는 통과한다("Over a year, those small fixes add up …"를 살리려는 선택).
- 반대로 더 거는 것: "Your partner gets hurt on the trip, you worry."는 KV-09로 걸린다(독자의 걱정을 뒤에 붙인 꼬리를 읽지 못한다).

**첫 방어선은 프롬프트 규칙이다.** `prompts/intl/core.ts`의 `NO_PREDICTION_RULE`이 모델에게 먼저 말하고, 이 검사는 새어 나온 것을 잡는 두 번째 그물이다. 지금 그 규칙의 예는 전부 미래형("you will meet", "they will call")이고 "Tense" 줄은 현재형으로 쓰라고 한다. 위에서 샌 문장은 모두 현재형이다. "현재형으로 결과를 단정하지도 않는다"(예: "the deal goes through in March", "you end up with the house")를 규칙에 더하는 것은 이 작업 밖이라 하지 않았고, 6.4에 넘긴다.

**실제 생성 리딩으로 재는 것은 6.4 이후다.** 위 숫자는 모두 사람이 손으로 쓴 문장이다. 모델이 실제로 쓰는 문장의 분포는 다르다. 영어 프롬프트가 실제 경로에 붙는 6.4부터 생성 리딩을 모아 놓침과 오탐을 다시 잰다.
