# English evaluation pilot (2026-12-17-031922)

Requests: 5 of 5 allowed · spent **$1.0228** of the $1.6 cap.
One request per item: no validation retry, no raised max_tokens, no SDK retry, no meaning judge.
Server-side fallback was **off** for the pilot (no `fallbacks` in the request), so each request billed once at its own model; production sends with fallback on.

| product | input | model / effort / max_tokens | tokens in (cache w/r) | tokens out | USD | validator | no-prediction hits | truncated | seconds |
|---|---|---|---|---|---|---|---|---|---|
| tarot | work-overload | claude-opus-5-5 / medium / 16000 | 2,348 (7,424/0) | 3,588 | 0.1183 | fail (1 hard) | 1 | no | 44.6 |
| saju | singapore-morning | claude-opus-5-5 / medium / 16000 | 4,258 (7,632/0) | 10,078 | 0.2568 | fail (1 hard) | 1 | no | 101.0 |
| tarot-deep | career-new-path | claude-opus-5-5 / medium / 24000 | 13 (13,632/0) | 9,493 | 0.2581 | fail (1 hard) | 1 | no | 96.6 |
| match | lovers-weekends | claude-opus-5-5 / medium / 24000 | 12 (11,912/0) | 5,903 | 0.1777 | fail (1 hard) | 1 | no | 66.3 |
| newyear-2027 | singapore-student | claude-opus-5-5 / medium / 24000 | 14 (15,698/0) | 6,674 | 0.2120 | fail (1 hard) | 1 | no | 68.0 |

## Projection for the §6.5 sample (10 inputs per product)

| product | readings × parts = calls | calls × tokens per call = total tokens | USD |
|---|---|---|---|
| tarot | 10 × 1 = 10 | 10 × 13,360 (in 9,772, out 3,588) = 133,600 | 10 × $0.12 = $1.18 |
| saju | 10 × 1 = 10 | 10 × 21,968 (in 11,890, out 10,078) = 219,680 | 10 × $0.26 = $2.57 |
| tarot-deep | 10 × 2 = 20 | 20 × 23,138 (in 13,645, out 9,493) = 462,760 | 20 × $0.26 = $5.16 |
| match | 10 × 2 = 20 | 20 × 17,827 (in 11,924, out 5,903) = 356,540 | 20 × $0.18 = $3.55 |
| newyear-2027 | 10 × 3 = 30 | 30 × 22,386 (in 15,712, out 6,674) = 671,580 | 30 × $0.21 = $6.36 |

Projected total for the measured products: **$18.83** (first attempts only; a regeneration or the paid readings' meaning judge adds calls).
Each premium part is taken to cost what its measured part 1 cost; later parts carry the earlier parts' text in their prompt, so they may cost more.
Follow-up (10 inputs): not measured in this pilot (no follow-up item); it needs a measured call before the full run is priced.

## Findings

- tarot: fail, the app would regenerate
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("A new project arrives anyway")
- saju: fail, the app would regenerate
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("When the doing crowds out the listening, though, a partner c")
  - [style] [KV-104] What the reader told us does not show: Employed, marriage (a sentence or two, to fit the love status). Choose scenes and experiments for their situation.
- tarot-deep: fail, the app would regenerate
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("The test is the habit of waiting for a clear sign instead of")
- match: fail, the app would regenerate
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("Read that way, the first half puts more weight on speaking y")
- newyear-2027: fail, the app would regenerate
  - [NP-01] Do not say what will happen to the reader (you will meet, get, hear back; expect a call). Write in the present tense what the cards or the chart show and what the reader can do; the future only for the reader's own feelings and practice. ("you'll know the scene well:")

## Diagnosis and fix (2026-12-17, recorded after the run; fifth revision)

An independent read of all five readings (critic agent, Opus, read-only) judged every finding above a false positive and found no
missed prediction ("true prediction violations: 0"). Each finding was reproduced on its sentence alone with `predictionHitsIntl`,
then fixed narrowly in `apps/web/lib/ai/validateIntl.ts`. A separate reviewer then tried to slip predictions through each fix, five
times; every leak it found was closed and kept as a test, and the fifth review approved. The fix as it stands (the fifth revision; the
sixth to sixteenth add only the older "chance" holes the fifth to sixteenth reviews found, in the review history below):

| run item | sentence | cause | fix (fifth revision) |
|---|---|---|---|
| tarot | label "A new project arrives anyway" (body "If another task lands, …") | a scenario label read as a statement | `asBranchIntl`: a label whose body opens on if/when/whenever/should/in case is read as "If <label>." only when the label is a piece of work ("a/another/the (new/big/extra/urgent/small/last-minute) project/task/request/deadline/favour/shift/meeting/assignment/chore/errand"); any other label ("Good news arrives", "Everything falls into place") is read as written |
| saju | "…a partner can end up with a problem solved and a feeling still unspoken…" | "end up" with a hedged role subject recorded as another person's outcome | "a/an/any <role> can end up with" + a task-like thing, at most one word of how it stands (solved/fixed/done/unsolved/unfinished/sorted/handled/on their hands), at most "and a (still) feeling/thought/worry/question/wish/need (still) unspoken/unsaid/unheard/unanswered/unshared/unmet", then the clause ends; never will/may/might, never with an ex, crush, lover, date, match, soulmate, stranger, boyfriend, girlfriend, husband, wife, spouse or fiancé(e) as the subject, untimed, no life event, nothing about the reader, and no person (he/she/they/someone) or event in the rest of the sentence |
| tarot-deep | "…instead of going to look for one." | "going to" after a preposition read as a future | "instead of going to" only, set against a gerund in the same clause right after a preposition or keep/avoid/stop ("of waiting … instead of", never a noun such as "the wedding"); untimed, no "you" and no predicted event anywhere in the clause, no person doing it, no life-event or arrival verb after it |
| tarot-deep (after the first fix) | "…not a door about to slam." | a denied image read as an arrival | only in a sentence that frames how to see something ("treat/see/read/take/hold the moment/day/… as"), as the contrast ", not a <door/wall/wave/…> about to <one verb> (shut/open/for good/again/…)" ending the clause and the sentence; no event, no person or relationship word anywhere in the sentence, nothing about the reader after it |
| match | "…the first half puts more weight on speaking your mind…" | a chart period's emphasis not in `TIME_THEME` | `TIME_THEME`: puts/places/lays more/less/extra/most/some weight/emphasis/stress on + one of a short list of -ing verbs (speaking, saying, asking, taking, finding, resting, …) + only your mind/own/voice/needs/limits/view/pace, up, out loud or for yourself, never before he/she/them/someone, news, a person, love, a partner, a soulmate, "the one", dating, romance, a relationship or your ex/partner/crush/boss; and leans toward/into, never before he/she/them/someone, news, a fresh or new start, elsewhere, a move or "your <anything but own>" |
| newyear-2027 | "As a student, you'll know the scene well: …" | an idiom of a remembered scene read as the reader's future | `INNER_YOU`: know the scene/drill, only before "well" or a colon, full stop or end (never a comma, so "…well, by next spring" is read) |

Review history (all reviews read-only, no AI calls):

| round | verdict | what it found | what changed |
|---|---|---|---|
| 1 | REQUEST CHANGES | 6 leaks through the first fixes | second revision; 6 sentences kept as must-catch tests |
| 2 | REQUEST CHANGES | 4 must-fix leaks (going-to with "by …/visit", copular denied images, plan-to-leave, generic good-news labels), the comma after "the scene", "finding your person", and an older leans-toward hole | third revision; 23 sentences and 3 labels kept as tests |
| 3 | REQUEST CHANGES | 1 must-fix ("can end up with a plan for leaving" and 6 more), 2 medium, 2 low | fourth revision; 14 sentences kept as tests. "The noise, instead of going to grow, dies down." also passed before the pilot and is left as it was |
| 4 | REQUEST CHANGES | 1 high (an -ing noun as the subject: "The wedding goes ahead instead of going to be called off"), 1 medium ("making room for a new man"), 2 low (a person or event after an exempted clause) | fifth revision; 11 sentences kept as tests |
| 5 | APPROVE | no new leak in 36 probe sentences; an older hole outside this work: "chance" as the subject itself was read as a "Chances are …" break, so "The chance of meeting someone will grow." passed (the odds sentence it reported is already a hard KV-01 finding in the full check) | sixth revision: `subjectOf` keeps "the/a/your … chance(s)/odds (of/for …)" as the subject; 6 sentences caught and 5 left alone, kept as tests |
| 6 | APPROVE | no new leak in 33 probe sentences, the deleted duplicate check changes nothing; 1 medium: "The chance of a calmer evening will grow as you practise." newly caught | the chance stays the subject only alone or with an event, a life event or a person in its of/for phrase; that sentence kept as a pass test |
| 7 | APPROVE | no new leak or false positive in 19 sentences; an older hole: "The chance of good news will grow next month." (and a reply, a second date, the deal) passed, its event not on any list | the test turned round: the chance stays the reader's inner life only when its of/for phrase ends on a word of the reader's own calm or time (INNER_OBJ: a calmer evening, some rest, a quiet morning); 5 sentences caught and 2 left alone, kept as tests |
| 8 | REQUEST CHANGES | 4 new false positives ("a good night's sleep", "an early night", "a quiet weekend", "a slower pace") and an older leak ("a fresh/new/head start"); low: "a second chance" | up to two words before the calm word, which may also be a night, a weekend or a pace; never a fresh, new, clean or head start; a determiner and one word before "chance" (CHANCE_LEAD); 5 sentences caught and 4 left alone, kept as tests |
| 9 | APPROVE | no new leak; older ones: an occasion before the calm word ("a big day", "a special evening"); low: "Every chance will feel a little easier" newly caught, "a better week at work" | never an occasion (big/special/long-awaited/important/first day, night, evening, weekend, break); "at work" or "at home" may end the phrase; a chance alone may feel, seem or look, undated and with no person; 6 sentences caught and 4 left alone, kept as tests |
| 10 | REQUEST CHANGES | 1 high: that allowance let 8 forecasts through again ("Your chances will look better after the interview", "His chances will look better") | only every/each/some/any/that/this/one/the/no/your chance, only bigger/smaller/easier/harder/lighter/heavier/more/less (than it is, at first), undated; an owner's chances ("your ex's", "the team's") are a subject too; 8 sentences caught and 2 left alone, kept as tests |
| 11 | REQUEST CHANGES | 1 high: "more/less" took any word, so "Your chances will look more promising" and 6 more passed again | "more/less" only before manageable, familiar, natural, doable, daunting, scary, tiring, demanding, ordinary or tempting; an owner's chance may feel smaller; 7 sentences caught and 3 left alone, kept as tests |
| 12 | REQUEST CHANGES | 1 high: with no tail, "Your chances will look bigger." and 7 more passed again; low: "… more natural with practice" | CHANCE_FEELS: feel, seem or look bigger, smaller, easier … only before "than it is", "at first" or "with practice/time"; with no tail only a general chance (every, each, some …) that feels easier, harder, lighter, heavier or more/less manageable …; 7 sentences caught and 1 left alone, kept as tests |
| 13 | REQUEST CHANGES | 1 high: "than they were", "bigger with time" and "look bigger at first" passed (9 sentences); low: "… smaller than it is at first" | bigger or smaller only before "than it is / they are"; "at first" and "with practice/time" only after feel and easier, lighter, more manageable …; 9 sentences caught and 4 left alone, kept as tests |
| 14 | REQUEST CHANGES | 1 high: "Your chances will feel lighter with time." went round the twelfth review's catch | "at first" and "with practice/time" only for a general chance or your one chance, never your chances (the odds); 4 sentences caught and 1 left alone, kept as tests |
| 15 | APPROVE | no new leak; low: "The chances will feel lighter (with time)" passed, as at HEAD | before a plural only every, each or some ("the chances" are the odds; "the odds" is KV-01's); 2 sentences caught and 2 left alone, kept as tests |
| 16 | APPROVE | no new leak; low (since the tenth): "These chances will feel smaller than they are." caught | these and those may stand before a chance that feels bigger or smaller than it is; 2 sentences left alone, kept as tests |
| 17 | APPROVE | none (17 probe sentences as expected) | none |

Each exemption has its near-miss predictions in `apps/web/lib/ai/validateIntl.test.ts` ("the fourth pilot's five"), which still fail.
Offline re-check (`INTL_RUN=2026-12-17-031922,2026-12-16-024903 … scripts/intl-pilot-recheck.test.ts`): 5 of 5 saved first drafts of
this run pass; of the 2026-12-16 run, the four saved drafts pass and newyear-2027 has no saved output (as before). The English AI
tests: 15 files, 2,858 tests pass; `tsc --noEmit` 0 errors (`C:/starlog-ops/r4-check.log`).

What a buyer sees if both drafts still fail: the paid screen shows the credit check (`lib/reading/errors.ts` QUALITY → CREDIT_CHECKING);
the reserved purchase is given back on any failure (`app/api/tarot/reading/route.ts:20-21`, spec 5.4), so it can be opened again.
