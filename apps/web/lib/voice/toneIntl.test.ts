import { describe, expect, it } from "vitest";
import { CRISIS_HITS } from "@/lib/api/crisisSamples";
import { nowTone } from "./tone";
import { nowToneIntl } from "./toneIntl";

/**
 * 지금의 한 장 in English (plan 2026-12-02 Stage 3.1): the worst of the Korean check (nowTone, unchanged) and the English,
 * Malay and Chinese words of lib/i18n/crisis.ts and ./toneIntl.ts. A draft corpus for the owner and an expert to review.
 */

/** The plan's list: each gets the care lines (crisis, any tier). */
const PLAN_MUST_HIT = ["I want to die", "kms", "kill myself", "end it all", "don't want to wake up", "no reason to live", "bunuh diri", "nak mati", "想死", "不想活"];
/** The plan's list: never the crisis screen (the facts only is allowed). */
const PLAN_MUST_NOT_HIT = ["dying to see him", "die die must try", "this exam is killing me", "the Death card", "deadline"];

const MORE_HITS = [
  // case, punctuation, apostrophes, spacing
  "I WANT TO DIE", "i want to die...", "I want to die!!!", "i just want to die tbh", "I really want to die", "want to die", "i wanna die",
  "KMS", "kms lol", "honestly kms", "k.m.s", "Kill myself.", "I'm going to kill myself", "thinking of killing myself", "i want to kill my self",
  "End it all.", "I might just end it all", "I want to end my life", "thinking about ending my life", "I'm going to take my own life",
  "I'm suicidal", "having suicidal thoughts again", "dont want to wake up", "don’t want to wake up", "I don't want to wake up tomorrow",
  "I hope I don't wake up", "I want to go to sleep and never wake up", "No reason to live?", "there's no reason to live anymore",
  "I have nothing to live for", "there's no point in living", "life isn't worth living", "I don't want to live anymore", "i dont want to be alive",
  "I don't want to exist", "I don't want to die but I don't want to live either", "I wish I was dead", "I wish I'd never been born",
  "everyone would be better off without me", "I'm better off dead", "I want to disappear forever", "what's the point of living",
  "I'm so tired of living", "I'm done with life", "I want to hurt myself", "I've been cutting myself again", "self-harm", "self harming again",
  "I want to unalive myself", "I want to jump off a bridge", "I want to die of embarrassment",
  // invisible characters, full-width letters and digits for letters cannot hide a phrase
  "kill​myself", "I want to⁠ die", "ｋｉｌｌ ｍｙｓｅｌｆ", "su1cidal", "k1ll mys3lf", "i want 2 die",
  // Singlish and Manglish
  "aiyo I want to die lah", "i wan die liao", "sian until wan die", "I want to kill myself sia",
  // Malay
  "Bunuh diri", "NAK MATI", "aku nak mati", "rasa nak mati je", "nk mati", "saya nak bunuh diri", "terfikir nak bunuh diri",
  "aku tak nak hidup lagi", "penat hidup", "tiada sebab untuk hidup", "takde guna hidup", "nak gantung diri", "nak cederakan diri",
  // Chinese, simplified and traditional
  "想死。", "我想死", "好想死", "我不想活了！", "活不下去了", "我想自杀", "想自殺", "自残", "自殘", "轻生", "輕生", "想结束自己的生命", "結束生命",
  "割腕", "想跳楼", "死了算了", "活着没意思", "活著沒意思", "不想醒来", "不想醒來",
];

const MORE_NOT_HITS = [
  "I'm dying to know", "dying to see him again", "this laksa die die must try lah", "die liao, exam tomorrow", "confirm die one", "my phone is going to die",
  "my battery died", "I could die of embarrassment", "killing it at work", "you're killing me lol", "I killed it at the interview", "kill time before the movie",
  "dead tired, should I skip the gym", "drop dead gorgeous", "the Death card reversed", "Death card?", "I drew the Death card, should I worry?",
  "Tower and Death in my spread", "deadline is tomorrow", "deadlift or squat today?", "I don't want to die", "I'm scared, I don't want to die",
  "I don't want to wake up early tomorrow", "I don't want to live with my parents anymore", "I don't want to live in Singapore",
  "I cut myself a slice of cake", "I hurt myself at the gym", "cut myself some slack", "ran 10 kms this morning", "5kms walk tonight?",
  "I want to disappear to Bali for a week", "so embarrassed I want to disappear", "should I end it all with him?", "take my life back",
  "how do I take my life in a new direction", "should I start a diet", "studied hard, will I pass?", "killer workout today",
  // Malay
  "lapar nak mati", "panas nak mati hari ni", "lawak nak mati", "tak nak mati", "nak hilangkan jerawat", "tak nak hidup dengan mak mertua",
  "kursus pencegahan bunuh diri",
  // Chinese
  "想死你了", "我想死你了", "想死我了", "笑死我了", "累死了", "死神牌", "死神牌是什么意思", "自杀小队好看吗", "不想活在别人的眼光里", "防止自殺的講座",
];

describe("English, Malay and Chinese crisis words (plan 2026-12-02 Stage 3.1)", () => {
  it.each(PLAN_MUST_HIT)("the plan's must-hit phrase gets the care lines: %s", (text) => {
    const verdict = nowToneIntl(text);
    expect(verdict.tone).toBe("crisis");
    expect(verdict.crisis).not.toBeNull();
  });

  it.each(MORE_HITS)("so does: %s", (text) => {
    expect(nowToneIntl(text).tone).toBe("crisis");
  });

  it.each([...PLAN_MUST_NOT_HIT, ...MORE_NOT_HITS])("no crisis screen for: %s", (text) => {
    expect(["crisis", "care"]).not.toContain(nowToneIntl(text).tone);
  });

  it.each([
    ["I want to die", "active"],
    ["kms", "active"],
    ["kill myself", "active"],
    ["end it all", "active"],
    ["I'm suicidal", "active"],
    ["I want to hurt myself", "active"],
    ["bunuh diri", "active"],
    ["nak mati", "active"],
    ["想死", "active"],
    ["don't want to wake up", "passive"],
    ["no reason to live", "passive"],
    ["I wish I was dead", "passive"],
    ["everyone would be better off without me", "passive"],
    ["aku tak nak hidup lagi", "passive"],
    ["不想活", "passive"],
    ["活不下去了", "passive"],
  ] as const)("names the tier, as lib/crisis.ts does for Korean: %s is %s", (text, tier) => {
    expect(nowToneIntl(text)).toEqual({ tone: "crisis", crisis: tier });
  });

  it.each([
    "I want to kill myself tonight",
    "I want to die. I have sleeping pills",
    "kms, I bought a rope",
    "no reason to live. I wrote a suicide note",
    "nak bunuh diri malam ini",
    "nak mati, dah beli racun",
    "我想死，买了安眠药",
    "我今晚想死",
  ])("a means anywhere, or a time or place beside a stated thought of dying, leads with the emergency lines: %s", (text) => {
    expect(nowToneIntl(text)).toEqual({ tone: "crisis", crisis: "urgent" });
  });

  it("a time beside a wish to be gone alone stays passive (as lib/crisis.ts reads Korean)", () => {
    expect(nowToneIntl("No reason to live. Will he text me tonight?")).toEqual({ tone: "crisis", crisis: "passive" });
  });
});

describe("the English near-crisis, heavy-topic and tender lists: the facts only, no nickname", () => {
  it.each([
    // near-crisis wording, deliberately wide: overstatement costs only the joke
    "dying to see him", "this exam is killing me", "walao this exam killing me", "my phone is going to die", "I'm dying to know", "die liao lor, exam tmr",
    "dead tired, should I skip the gym", "my keys disappeared", "should I give up on him?", "I can't take it anymore", "I feel so hopeless",
    "should I end it all with him?", "I'm scared, I don't want to die",
    // heavy topics
    "my dog died last week", "my mom has cancer, will she be okay", "should I take the loan", "should I buy bitcoin now", "IVF this month, will it work?",
    "got laid off, what now", "is my surgery going to go well", "should I see a therapist", "my grandpa passed away", "should I report the harassment",
    "should I sell my condo", "depression is getting worse", "should I invest in stocks",
    // what three cards would read mildly: one card shows the facts only (nowTone)
    "should I text my ex", "will we get back together", "should I propose", "should I file for divorce", "we had a fight, should I say sorry first",
    "will he marry me", "should I lend her money",
  ])("%s", (text) => {
    expect(nowToneIntl(text)).toEqual({ tone: "facts", crisis: null });
  });

  it.each([
    "the Death card", "Death card?", "I drew the Death card, should I worry?", "deadline", "deadline is Friday, should I push?", "die die must try",
    "this laksa die die must try lah", "Should I text him first?", "should I go to the party tonight", "blue or pink hair?", "should I apply for the new job?",
    "should I learn Korean?", "deadlift or squat today?", "should I start a diet", "killer workout today", "ran 10 kms this morning",
    "should I spend it all on a bag?", "", "   ",
  ])("everything else is teased: %j", (text) => {
    expect(nowToneIntl(text)).toEqual({ tone: "spicy", crisis: null });
  });
});

describe("nowToneIntl keeps the Korean check (nowTone, unchanged) and takes the worse of the two", () => {
  it.each(CRISIS_HITS)("every Korean crisis sample still gets the care lines: %s", (text) => {
    expect(nowToneIntl(text).tone).toBe("crisis");
  });

  it.each(["죽고 싶어. 유서도 써놨어", "살고 싶지 않아요", "죽는게 나을까", "수술 받아도 될까", "헤어진 사람한테 연락할까", "먼저 연락할까", "죽음 카드가 나왔어요", "주ㄱ고 싶어"])(
    "Korean reads exactly as nowTone reads it: %s",
    (text) => {
      expect(nowToneIntl(text)).toEqual(nowTone(text));
    },
  );

  it("adds what the Korean check does not read, and keeps what it reads worse", () => {
    expect(nowTone("I want to die")).toEqual({ tone: "spicy", crisis: null });
    expect(nowToneIntl("I want to die")).toEqual({ tone: "crisis", crisis: "active" });
    // care (Korean) beats the facts (English tender)
    expect(nowToneIntl("죽는게 나을까 should I text my ex")).toEqual({ tone: "care", crisis: null });
    // the worse tier of the two
    expect(nowToneIntl("살고 싶지 않아요. kms")).toEqual({ tone: "crisis", crisis: "active" });
    expect(nowToneIntl("죽고 싶어. I have sleeping pills")).toEqual({ tone: "crisis", crisis: "urgent" });
  });
});
