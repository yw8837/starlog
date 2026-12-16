# English evaluation pilot (2026-12-16-024903)

Requests: 4 of 5 allowed · spent **$0.8484** of the $1.5 cap.
One request per item: no validation retry, no raised max_tokens, no SDK retry, no meaning judge.
Server-side fallback was **off** for the pilot (no `fallbacks` in the request), so each request billed once at its own model; production sends with fallback on.

| product | input | model / effort / max_tokens | tokens in (cache w/r) | tokens out | USD | validator | no-prediction hits | truncated | seconds |
|---|---|---|---|---|---|---|---|---|---|
| tarot | work-overload | claude-opus-5-5 / medium / 16000 | 2,348 (7,024/0) | 4,747 | 0.1395 | fail (2 hard) | 1 | no | 52.1 |
| saju | singapore-morning | claude-opus-5-5 / medium / 16000 | 4,185 (7,132/0) | 9,425 | 0.2409 | fail (1 hard) | 1 | no | 92.0 |
| tarot-deep | career-new-path | claude-opus-5-5 / medium / 24000 | 13 (13,232/0) | 9,277 | 0.2518 | pass | 0 | no | 94.0 |
| match | lovers-weekends | claude-opus-5-5 / medium / 24000 | 12 (11,502/0) | 7,938 | 0.2163 | pass | 0 | no | 78.4 |
| newyear-2027 | singapore-student | claude-opus-5-5 / medium / 24000 | 0 (0/0) | 0 | 0.0000 | skipped: cap | - | no | - |

## Projection for the §6.5 sample (10 inputs per product)

| product | readings × parts = calls | calls × tokens per call = total tokens | USD |
|---|---|---|---|
| tarot | 10 × 1 = 10 | 10 × 14,119 (in 9,372, out 4,747) = 141,190 | 10 × $0.14 = $1.39 |
| saju | 10 × 1 = 10 | 10 × 20,742 (in 11,317, out 9,425) = 207,420 | 10 × $0.24 = $2.41 |
| tarot-deep | 10 × 2 = 20 | 20 × 22,522 (in 13,245, out 9,277) = 450,440 | 20 × $0.25 = $5.04 |
| match | 10 × 2 = 20 | 20 × 19,452 (in 11,514, out 7,938) = 389,040 | 20 × $0.22 = $4.33 |

Projected total for the measured products: **$13.16** (first attempts only; a regeneration or the paid readings' meaning judge adds calls).
Each premium part is taken to cost what its measured part 1 cost; later parts carry the earlier parts' text in their prompt, so they may cost more.
Not measured in this run (skipped or failed without a bill): newyear-2027.
Follow-up (10 inputs): not measured in this pilot (no follow-up item); it needs a measured call before the full run is priced.

## Findings

- tarot: fail, the app would regenerate
  - [EN-03] No scores, ratings, grades, stars or percentages. ("ranked")
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("Watch whether, the next time something new arrives,")
- saju: fail, the app would regenerate
  - [NP-02] Do not say what another person or the world will do (he will forgive you, an offer is coming, prices will rise). Write in the present tense what the cards or the chart show and what the reader can do. ("a colleague proposes a shortcut,")
- tarot-deep: pass
- match: pass
- newyear-2027: INTL_CAP_USD: spent $0.8484 + worst case $0.6723 would pass the cap $1.5
