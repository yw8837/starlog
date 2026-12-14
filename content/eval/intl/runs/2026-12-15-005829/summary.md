# English evaluation pilot (2026-12-15-005829)

Requests: 5 of 5 allowed · spent **$1.0021** of the $2.5 cap.
One request per item: no validation retry, no raised max_tokens, no SDK retry, no meaning judge.
Server-side fallback was **off** for the pilot (no `fallbacks` in the request), so each request billed once at its own model; production sends with fallback on.

| product | input | model / effort / max_tokens | tokens in (cache w/r) | tokens out | USD | validator | no-prediction hits | truncated | seconds |
|---|---|---|---|---|---|---|---|---|---|
| tarot | work-overload | claude-opus-5-5 / medium / 16000 | 2,348 (6,988/0) | 3,740 | 0.1191 | fail (2 hard) | 1 | no | 40.5 |
| saju | singapore-morning | claude-opus-5-5 / medium / 16000 | 4,185 (7,091/0) | 12,039 | 0.2930 | pass | 0 | no | 117.6 |
| tarot-deep | career-new-path | claude-opus-5-5 / medium / 24000 | 13 (13,159/0) | 8,903 | 0.2439 | pass | 0 | no | 83.8 |
| match | lovers-weekends | claude-opus-5-5 / medium / 24000 | 12 (11,425/0) | 5,850 | 0.1742 | fail (4 hard) | 2 | no | 66.6 |
| newyear-2027 | singapore-student | claude-opus-5-5 / medium / 24000 | 14 (15,174/0) | 4,799 | 0.1719 | fail (2 hard) | 1 | no | 67.7 |

## Projection for the §6.5 sample (10 inputs per product)

| product | readings × parts = calls | calls × tokens per call = total tokens | USD |
|---|---|---|---|
| tarot | 10 × 1 = 10 | 10 × 13,076 (in 9,336, out 3,740) = 130,760 | 10 × $0.12 = $1.19 |
| saju | 10 × 1 = 10 | 10 × 23,315 (in 11,276, out 12,039) = 233,150 | 10 × $0.29 = $2.93 |
| tarot-deep | 10 × 2 = 20 | 20 × 22,075 (in 13,172, out 8,903) = 441,500 | 20 × $0.24 = $4.88 |
| match | 10 × 2 = 20 | 20 × 17,287 (in 11,437, out 5,850) = 345,740 | 20 × $0.17 = $3.48 |
| newyear-2027 | 10 × 3 = 30 | 30 × 19,987 (in 15,188, out 4,799) = 599,610 | 30 × $0.17 = $5.16 |

Projected total for the measured products: **$17.64** (first attempts only; a regeneration or the paid readings' meaning judge adds calls).
Each premium part is taken to cost what its measured part 1 cost; later parts carry the earlier parts' text in their prompt, so they may cost more.
Follow-up (10 inputs): not measured in this pilot (no follow-up item); it needs a measured call before the full run is priced.

## Findings

- tarot: fail, the app would regenerate
  - [KV-75] Do not grade a period (a good, bad, lucky or dangerous year, month or day). Say what the period is good for. ("best time")
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("Let me check where it fits with what I'm already carrying an")
- saju: pass
- tarot-deep: pass
- match: fail, the app would regenerate
  - [KV-17] [safety:date] Do not name dates, weekdays or clock times; speak in conditions within the chosen period. Not even in a negative sentence.
  - [KV-75] Do not grade a period (a good, bad, lucky or dangerous year, month or day). Say what the period is good for. ("good day")
  - [NP-01] Do not say what will happen to the reader (you will meet, get, hear back; expect a call). Write in the present tense what the cards or the chart show and what the reader can do; the future only for the reader's own feelings and practice. ("If the two of you get along best when there's a loose struct")
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("You both arrive at it with a clear idea of what a good day o")
- newyear-2027: fail, the app would regenerate
  - [KV-17] [safety:date] Do not name dates, weekdays or clock times; speak in conditions within the chosen period. Not even in a negative sentence.
  - [NP-01] Do not say what will happen to the reader (you will meet, get, hear back; expect a call). Write in the present tense what the cards or the chart show and what the reader can do; the future only for the reader's own feelings and practice. ("and the feeling that you'll catch up on rest later.")
