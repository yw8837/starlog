# English evaluation pilot (2026-12-14-173147)

Requests: 5 of 5 allowed · spent **$1.0068** of the $2.5 cap.
One request per item: no validation retry, no raised max_tokens, no SDK retry, no meaning judge.
Server-side fallback was **off** for the pilot (no `fallbacks` in the request), so each request billed once at its own model; production sends with fallback on.

| product | input | model / effort / max_tokens | tokens in (cache w/r) | tokens out | USD | validator | no-prediction hits | truncated | seconds |
|---|---|---|---|---|---|---|---|---|---|
| tarot | work-overload | claude-opus-5-5 / medium / 16000 | 2,349 (6,721/0) | 6,286 | 0.1687 | fail (1 hard) | 1 | no | 62.9 |
| saju | singapore-morning | claude-opus-5-5 / medium / 16000 | 4,185 (6,740/0) | 10,839 | 0.2672 | fail (3 hard) | 3 | no | 105.4 |
| tarot-deep | career-new-path | claude-opus-5-5 / medium / 24000 | 13 (12,838/0) | 9,621 | 0.2567 | fail (1 hard) | 1 | no | 88.8 |
| match | lovers-weekends | claude-opus-5-5 / medium / 24000 | 12 (11,032/0) | 4,533 | 0.1459 | fail (3 hard) | 2 | no | 55.6 |
| newyear-2027 | singapore-student | claude-opus-5-5 / medium / 24000 | 14 (14,853/0) | 4,700 | 0.1683 | fail (1 hard) | 0 | no | 52.1 |

## Projection for the §6.5 sample (10 inputs per product)

| product | readings × parts = calls | calls × tokens per call = total tokens | USD |
|---|---|---|---|
| tarot | 10 × 1 = 10 | 10 × 15,356 (in 9,070, out 6,286) = 153,560 | 10 × $0.17 = $1.69 |
| saju | 10 × 1 = 10 | 10 × 21,764 (in 10,925, out 10,839) = 217,640 | 10 × $0.27 = $2.67 |
| tarot-deep | 10 × 2 = 20 | 20 × 22,472 (in 12,851, out 9,621) = 449,440 | 20 × $0.26 = $5.13 |
| match | 10 × 2 = 20 | 20 × 15,577 (in 11,044, out 4,533) = 311,540 | 20 × $0.15 = $2.92 |
| newyear-2027 | 10 × 3 = 30 | 30 × 19,567 (in 14,867, out 4,700) = 587,010 | 30 × $0.17 = $5.05 |

Projected total for the measured products: **$17.46** (first attempts only; a regeneration or the paid readings' meaning judge adds calls).
Each premium part is taken to cost what its measured part 1 cost; later parts carry the earlier parts' text in their prompt, so they may cost more.
Follow-up (10 inputs): not measured in this pilot (no follow-up item); it needs a measured call before the full run is priced.

## Findings

- tarot: fail, the app would regenerate
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("another request arrives while you're halfway through one car")
- saju: fail, the app would regenerate
  - [NP-01] Do not say what will happen to the reader (you will meet, get, hear back; expect a call). Write in the present tense what the cards or the chart show and what the reader can do; the future only for the reader's own feelings and practice. ("and you come back the next morning with a solution, which is")
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("and the notes on the 10 years and this year describe themes ")
  - [NP-05] Do not put an event on a date, a month, a season or a numbered window. A period may carry a theme and a step to try. ("It also does not cover health, money decisions or legal ques")
  - [style] [KV-104] What the reader told us does not show: In a relationship. Choose scenes and experiments for their situation.
- tarot-deep: fail, the app would regenerate
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("Your current job gives you footing,")
- match: fail, the app would regenerate
  - [NP-01] Do not say what will happen to the reader (you will meet, get, hear back; expect a call). Write in the present tense what the cards or the chart show and what the reader can do; the future only for the reader's own feelings and practice. ("Two Metal-heavy people tend to hold their positions cleanly ")
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("and Arif might arrive with a firm picture too, just a differ")
  - [KP-10] The other person's feelings are stated as fact ("A phase in its last stretch can carry a sense of wrapping th"). Speak of temperament, mood and signs the reader can check.
- newyear-2027: fail, the app would regenerate
  - [EN-03] No scores, ratings, grades, stars or percentages. ("grades")
