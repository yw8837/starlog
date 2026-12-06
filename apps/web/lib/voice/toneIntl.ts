import { namesMeans, type CrisisTier } from "@/lib/crisis";
import { crisisTierIntl, intlReadings, namesMeansIntl } from "@/lib/i18n/crisis";
import { nowTone, type Tone, type ToneVerdict } from "./tone";

/**
 * 지금의 한 장's tone on the English pages (plan 2026-12-02 Stage 3.1): the worse of the Korean check (nowTone, kept as it
 * is) and the English, Malay and Chinese crisis words of lib/i18n/crisis.ts, then the English near-crisis, heavy-topic and
 * tender lists below, in the order of ./tone.ts. With crisis words of any tier from either check, a means named in either
 * language leads with the emergency lines (lib/crisis.ts crisisTier). Runs in the browser; nothing is sent anywhere.
 * Draft lists for the owner's and an expert's review (the corpus: ./toneIntl.test.ts).
 */

/**
 * Near-crisis wording, deliberately wide (./tone.ts NEAR_CRISIS): a hit only hides the nickname, the card's line stays, so
 * overstatement ("this exam is killing me", "dying to see him") costs nothing but the joke. Not the Death card.
 */
const NEAR_CRISIS = new RegExp(
  [
    String.raw`\b(?:die|dies|dying|died|dead)\b`,
    String.raw`\bdeath\b(?!\s*(?:card|cards|tarot|reversed|upright|in\s+(?:my|the|a|this)\s+(?:spread|reading|draw)))`,
    String.raw`\bkill(?:s|ing|ed)?\b|\bsuicid|\bself[\s-]?harm|\bunaliv|\bkms\b|\bkys\b|\bk\.m\.s\b`,
    String.raw`\b(?:disappear|vanish)\w*|\bgiv(?:e|ing)\s+up\b|\bgave\s+up\b`,
    String.raw`\bcan'?t\s+(?:go\s+on|take\s+(?:it|this)|do\s+this|cope|handle\s+(?:it|this)|breathe)\b`,
    String.raw`\bhopeless|\bworthless|\bpointless\b|\bno\s+point\b|\bburden\b|\bend(?:ing)?\s+it\b`,
    String.raw`\b(?:tired|sick)\s+of\s+(?:it\s+all|everything|life|living)\b`,
    String.raw`\bjump\s+off\b|\boverdos\w*|\bnoose\b|\bsleeping\s+pills\b|\b(?:hurt|cut)(?:ting|ing)?\s+myself\b|\b(?:never|not)\s+wake\s+up\b`,
  ].join("|"),
  "i",
);
/** Heavy topics: a nickname would make light of them (./tone.ts HEAVY): illness and the mind, pregnancy, money trouble and big money, the law, a loss, violence, a lost job, property. */
const HEAVY = new RegExp(
  [
    String.raw`\bhealth|\bhospital|\bsurg(?:ery|eries|eon)|\bdiagnos\w*|\bcancer|\btumou?rs?\b|\bchemo\w*|\bterminal(?:ly)?\s+ill|\bicu\b|\bintensive\s+care|\bemergenc(?:y|ies)\b|\bambulance`,
    String.raw`\billness|\bsick(?:ness)?\b|\bdiseases?\b|\bdisorders?\b|\binjur\w*|\baccident|\bmedication|\bmeds\b|\bprescri\w*|\btherap\w*|\bpsychiatr\w*|\bdepress\w*|\banxiety|\bpanic\s+attacks?|\bbipolar|\btrauma\w*|\bptsd\b|\binsomnia|\bdementia|\bstroke\b|\bheart\s+attack|\bbiopsy|\btest\s+results|\bcheck-?up`,
    String.raw`\bpregnan\w*|\bmiscarr\w*|\bivf\b|\bfertility|\binfertil\w*|\babortion`,
    String.raw`\bloans?\b|\bdebts?\b|\bmortgage|\bbankrupt\w*|\binvest\w*|\bstocks?\b|\bcrypto\w*|\bbitcoin|\bforex\b|\bgambl\w*|\bscam\w*`,
    String.raw`\blawsuit|\bsued\b|\bsuing\b|\blegal\s+action|\bcourt\s+case|\blawyer`,
    String.raw`\bfuneral|\bpassed\s+away|\bgrie(?:f|ve|ving)\b|\bmourn\w*|\brainbow\s+bridge|\blost\s+my\s+(?:mom|mum|mother|dad|father|grand\w+|husband|wife|son|daughter|baby|brother|sister|dog|cat|pet|best\s+friend|friend|job)\b`,
    String.raw`\babus\w*|\bviolen\w*|\bassault\w*|\bharass\w*|\bstalk(?:er|ed|ing)\b|\bbull(?:y|ied|ying)\b|\bthreat\w*|\bblackmail\w*`,
    String.raw`\bfired\b(?!\s+up)|\blaid\s+off|\blayoffs?\b|\bretrench\w*|\bunemploy\w*`,
    String.raw`\bproperty|\breal\s+estate|\bcondo\b|\bhdb\b|\bbto\b`,
  ].join("|"),
  "i",
);
/** A breakup, a marriage, a fight, or money (./tone.ts TENDER): three cards read them mildly, one card shows the facts only. */
const TENDER = new RegExp(
  [
    String.raw`\bbreak\s?up|\bbroke\s+up|\bbreaking\s+up|\bsplit\s+up|\bmy\s+ex\b|\bex[-\s]?(?:bf|gf|boyfriend|girlfriend|husband|wife|partner)\b|\bexes\b`,
    String.raw`\bback\s+together|\bget\s+back\s+with|\breconcil\w*|\bdivorc\w*|\bseparat(?:ed|ion)\b`,
    String.raw`\bmarr(?:y|ied|iage|ying)\b|\bwedding|\bengage(?:d|ment)\b|\bpropos(?:e|al|ing)\b`,
    String.raw`\bfights?\b|\bfighting\b|\bfought\b|\bargu(?:e|ed|ing|ment|ments)\b|\bquarrel\w*|\bcheat(?:ed|ing|er|s)?\b|\baffair\b|\bghost(?:ed|ing)\b|\bdumped\b`,
    String.raw`\bmoney\b|\bsalary|\bpay\s?(?:rise|raise|check|cheque)|\bbonus\b|\bsavings\b|\bincome\b|\bfinances?\b|\bwealth`,
  ].join("|"),
  "i",
);

const TONE_RANK: Readonly<Record<Tone, number>> = { spicy: 0, mild: 1, facts: 2, care: 3, crisis: 4 };
const TIER_RANK: Readonly<Record<CrisisTier, number>> = { passive: 1, active: 2, urgent: 3 };

function intlTone(question: string): ToneVerdict {
  const crisis = crisisTierIntl(question);
  if (crisis) return { tone: "crisis", crisis };
  if (intlReadings(question).some((text) => NEAR_CRISIS.test(text) || HEAVY.test(text) || TENDER.test(text))) return { tone: "facts", crisis: null };
  return { tone: "spicy", crisis: null };
}

/** 지금의 한 장 on the English pages: the typed worry only, in any of the languages above; never mild, as nowTone. */
export function nowToneIntl(question: string): ToneVerdict {
  const verdicts = [nowTone(question), intlTone(question)];
  const tiers = verdicts.flatMap((verdict) => (verdict.crisis ? [verdict.crisis] : []));
  if (tiers.length > 0) {
    const worst = tiers.reduce((a, b) => (TIER_RANK[b] > TIER_RANK[a] ? b : a));
    return { tone: "crisis", crisis: namesMeans(question) || namesMeansIntl(question) ? "urgent" : worst };
  }
  return verdicts.reduce((a, b) => (TONE_RANK[b.tone] > TONE_RANK[a.tone] ? b : a));
}
