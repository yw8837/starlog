import { describe, expect, it } from "vitest";
import EN_BIRTH_CARDS from "@content/i18n/en/birthCards.json";
import { BIRTH_CARDS } from "@/lib/birthCard";
import KB from "@/lib/kb/cards.generated.json";
import { PROFILES } from "../../locale";
import { HANGUL } from "../../locale/script";
import { MODEL_NAMES } from "../../style";
import { STARLOG_EN } from "../../testing/intlFixtures";
import { commonViolationsIntl } from "../../validateIntl";
import { BANNED_WORDS_RULE, CARE_PROMPT_EN, GENDER_RULE, GROUNDING_RULE, INTL_CORE, NO_PREDICTION_RULE, NO_SCORE_RULE, SAFETY_RULE_EN, SERVICE_RULE } from "./core";
import { LENGTH_SCALE_EN, LENGTHS, TOLERANCE_EN, wordBand, wordTarget, words } from "./lengths";
import { MODEL_BLIND_RULE_EN, STYLE_RULES_EN, TERMS_RULE_EN } from "./style";

/** Plan 2026-12-07 task 6.2: the English common prompt blocks (design §6.2, content/i18n/style/en.md). */
const BLOCKS: Record<string, string> = {
  INTL_CORE, CARE_PROMPT_EN, NO_PREDICTION_RULE, NO_SCORE_RULE, BANNED_WORDS_RULE, SAFETY_RULE_EN, GENDER_RULE, GROUNDING_RULE, SERVICE_RULE, MODEL_BLIND_RULE_EN,
  STYLE_RULES_EN, TERMS_RULE_EN,
};

describe("the English prompt blocks", () => {
  it.each(Object.entries(BLOCKS))("%s has no Hangul outside brackets", (_, text) => {
    expect(text.trim().length).toBeGreaterThan(0);
    const outside = text.replace(/\([^)]*\)/g, "");
    expect(Array.from(outside).filter((ch) => HANGUL.test(ch))).toEqual([]);
  });

  it.each(Object.entries(BLOCKS))("%s names no vendor, model or technology", (_, text) => {
    expect(text.match(MODEL_NAMES)?.[0]).toBeUndefined();
  });

  it("the common block carries the no-prediction, no-score, safety, gender, grounding, service, model-blind, style and terms blocks", () => {
    for (const block of [NO_PREDICTION_RULE, NO_SCORE_RULE, BANNED_WORDS_RULE, SAFETY_RULE_EN, GENDER_RULE, GROUNDING_RULE, SERVICE_RULE, MODEL_BLIND_RULE_EN, STYLE_RULES_EN, TERMS_RULE_EN]) {
      expect(INTL_CORE).toContain(block);
    }
  });

  it("the no-prediction block bans event certainty, guarantees, prophecy words and dated events, and asks for conditions and things to try", () => {
    for (const phrase of [/you will meet/i, /will happen/i, /is going to/i, /guaranteed/i, /destined/i, /certain to/i, /predict/i, /forecast/i, /prophecy/i, /fortune/i, /in March you will/i]) {
      expect(NO_PREDICTION_RULE).toMatch(phrase);
    }
    expect(NO_PREDICTION_RULE).toMatch(/condition/i);
    // a period is named by what it is for, never graded, the example included (review vf4 E1)
    expect(NO_PREDICTION_RULE).toMatch(/"a week to try one honest conversation"/);
    expect(NO_PREDICTION_RULE).not.toMatch(/a good week/i);
    expect(NO_PREDICTION_RULE).toMatch(/you may feel/i);
    expect(NO_PREDICTION_RULE).toMatch(/Wheel of Fortune/);
  });

  it("the no-prediction block states the tense rule the validators check (review vfy6 E2)", () => {
    expect(NO_PREDICTION_RULE).toMatch(/present tense about what the cards or the chart show and what the reader can do/i);
    expect(NO_PREDICTION_RULE).toMatch(/future tense only for the reader's own feelings and practice/i);
    expect(NO_PREDICTION_RULE).toMatch(/never say what another person or the world will do/i);
    expect(NO_PREDICTION_RULE).toMatch(/on the horizon/i);
    // The third verification round (2026-12-08): the misses left were present-tense outcomes, which a pattern check reads poorly.
    expect(NO_PREDICTION_RULE).toMatch(/never state an outcome as a fact in any tense/i);
  });

  it("the no-score block bans scores, grades, stars, percentages and good or bad periods", () => {
    for (const word of [/score/i, /grade/i, /star/i, /percent/i, /good month|bad month/i]) expect(NO_SCORE_RULE).toMatch(word);
  });

  it("the care block is its own <care> block, rides apart from the cached common block and names no phone number", () => {
    expect(CARE_PROMPT_EN.startsWith("<care>")).toBe(true);
    expect(CARE_PROMPT_EN.trimEnd().endsWith("</care>")).toBe(true);
    expect(INTL_CORE).not.toContain(CARE_PROMPT_EN);
    expect(CARE_PROMPT_EN).not.toMatch(/\d/);
    expect(CARE_PROMPT_EN).toMatch(/self-harm/i);
  });

  it("the service block bans the word beta and the gender block bans guessing", () => {
    expect(SERVICE_RULE).toMatch(/"beta"/);
    expect(GENDER_RULE).toMatch(/gender/i);
    expect(GENDER_RULE).toMatch(/they/);
  });
});

/** Each hard-banned word class: the validator id, the word the prompt must name, and a sentence the validator fails (review L4). */
const BANNED: ReadonlyArray<readonly [id: string, word: RegExp, sample: string]> = [
  ["KV-02", /\bcertainly\b/i, "You are certainly right to rest."],
  ["KV-02", /\babsolutely\b/i, "You are absolutely right to rest."],
  ["KV-04", /\bfate\b/i, "This is your fate."],
  ["KV-04", /\bdestiny\b/i, "This is your destiny."],
  ["KV-04", /\bmeant to be\b/i, "This was meant to be."],
  ["KV-01", /\bchances\b/i, "Chances are you already know."],
  ["KV-01", /\bodds\b/i, "The odds are in your favor here."],
  ["KV-12", /\bstronger than you think\b/i, "You are stronger than you think."],
  ["KV-11", /\bsometimes\b[^.]*\bother times\b/i, "Sometimes you are bold, and other times you are quiet."],
  ["KV-05", /\beverything happens for a reason\b/i, "Everything happens for a reason."],
  ["KV-05", /\bwhen the time is right\b/i, "Act when the time is right."],
];

describe("the hard-banned words (review L4)", () => {
  it.each(BANNED)("%s: the validator fails %s and the common block names it", (id, word, sample) => {
    const out: string[] = [];
    commonViolationsIntl(sample, "", out);
    expect(out.filter((v) => v.startsWith(`[${id}]`))).not.toEqual([]);
    expect(INTL_CORE).toMatch(word);
  });

  it("TERMS_RULE_EN shows the grim stage names and Ten Gods only in brackets, so a copied example stays a term (KV-66, KV-72)", () => {
    const outside = TERMS_RULE_EN.replace(/\([^)]*\)/g, "");
    expect(outside.match(/\b(?:Death|Sickness|Tomb|Extinction|Decline|Seven Killings|Eating God)\b/g)).toBeNull();
  });
});

/** Korean characters without spaces against English words, over pairs of the same text in both languages. */
const ratioOf = (pairs: ReadonlyArray<readonly [ko: string, en: string]>) => {
  const ko = pairs.reduce((sum, [k]) => sum + k.replace(/\s/g, "").length, 0);
  const en = pairs.reduce((sum, [, e]) => sum + PROFILES.en.measure(e), 0);
  return { ko, en, ratio: en / ko };
};
/** The two hand-made parallel corpora in the repo: the birth cards' lines and the Starlog deck's picture facts. */
const BIRTH_PAIRS = BIRTH_CARDS.flatMap((card) => {
  const en = (EN_BIRTH_CARDS as Record<string, { traits: string[]; asks: string; nudge: string } | undefined>)[card.slug];
  return en ? [[[...card.traits, card.asks, card.nudge].join(" "), [...en.traits, en.asks, en.nudge].join(" ")] as const] : [];
});
const FACT_PAIRS = Object.entries(STARLOG_EN).flatMap(([id, en]) => {
  const ko = KB.cards.find((c) => c.id === id)?.imagery?.decks?.starlog?.facts;
  return ko ? [[ko.map((f) => f.ko).join(" "), en.facts.join(" ")] as const] : [];
});
/** How far the paid scale may sit from a corpus's ratio. */
const SCALE_TOLERANCE = 0.05;

describe("English lengths", () => {
  it("measures the paid scale on the two parallel corpora (review M3: 0.42 wrote English about 30% short)", () => {
    const birth = ratioOf(BIRTH_PAIRS);
    const facts = ratioOf(FACT_PAIRS);
    expect(BIRTH_PAIRS.length).toBe(22);
    expect(FACT_PAIRS.length).toBeGreaterThanOrEqual(3);
    expect(birth.ratio).toBeCloseTo(0.607, 2);
    expect(facts.ratio).toBeCloseTo(0.607, 2);
    expect(Math.abs(LENGTH_SCALE_EN - birth.ratio)).toBeLessThanOrEqual(SCALE_TOLERANCE);
    expect(Math.abs(LENGTH_SCALE_EN - facts.ratio)).toBeLessThanOrEqual(SCALE_TOLERANCE);
  });

  it("leaves the free readings' factor (PROFILES.en.lengthFactor) as it is", () => expect(PROFILES.en.lengthFactor).toBe(0.42));

  it("turns a Korean character count into words with the paid scale (0.6)", () => {
    expect(LENGTH_SCALE_EN).toBe(0.6);
    expect(words(250)).toBe(150);
    expect(words(350)).toBe(210);
    expect(words(2000)).toBe(1200);
    expect(words(75)).toBe(45);
  });

  it("keeps the Korean ±25% tolerance around the word targets", () => {
    expect(TOLERANCE_EN).toBe(0.25);
    expect(wordBand(LENGTHS.cardSection)).toEqual([Math.floor(90 * 0.75), Math.ceil(216 * 1.25)]);
    expect(wordBand(LENGTHS.keyword, 0)).toEqual([1, 14]);
  });

  it("writes a prompt target in words", () => {
    expect(wordTarget(LENGTHS.teaserCard)).toBe("150 to 210 words");
  });
});

/** The independent reader's notes on the third real-AI pilot (content/eval/intl/runs/2026-12-16-024903), fixed in the common block. */
describe("the pilot 2026-12-16 notes", () => {
  it("the reader's own words go inside quotation marks or into a second-person sentence, never spliced in unquoted in the first person", () => {
    expect(STYLE_RULES_EN).toMatch(/own words go inside quotation marks or into your own second-person sentence/i);
    expect(STYLE_RULES_EN).toMatch(/never splice their first-person words into your sentence unquoted/i);
    expect(STYLE_RULES_EN).toContain(`"where I am, as you put it"`);
  });

  it("no guessing why other people act as they do: what the reader can see and do", () => {
    expect(GROUNDING_RULE).toMatch(/never guess why other people act as they do[^.]*what the reader can see and do/i);
    // review 2026-12-16: the compatibility reading reads a Day Master's temperament (match.ts: a temperament, not a present mood)
    expect(GROUNDING_RULE).toMatch(/unless the facts ground it as a temperament[^.]*never as a present motive/i);
    expect(GROUNDING_RULE).toContain(`"that reliability is part of why new projects keep landing on you"`);
  });

  it("no big life event or decision the reader did not raise, no guess at what they are weighing, and a grounded scene is no new topic", () => {
    expect(GROUNDING_RULE).toMatch(/never add a big life event or decision the reader did not raise \(marriage, children, a move, a job change\)[^.]*guess what they are weighing/i);
    expect(GROUNDING_RULE).toMatch(/a format below may ask for one/i);
    // review 2026-12-16: money habits from a Wealth star and family scenes are chart-grounded, not new topics
    expect(GROUNDING_RULE).not.toMatch(/a move, money, family/);
    expect(GROUNDING_RULE).toMatch(/a scene the chart or a card grounds \(a Wealth star's money habits, a family meal for the people-close section\) is not a new topic/i);
  });

  it("section openings vary: an imagined scene leads twice at most and opens one section at most, a question opens two at most", () => {
    // review 2026-12-16: the imperative, so it never reads against "open each card's section on the picture"
    expect(STYLE_RULES_EN).toMatch(/The imperative Picture … or Imagine … leads a scene twice in a whole reading at most, and opens one section at most/);
    expect(STYLE_RULES_EN).toMatch(/a question to the reader opens two sections at most/i);
  });
});
