import { kbText } from "@/lib/kb/i18n";
import { SAJU_HEADINGS_EN, SAJU_OBSERVATION_HEADING_EN, type SajuFactsEn } from "./prompts/intl/saju";
import { POSITION_LENS_EN, WHEN_EN, tarotHeadingsEn, type TarotContextIntl } from "./prompts/intl/tarot";
import type { FollowUpAnswerIntl, SajuReadingIntl, SajuTeaserDraftIntl, TarotReadingIntl, TarotTeaserDraftIntl } from "./schemasIntl";
import { cardLabelIntl, quotedInputsIntl, type IntlCard } from "./validateIntl";

/**
 * The English mocks (plan 2026-12-07 task 6.4): what the mock provider returns for the English tarot and saju readings (tests,
 * key-less local dev, e2e). Written as a reader would want them, from the request's own facts: each card's picture facts quoted
 * as written, the reader's chips and note quoted once each, the chart's pillars, counts and Ten Gods in plain words with one
 * term in brackets a section. They pass every English check, soft ones included (generateIntl.test.ts), so they also show the
 * house style. No model wrote them.
 */

// ---- shared wording ----

export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
export const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A picture fact inside a sentence: lower-case start, no closing stop. */
export const clause = (fact: string) => lowerFirst(fact).replace(/[.!]$/, "");
export const sentences = (...parts: Array<string | false | null | undefined>) => parts.filter((p): p is string => Boolean(p)).join(" ");

// ---- tarot ----

/** A card as prose names it mid-sentence: "the Star", "the Two of Swords". */
export const cardIn = (card: IntlCard) => (card.name.startsWith("The ") ? `the ${card.name.slice(4)}` : `the ${card.name}`);
export const cardAt = (card: IntlCard) => upperFirst(cardIn(card));
const PRONOUN = /\b(?:he|she|him|his|her|hers|himself|herself)\b/i;
/** The KB's English keywords for a card, those without a gendered pronoun (the deck draws animals). */
export const keywordsOf = (card: IntlCard) => {
  const all = kbText("en", card.cardId).keywords.filter((k) => !PRONOUN.test(k));
  return all.length ? all : ["a quiet turn"];
};
export const factOf = (card: IntlCard, i: number) => card.facts[i]?.text ?? card.facts[0]?.text ?? "";

type Mode = "letGo" | "relational" | "plain";
const modeOf = (ctx: TarotContextIntl): Mode => (ctx.letGo ? "letGo" : ctx.relational ? "relational" : "plain");

/** The topic a reading without another person is about, from the template and the topic's words (review M6: not every reading is overwork). */
type PlainTopic = "work" | "study" | "money" | "health" | "general";
const TOPIC_WORDS: ReadonlyArray<readonly [PlainTopic, RegExp]> = [
  ["money", /\b(?:money|finances?|spending|savings?|income|debts?|budget)\b/i],
  ["health", /\b(?:health|body|sleep|rest|energy|wellbeing)\b/i],
  ["study", /\b(?:study|studies|studying|exams?|school|class|course)\b/i],
  ["work", /\b(?:work|job|career|team|project|boss|manager|deadlines?)\b/i],
];
const plainTopicOf = (ctx: TarotContextIntl): PlainTopic => (ctx.templateId === "work" ? "work" : TOPIC_WORDS.find(([, re]) => re.test(ctx.topic))?.[0] ?? "general");
const TOPIC_NOUN: Record<PlainTopic, string> = { work: "your work", study: "your studies", money: "your money", health: "how you look after yourself", general: "the question you brought" };
const topicNoun = (ctx: TarotContextIntl) => (ctx.letGo ? "the way this ended" : ctx.relational ? "this bond" : TOPIC_NOUN[plainTopicOf(ctx)]);
const periodOf = (ctx: TarotContextIntl) => (ctx.when === "today" ? "in the hours ahead" : ctx.when ? WHEN_EN[ctx.when] : "in the next few days");

/** What the position asks, as a reading says it; a let-go reading reads the first move inside the reader's own life. */
function lensOf(ctx: TarotContextIntl, card: IntlCard): string {
  if (ctx.letGo && card.position === "If you move first") return "what opens when you take the first step inside your own life";
  return (POSITION_LENS_EN[card.position] ?? `what "${card.position}" means for you`).replace(/\s*\([^)]*\)/g, "");
}

const QUOTE_LINE = [
  (q: string) => `You wrote "${q}", and this picture starts from there.`,
  (q: string) => `Set that beside your own words, "${q}", and the picture shows the same knot from the inside.`,
];

const SCENES: Record<Mode, string[]> = {
  plain: [
    "It shows up in small moments, like the hour you meant to keep free that fills with one more task.",
    "You may feel it as the pause before you answer, when your shoulders are already up near your ears.",
    "It is easiest to see in the quiet after a busy stretch, when you can finally hear what you want.",
  ],
  letGo: [
    "It shows up in small moments, like a song or a street that brings the whole story back at once.",
    "You may feel it late in the evening, when your mind replays an old conversation word for word.",
    "It is easiest to see on a calm afternoon that feels lighter than you expected, and then a little guilty for it.",
  ],
  relational: [
    "It shows up in small moments, like reading a short reply three times over to find its tone.",
    "You may feel it in the gap between wanting to say something and choosing the words.",
    "It is easiest to see after a good conversation, when you notice how much lighter you feel.",
  ],
};

/** Why each card's step is worth trying, by mode. */
const STEP_WHY: Record<Mode, readonly string[]> = {
  plain: [
    "It is a small move, and small is the point: it shows you what the pace costs before you change anything bigger.",
    "Twenty minutes is enough to feel the difference between time you guard and time that leaks away.",
    "The answer tells you more than any plan would, because it comes from what you actually carry.",
  ],
  letGo: [
    "An evening like that is not about forgetting; it gives the feelings a quiet place to land without an audience.",
    "The answer does not have to be generous or wise, only honest, and it is often smaller than you feared.",
    "A place with no shared memories lets you notice what you enjoy on your own, at your own speed.",
  ],
  relational: [
    "A small move like this shows you how much of the weight is yours to carry and how much never was.",
    "A short pause is enough to notice whether the quiet feels like relief or like waiting.",
    "The answer tells you more than any guess about the other side, because it comes from your own side.",
  ],
};

/** What the card keeps or holds back, from its keywords. */
const keepLine = (card: IntlCard, kw: readonly string[]) =>
  card.orientation === "reversed"
    ? `Its usual gift, ${kw[0]}, is not gone; it waits until the pressure drops a little.`
    : `Hold on to the part about ${kw[2] ?? kw[0]}.`;

function cardSteps(ctx: TarotContextIntl): string[] {
  const period = periodOf(ctx);
  if (modeOf(ctx) === "letGo") {
    return [
      "Pick one evening that belongs only to you, with your phone in another room.",
      "Ask yourself what you want to keep from that time once the hurt is set down.",
      `Walk somewhere new ${period} and let the place be yours alone.`,
    ];
  }
  return [
    `Pick one small thing you can leave unfinished ${period} and see what actually happens.`,
    `Block twenty quiet minutes in your calendar ${period} and guard them as you would a meeting.`,
    "Ask yourself before each new commitment what you would set down to make room for it.",
  ];
}

/** One card's section: the picture first, the orientation, what the position asks, the reader's own words, a scene and a step. */
function cardBodyEn(ctx: TarotContextIntl, i: number, quote?: string): string {
  const card = ctx.cards[i]!;
  const kw = keywordsOf(card);
  const orientation = card.orientation === "reversed"
    ? `It is reversed here, so read it this way: ${card.reversedGloss || "what it offers is held back for now"}.`
    : `Upright, it points to ${kw[0]} and ${kw[1] ?? "what comes after it"}.`;
  // the position's frame once, on the first card; the later cards fold their position into the sentence (review M6)
  const lens = i === 0
    ? `This position asks about ${lensOf(ctx, card)}, and in ${topicNoun(ctx)} it touches the part you can still shape.`
    : `Here that means ${lensOf(ctx, card)}, the part of ${topicNoun(ctx)} you can still shape.`;
  return sentences(
    `For "${card.position}" you drew ${cardIn(card)}.`,
    factOf(card, 0),
    card.facts[1]?.text,
    orientation,
    lens,
    `Day to day, it tends to show up as ${kw[3] ?? kw[kw.length - 1]}.`,
    keepLine(card, kw),
    quote && QUOTE_LINE[i % QUOTE_LINE.length]!(quote),
    SCENES[modeOf(ctx)][i % 3],
    cardSteps(ctx)[i % 3],
    STEP_WHY[modeOf(ctx)][i % 3],
  );
}

const keywordOf = (card: IntlCard) => keywordsOf(card)[0]!;

/** Which reader inputs a card section quotes: the first two cards one each, the rest in the connection. */
const cardQuotes = (ctx: TarotContextIntl) => quotedInputsIntl(ctx).slice(0, Math.min(2, ctx.cards.length));

export function mockTarotTeaserIntl(ctx: TarotContextIntl): TarotTeaserDraftIntl {
  const quotes = cardQuotes(ctx);
  const [first, second] = ctx.cards;
  return {
    cards: ctx.cards.map((card) => ({ position: card.position, cardId: card.cardId, keyword: keywordOf(card) })),
    firstCard: { heading: cardLabelIntl(first!), body: cardBodyEn(ctx, 0, quotes[0]) },
    ...(second ? { secondCard: { heading: cardLabelIntl(second), body: cardBodyEn(ctx, 1, quotes[1]) } } : {}),
  };
}

function connectionEn(ctx: TarotContextIntl, rest: readonly string[]): string {
  const [a, b, c] = ctx.cards;
  const noun = topicNoun(ctx);
  const restLine = rest.length ? `You also wrote "${rest.join('" and "')}", and the spread meets those words in the middle.` : "";
  if (a && b && c) {
    return sentences(
      "Read together, the three pictures make one line.",
      `${cardAt(a)} sets the scene, where ${clause(factOf(a, 2))}.`,
      `${cardAt(b)} is where it catches: ${clause(factOf(b, 2))}.`,
      `${cardAt(c)} shows where it can lead, since ${clause(factOf(c, 2))}.`,
      `So the flow runs from ${keywordOf(a)}, through ${keywordOf(b)}, toward ${keywordOf(c)}, and the turn in the middle is the one you can make yourself.`,
      "Each card alone shows only part of it; side by side, they show both the knot and a way through it.",
      restLine,
      `Nothing here asks you to change everything about ${noun} at once; it asks for one honest adjustment, made early and kept small.`,
    );
  }
  return sentences(
    `Read as a whole, ${ctx.cards.map(cardIn).join(" and ")} make one picture of ${noun}.`,
    `${cardAt(a!)} holds the center, where ${clause(factOf(a!, 2))}.`,
    b && `${cardAt(b)} answers it: ${clause(factOf(b, 2))}.`,
    `The flow runs toward ${keywordOf(b ?? a!)}, and the next turn is the one you can make yourself.`,
    restLine,
    "Nothing here asks you to change everything at once; it asks for one honest adjustment, made early and kept small.",
  );
}

type Scenario = { label: string; body: string };
/** A reading without another person, by its topic: the first two scenes lean on the drawn cards and their keywords (review M6). */
const PLAIN_SCENARIOS: Record<PlainTopic, (a: IntlCard, b: IntlCard) => Scenario[]> = {
  work: (a, b) => [
    { label: "If the load eases", body: `If the load eases on its own, keep the step from ${cardIn(a)} anyway, so the steadier pace has a shape before the next busy stretch.` },
    { label: "If it piles up again", body: `If new tasks pile up again, read it against ${cardIn(b)}, where ${keywordOf(b)} sits, and set one thing down rather than hold on tighter.` },
    { label: "If someone pushes back", body: "If someone pushes back on a slower answer, you can repeat the same calm line once more and see how it lands before you give ground." },
    { label: "If nothing seems to change", body: "If nothing seems to change for a while, compare one evening now with one from a few weeks ago, since small shifts are easier to see side by side." },
  ],
  study: (a, b) => [
    { label: "If the work feels lighter", body: `If the work feels lighter for a while, keep the step from ${cardIn(a)} anyway, so the steadier rhythm is in place before the next exam stretch.` },
    { label: "If you fall behind", body: `If you fall behind, read it against ${cardIn(b)}, where ${keywordOf(b)} sits, and pick up from the one topic you understand best.` },
    { label: "If a plan stops working", body: "If a study plan stops working, shorten it rather than drop it, and keep only the part you actually used." },
  ],
  money: (a, b) => [
    { label: "If spending settles", body: `If spending settles on its own, keep the step from ${cardIn(a)} anyway, so the steadier habit has a shape before the next large bill.` },
    { label: "If a large cost comes up", body: `If a large cost comes up, read it against ${cardIn(b)}, where ${keywordOf(b)} sits, and look at one number calmly rather than all of them at once.` },
    { label: "If someone asks to borrow", body: "If someone asks to borrow or to split a cost, take a day before you answer and see how the request sits once the first feeling has passed." },
    { label: "If nothing seems to change", body: "If nothing seems to change for a while, compare one month's spending with the one before, since small shifts are easier to see side by side." },
  ],
  health: (a, b) => [
    { label: "If you feel more rested", body: `If you feel more rested, keep the step from ${cardIn(a)} anyway, so the new habit has a shape before the next tiring stretch.` },
    { label: "If the tiredness returns", body: `If the tiredness returns, read it against ${cardIn(b)}, where ${keywordOf(b)} sits, and take it as a cue to rest earlier rather than push through.` },
    { label: "If your routine slips", body: "If your routine slips for a few days, start again from the smallest part of it instead of the whole plan." },
  ],
  general: (a, b) => [
    { label: "If things ease", body: `If things ease on their own, keep the step from ${cardIn(a)} anyway, so the change has a shape before the next busy stretch.` },
    { label: "If it tightens again", body: `If it tightens again, read it against ${cardIn(b)}, where ${keywordOf(b)} sits, and change one small thing rather than everything.` },
    { label: "If someone sees it differently", body: "If someone close sees it differently, ask one plain question about how they see it before you explain your side." },
  ],
};

const SCENARIOS: Record<Mode, (ctx: TarotContextIntl) => Scenario[]> = {
  plain: (ctx) => PLAIN_SCENARIOS[plainTopicOf(ctx)](ctx.cards[0]!, ctx.cards[1] ?? ctx.cards[0]!),
  letGo: () => [
    { label: "If the ache softens", body: "If the ache softens, let it, without testing it by going back over old photos or conversations." },
    { label: "If it flares up again", body: "If it flares up again, treat it as a wave rather than a setback, and give it an evening before you decide anything." },
    { label: "If you feel numb for a while", body: "If you feel numb for a while, that is often a tired mind resting after a long effort, and it is fine to leave it there." },
  ],
  relational: () => [
    { label: "If they reply quickly", body: "If they reply quickly, keep your next line as light as the first, and let the conversation find its own pace." },
    { label: "If the reply is slow", body: "If the reply is slow, give it room, and fill that time with something that is yours rather than with waiting." },
    { label: "If no reply comes", body: "If no reply comes, you have still said what you wanted to say, and that part is complete on your side." },
  ],
};

const PLAIN_HINT = "Use them word for word, or change a few words until the wording is your own; one is enough to start.";
const PLAIN_MESSAGES: Record<PlainTopic, string[]> = {
  work: ["I can give this proper attention once I finish what is in front of me; is that all right?", "Let me check what I already have on before I say yes to this one."],
  study: ["Can I come back to this after I finish the chapter I'm on?", "Let me look at my week before I agree to another session."],
  money: ["Let me look at my budget before I say yes to this.", "I'd like to keep things simple for a while; can we pick something smaller?"],
  health: ["I'm keeping my evenings quiet for a while; could we meet earlier in the day instead?", "I need an early night, so can we pick this up another time?"],
  general: ["Let me think about this for a day before I answer.", "I'd like to take this one step at a time, if that is all right."],
};

const MESSAGES: Record<Mode, (ctx: TarotContextIntl) => { items: string[]; hint: string }> = {
  plain: (ctx) => ({ items: PLAIN_MESSAGES[plainTopicOf(ctx)], hint: PLAIN_HINT }),
  letGo: () => ({
    items: ["What we had was real, and I can put it down gently now.", "I do not need an answer from anyone to start feeling better."],
    hint: "Say one of them quietly when the old feelings stir, and keep the other for a harder evening.",
  }),
  relational: () => ({
    items: ["Hi, I've been thinking of you and wanted to say hello.", "No rush to reply, I just wanted you to know I enjoyed it."],
    hint: "Send only one of them, and only if it still feels true after an hour.",
  }),
};

const PLAIN_AVOID: Record<PlainTopic, string[]> = {
  work: [
    "Saying yes before you have checked what it costs you",
    "Filling every free hour as soon as it opens",
    "Reading one slow week as proof that nothing can change",
    "Promising a faster pace to make up for a pause",
  ],
  study: ["Starting a new subject before the last one has settled", "Studying late into the night to make up for a slow day", "Reading one hard week as proof that nothing can change"],
  money: ["Deciding on a large purchase the same day you see it", "Checking your balance many times a day", "Reading one tight month as proof that nothing can change"],
  health: ["Pushing through tiredness to finish one more thing", "Changing every habit in the same week", "Reading one slow week as proof that nothing can change"],
  general: ["Deciding everything in one evening", "Filling every quiet hour the moment it opens", "Reading one slow week as proof that nothing can change"],
};

const AVOID: Record<Mode, (ctx: TarotContextIntl) => string[]> = {
  plain: (ctx) => PLAIN_AVOID[plainTopicOf(ctx)],
  letGo: () => ["Rereading old conversations late at night", "Asking mutual friends for news", "Deciding the whole story in one evening"],
  relational: () => ["Sending a second line before the first has had time", "Reading a short reply as a verdict", "Guessing what they feel and acting on the guess"],
};

/** The chosen period as a noun: "the hours ahead", "this week". */
const periodNoun = (ctx: TarotContextIntl) => (ctx.when ? WHEN_EN[ctx.when] : "the next few days");

function timingEn(ctx: TarotContextIntl): string {
  const period = periodNoun(ctx);
  const last = ctx.cards[ctx.cards.length - 1]!;
  if (modeOf(ctx) === "letGo") {
    return sentences(
      `Over ${period}, you can keep to your own pace without waiting for answers from anyone else.`,
      `Wait for a calm stretch rather than a raw one, and only then choose what to do with the memories you still carry; ${cardIn(last)} shows that the way out is already open when you are ready to use it.`,
      "A raw evening is a poor time for big decisions about the past, and a rested morning is a better one.",
      "Nothing about this needs to be rushed; the pace that feels slow from inside is usually the one that holds.",
    );
  }
  return sentences(
    `Over ${period}, you can lean on small, steady moves rather than one big push.`,
    `Wait until you have tried the step from ${cardIn(last)} at least once, and decide what to change next only after that; if things fill up again, that is the moment to use it, not a sign to give up.`,
    "The best moment to move is a calm one, early in the day, before the first request has landed.",
  );
}

function observationEn(ctx: TarotContextIntl): string {
  const card = ctx.cards[1] ?? ctx.cards[0]!;
  return sentences(
    `Watch for one moment in the next few days that matches a detail of ${cardIn(card)}.`,
    `In the picture, ${clause(factOf(card, 0))}.`,
    "If you notice it, put what you felt into one sentence for yourself; if you do not, that is worth knowing too.",
    "Either way, the sign is about your own reaction, not about anyone else's.",
  );
}

function alternativesEn(ctx: TarotContextIntl): string {
  const card = ctx.cards.find((c) => c.orientation === "reversed") ?? ctx.cards[1] ?? ctx.cards[0]!;
  if (modeOf(ctx) === "letGo") {
    return sentences(
      `There is another way to read ${cardIn(card)}.`,
      "Instead of something you failed to say or do, the quiet in the picture can be read as a part of you that already knows what it needs.",
      "Seen that way, letting go is less a loss than a return to your own pace, and the next step is simply to give that part more room.",
      "That reading asks nothing of anyone else; it only asks you to stop arguing with what you already feel.",
    );
  }
  return sentences(
    `There is another way to read ${cardIn(card)}.`,
    "Instead of a problem to fix, the same picture can be read as a habit that once kept you safe, and still does its job too well.",
    "Seen that way, the question is not how to stop caring, but where that care is better spent, and which part of the load someone else could share.",
    "That changes the step from cutting back to handing over, which is often easier to start.",
  );
}

function actionEn(ctx: TarotContextIntl): string {
  const period = periodOf(ctx);
  if (modeOf(ctx) === "letGo") {
    return sentences(
      `Give yourself one evening ${period} with no checking and no replaying, only something you enjoy.`,
      "Your strength here is how deeply you feel things; when it goes too far, one memory can take up a whole night.",
      "That one evening is small, and it is where your own pace starts to come back.",
      "If a memory arrives anyway, there is no need to push it out; name it once to yourself and return to what you were doing.",
    );
  }
  if (modeOf(ctx) === "relational") {
    return sentences(
      "Choose one thing to say and one thing to leave unsaid, and keep both for a calm moment.",
      "Your strength here is how carefully you listen; when it goes too far, you answer what you imagine instead of what was said.",
      "That one choice keeps the next exchange light and honest.",
      "What you leave unsaid is not lost; it can wait for a moment when you both have the room for it.",
    );
  }
  return sentences(
    `Set aside one stretch ${period} that belongs to you alone, and protect it before anything else goes into your calendar.`,
    "Your strength here is how much you care about doing things well; when it goes too far, every request feels urgent and your own plans slip to the end of the day.",
    "That one protected stretch is where a steadier pace begins, because it proves to you that the work survives a short pause.",
  );
}

const VERDICT: Record<Mode, string> = {
  plain: "The cards point to a steadier pace, on one condition: you choose what to set down before you add anything new.",
  letGo: "The cards point to letting this rest, on one condition: you give your own days the care you have been giving to how it ended.",
  relational: "The cards point to one light, honest step, on one condition: you take it for yourself, not to get a particular answer.",
};

const FOLLOW_UPS: Record<Mode, string[]> = {
  plain: ["How do I say no without feeling guilty?", "Which step should I try first?"],
  letGo: ["How do I stop replaying the last conversation?", "What can I do when the memories come back?"],
  relational: ["What if they take a long time to reply?", "How do I keep the first line light?"],
};

/**
 * `written`: the teaser's cards the reader has already seen; their bodies stay empty here (code puts them in) and the inputs they
 * quoted are not quoted again.
 */
export function mockTarotReadingIntl(ctx: TarotContextIntl, written: ReadonlyArray<{ body: string }> = []): TarotReadingIntl {
  const h = tarotHeadingsEn(ctx);
  const quotes = cardQuotes(ctx);
  const mode = modeOf(ctx);
  return {
    verdict: VERDICT[mode],
    cards: ctx.cards.map((card, i) => ({
      position: card.position,
      cardId: card.cardId,
      heading: `${card.name}: ${keywordOf(card)}`,
      body: i < written.length ? "" : cardBodyEn(ctx, i, quotes[i]),
    })),
    connection: { heading: h.connection, body: connectionEn(ctx, quotedInputsIntl(ctx).slice(quotes.length)) },
    timing: { heading: h.timing, body: timingEn(ctx) },
    scenarios: { heading: h.scenarios, items: SCENARIOS[mode](ctx) },
    messages: { heading: h.messages, ...MESSAGES[mode](ctx) },
    avoid: { heading: h.avoid, items: AVOID[mode](ctx) },
    alternatives: { heading: h.alternatives, body: alternativesEn(ctx) },
    action: { heading: h.action, body: actionEn(ctx) },
    observation: { heading: h.observation, body: observationEn(ctx) },
    followUps: FOLLOW_UPS[mode],
  };
}

export function mockTarotFollowUpIntl(ctx: TarotContextIntl, question: string): FollowUpAnswerIntl {
  const first = ctx.cards[0]!;
  const last = ctx.cards[ctx.cards.length - 1]!;
  const kw = keywordsOf(first);
  return {
    kind: /^\s*what\s+if\b/i.test(question) ? "scenario" : "clarify",
    answer: sentences(
      `Your question goes back to ${cardIn(first)} in "${first.position}", where ${clause(factOf(first, 0))}.`,
      first.orientation === "reversed" ? `It is reversed, so it reads as this: ${first.reversedGloss || "what it offers is held back for now"}.` : `Upright, it points to ${kw[0]}.`,
      "A reading cannot promise how anyone else responds, so it helps to look at what you can control: whether you can hold one small line without explaining it three times.",
      last !== first && `${cardAt(last)} in "${last.position}" adds the other half, since ${clause(factOf(last, 1))}.`,
      "Try it once in a low-stakes moment, notice how you feel afterward, and keep what you learn for the next time.",
    ),
  };
}

// ---- saju ----

/** A Ten God or stage line's plain words: "Peer strength (Companion, 比肩)" → "Peer strength". */
const plain = (term: string) => term.replace(/\s*\([^)]*\)\s*$/, "");
/** The Ten God's English name inside its brackets: "Peer strength (Companion, 比肩)" → "Companion". */
export const termName = (term: string) => /\(([^,()]+),/.exec(term)?.[1] ?? "";
/** "Fire (火) 3" → "Fire (火)"; "Fire (火)" → "Fire". */
const elementName = (line: string) => line.replace(/\s+\d+$/, "");
const elementWord = (line: string) => line.replace(/\s*\(.*$/, "");

const PULL: Record<string, string> = {
  Companion: "stand on your own feet",
  "Rob Wealth": "keep pace with the people around you",
  "Eating God": "make and share what you are good at",
  "Hurting Officer": "say what you see, even when it bends a rule",
  "Indirect Wealth": "go after a new opening as soon as you spot one",
  "Direct Wealth": "keep things orderly and saved",
  "Seven Killings": "rise to pressure and prove yourself",
  "Direct Officer": "keep your word and fill your role",
  "Indirect Resource": "dig into things alone until they make sense",
  "Direct Resource": "learn steadily and lean on support",
};
const pullOf = (term: string) => PULL[termName(term)] ?? "find your own way through";

const LEAN: Record<string, string> = {
  Wood: "starting things and helping them grow",
  Fire: "warmth and getting things moving",
  Earth: "holding steady and keeping things together",
  Metal: "sorting what matters and finishing cleanly",
  Water: "taking things in and thinking them through",
};
const leanOf = (element: string) => LEAN[elementWord(element)] ?? "finding your own balance";

const GENERATES: Record<string, string> = { Wood: "Fire", Fire: "Earth", Earth: "Metal", Metal: "Water", Water: "Wood" };
const CONTROLS: Record<string, string> = { Wood: "Earth", Earth: "Water", Water: "Fire", Fire: "Metal", Metal: "Wood" };
const SEASON_ELEMENT: Record<string, string> = { 寅: "Wood", 卯: "Wood", 辰: "Wood", 巳: "Fire", 午: "Fire", 未: "Fire", 申: "Metal", 酉: "Metal", 戌: "Metal", 亥: "Water", 子: "Water", 丑: "Water" };
const SEASON_MOOD: Record<string, string> = { Wood: "fresh and growing", Fire: "warm and full", Metal: "cool and clearing", Water: "cold and still" };

/** How the Day Master sits in its birth season, as a sentence ("Fire born in this season feels at home in it"; review M6). */
function seasonFit(dayElement: string, seasonElement: string): string {
  const born = `${dayElement} born in this season`;
  if (dayElement === seasonElement) return `${born} feels at home in it, steady and slow to bend.`;
  if (GENERATES[seasonElement] === dayElement) return `${born} is fed by it, so support tends to reach you early.`;
  if (GENERATES[dayElement] === seasonElement) return `${born} spends itself into it, so you give out more than you take in.`;
  if (CONTROLS[dayElement] === seasonElement) return `${born} works on it, so you look for what can be shaped and used.`;
  return `${born} is tested by it, so pressure from outside shapes you early.`;
}

const GRIM_STAGE = /\b(?:Sickness|Death|Tomb|Extinction)\b/;
/** The day branch's life stage in daily life, by the stage's name (review M6: one line each, not one line for all). */
const STAGE_LINE: Record<string, string> = {
  Birth: "a fresh start keeps showing up in how you begin things",
  Bath: "you try things on and set them down until one fits",
  Crown: "you like to look ready before you step in",
  "Coming of Age": "you would rather stand on your own effort and earn what you have",
  Peak: "you carry a lot of force and step forward when others hold back",
  Decline: "you tend to watch before you move, and you pace yourself well",
  Conception: "ideas take shape in you long before they show",
  Nurture: "you grow best with time and a steady place around you",
};
/** "Pig (亥), day branch" → "the Pig (亥) on your day branch". */
const memberPhrase = (member: string) => member.replace(/^(.+?), (.+)$/, (_, glyph: string, place: string) => `the ${glyph} on your ${place.replace(/^the /, "")}`);

export const LOVE_LEAD: Record<string, string> = { Single: "Being single", "In a relationship": "Being in a relationship", Engaged: "Being engaged", Married: "Being married", "Starting over": "Starting over" };
export const WORK_LEAD: Record<string, string> = {
  Student: "As a student",
  Employed: "As someone employed",
  "Self-employed or freelance": "Working self-employed or freelance",
  "Between jobs": "Between jobs right now",
};

interface SajuParts {
  dm: SajuFactsEn["prompt"]["dayMaster"];
  dayElement: string;
  seasonElement: string;
  mostNames: string[];
  mostCount: string;
  missing: string[];
  /** a missing element, else the one with the fewest glyphs: never one that leads the count (review vf2 M7) */
  scarce: string;
  drive: string;
  driveAt: string;
  second: string;
}

function partsOf(facts: SajuFactsEn): SajuParts {
  const f = facts.prompt;
  const month = f.pillars[1]!;
  const monthBranch = /\(([^)]+)\)/.exec(f.season?.monthBranch ?? "")?.[1] ?? "";
  const drive = month.stem.tenGod;
  const candidates = [f.pillars[2]?.branch.tenGod, f.pillars[0]?.stem.tenGod, f.pillars[0]?.branch.tenGod].filter((t): t is string => Boolean(t));
  const second = candidates.find((t) => termName(t) !== termName(drive)) ?? candidates[0] ?? drive;
  const mostNames = f.elements.most.map(elementName);
  const counts = f.elements.counts;
  const fewest = Object.keys(counts).filter((e) => !mostNames.includes(e)).sort((a, b) => counts[a]! - counts[b]!)[0];
  return {
    dm: f.dayMaster,
    dayElement: elementWord(f.dayMaster.element),
    seasonElement: SEASON_ELEMENT[monthBranch] ?? elementWord(f.dayMaster.element),
    mostNames,
    mostCount: /\d+$/.exec(f.elements.most[0] ?? "")?.[0] ?? "",
    missing: f.elements.missing,
    scarce: f.elements.missing[0] ?? fewest ?? mostNames[mostNames.length - 1]!,
    drive,
    driveAt: month.stem.name,
    second,
  };
}

const COUNT_WORD: Record<string, string> = { "1": "once", "2": "twice", "3": "three times", "4": "four times", "5": "five times", "6": "six times" };

function natureSection(facts: SajuFactsEn, p: SajuParts): string {
  const f = facts.prompt;
  const day = f.pillars[2]!;
  const stageLine = STAGE_LINE[termName(day.branch.stage)];
  const stage = GRIM_STAGE.test(day.branch.stage) || !stageLine ? "" : `Your day branch, ${day.branch.name}, sits in the ${lowerFirst(day.branch.stage)}, and in daily life ${stageLine}.`;
  const hidden = day.hidden.find((h) => h.role === "main");
  return sentences(
    `Your Day Master is ${p.dm.name}, the stem of the day you were born, and its image is ${p.dm.image}.`,
    f.season && `You were born in ${f.season.text}, in the ${f.season.monthBranch} month that opens at ${f.season.opensAt}, a ${SEASON_MOOD[p.seasonElement] ?? "changing"} season.`,
    seasonFit(p.dayElement, p.seasonElement),
    stage,
    hidden && `Under that surface, the main hidden stem of your day branch is ${hidden.name}, which adds ${lowerFirst(plain(hidden.tenGod))} to the way you carry yourself.`,
    "In daily life that can look like holding yourself to a high standard long before anyone asks you to, and noticing small flaws others walk past.",
    `Those who meet you briefly may see only the surface of ${p.dm.image}; those who stay long enough see the care underneath it.`,
    "That standard is a strength when it is aimed at the work, and a weight when it is aimed at yourself.",
    "Spend ten minutes at the end of one day listing what went well before what went wrong, and see which list comes more easily.",
  );
}

function elementsSection(facts: SajuFactsEn, p: SajuParts): string {
  const f = facts.prompt;
  const count = COUNT_WORD[p.mostCount] ?? `${p.mostCount} times`;
  const lead = p.mostNames.length > 1 ? `${p.mostNames.join(" and ")} lead your chart, each showing ${count}` : `${p.mostNames[0]} leads your chart, showing ${count}`;
  const hidden = f.elements.hiddenOnly.slice(0, 2).map((h) => h.replace(", hidden in", " is hidden in"));
  const missingLine = p.missing.length
    ? `${p.missing.join(" and ")} ${p.missing.length > 1 ? "do" : "does"} not show on the surface at all${hidden[0] ? `, though ${hidden[0]}` : ""}.`
    : "Every element shows at least once, so the question in your chart is balance rather than absence.";
  const scarce = p.scarce;
  return sentences(
    `Counted on the stems and on each branch's main glyph, ${lead}.`,
    missingLine,
    hidden[1] && `In the same way, ${hidden[1]}.`,
    hidden.length > 0 && "Hidden stems are the parts of you that show up later, under pressure or in private, rather than the first thing others meet.",
    `With ${elementWord(p.mostNames[0]!)} strong, you lean toward ${leanOf(p.mostNames[0]!)}; with ${elementWord(scarce)} ${p.missing.length ? "scarce" : "quieter"}, ${leanOf(scarce)} can take more effort than it looks from outside.`,
    "You might notice it when a plan is clear in your head but the last practical step keeps sliding to tomorrow.",
    "The strong side is easy to overuse, so the useful question is less how to get more of it than where to spend a little less.",
    `Choose one task that asks for ${leanOf(scarce)}, and give it a short, fixed slot instead of waiting for the right mood.`,
  );
}

function drivesSection(p: SajuParts): string {
  return sentences(
    `Your month stem, ${p.driveAt}, carries ${lowerFirst(p.drive)}, a force that shows in how you work.`,
    `${p.driveAt} sits on your month pillar, the part of a chart read for your working years and your public side, so this is the force others notice first.`,
    `Next to it runs a second force, which in plain words is ${lowerFirst(plain(p.second))}.`,
    `One asks you to ${pullOf(p.drive)}; the other asks you to ${pullOf(p.second)}.`,
    "The first tends to show at work and in front of others, while the second shows when you are alone with a decision.",
    "On a busy day you may feel both at once, and the tiredness comes less from the work than from switching between them.",
    "Neither is the better one: the pair works well when one leads and the other checks, and it wears you down when both try to lead at once.",
    "Name which of the two you are using before you start a task, and stay with that one until the task is done.",
  );
}

function peopleSection(facts: SajuFactsEn): string {
  const f = facts.prompt;
  const r = f.relations[0];
  const relation = r && r.members.length >= 2
    ? `Inside your chart, ${memberPhrase(r.members[0]!)} and ${memberPhrase(r.members[1]!)} make a ${lowerFirst(r.type)}${r.note ? `, ${r.note}` : ""}.`
    : "No pair inside your chart pulls against another, so the way you meet people rests more on your season and your two forces than on a built-in tension.";
  const love = facts.profile.loveStatus ? LOVE_LEAD[facts.profile.loveStatus] : undefined;
  const loveLine = love === "Being married"
    ? "Being married, you may notice it at home as a need for an hour of your own, and saying so plainly in the marriage is kinder than waiting for it to be noticed."
    : love
      ? `${love}, you have room to notice which people let you keep your own pace, and that matters more than a quick spark.${
          facts.check.marriage ? " If marriage comes up between you, talking through ordinary days, who needs quiet when and how chores are shared, says more than the bigger plans." : ""
        }`
      : "With the people closest to you, notice which ones let you keep your own pace.";
  return sentences(
    relation,
    "In plain terms, two parts of you keep different paces, and the switch between them is easiest to see with the people closest to you.",
    `As ${facts.prompt.dayMaster.name}, you tend to show care through doing things for people rather than saying it, so a quiet week from you can read as distance when it is only focus.`,
    loveLine,
    "Close people tend to meet the version of you that is already tired, so the warmer version is worth saving some energy for.",
    "The bonds that last for you are usually the ones that do not need constant words, where a shared silence is not read as a problem.",
    "Tell one close person, in a single plain sentence, which pace you need from them this week.",
  );
}

function workSection(facts: SajuFactsEn): string {
  const f = facts.prompt;
  const hour = f.pillars[3];
  const term = hour ? hour.stem.tenGod : f.pillars[0]!.branch.tenGod;
  const where = hour ? `your hour stem, ${hour.stem.name}` : `your year branch, ${f.pillars[0]!.branch.name}`;
  const work = facts.profile.workStatus ? WORK_LEAD[facts.profile.workStatus] : undefined;
  const concern = facts.profile.concern;
  return sentences(
    `At work, your chart leans on ${lowerFirst(term)}, which sits on ${where}.`,
    work
      ? `${work}, the scene to check is the end of a long day: do you stop when the work is done, or only when you are empty?`
      : "The scene to check is the end of a long day: do you stop when the work is done, or only when you are empty?",
    concern && `You wrote "${concern}", and the chart suggests it grows from wanting to ${pullOf(term)}.`,
    `Your month branch, ${f.pillars[1]!.branch.name}, adds ${lowerFirst(plain(f.pillars[1]!.branch.tenGod))}, which at work shows as a readiness to take on more than your share when no one else steps forward.`,
    "When the pace is yours to set, you do your best work in short, clear blocks; when someone else sets it, the same effort drains you faster.",
    "Downtime works best for you when it has a shape, like a walk with a fixed end or an evening with one plan.",
    "A planned rest also protects the work itself, since a tired version of you tends to redo what a rested one would finish once.",
    "Stop at a set time on two evenings this week, and notice whether the work waits for you without harm.",
  );
}

function yearsSection(facts: SajuFactsEn): string {
  const f = facts.prompt;
  const cur = f.luck?.current;
  const mid = cur ? /to (\w+ \d{4}) the stem/.exec(cur.halves)?.[1] : undefined;
  const index = cur ? f.luck!.cycles.findIndex((c) => c.gz === cur.gz) : -1;
  const before = index > 0 ? f.luck!.cycles[index - 1] : undefined;
  const after = index >= 0 ? f.luck!.cycles[index + 1] : undefined;
  const a = f.annual;
  const rel = a.relationsToNatal[0];
  const meets = rel && rel.members.length >= 2
    ? rel.type === "Same glyph" ? `it repeats ${memberPhrase(rel.members[1]!)}` : `it makes a ${rel.type.toLowerCase()} with ${memberPhrase(rel.members[1]!)}`
    : "it adds its own weight without a direct link to your pillars";
  const yearName = a.beforeStartOfSpring ? `Until the Start of Spring (立春), the ${a.name} year` : `This year's pillar, ${a.name},`;
  return sentences(
    cur
      ? `Since ${cur.from}, you have been in the 10-year Luck Pillar ${cur.name}, which runs to ${cur.to}.`
      : "Your 10-year Luck Pillars are listed in the chart; the reading here stays with the pillar you are in now.",
    cur && `It brings ${lowerFirst(plain(cur.stemTenGod))} on its stem and ${lowerFirst(plain(cur.branchTenGod))} on its branch, so these years lean on you to ${pullOf(cur.stemTenGod)}.`,
    mid && `One way to read it splits the ten years in two, with the stem leading until ${mid} and the branch after that.`,
    before?.from && before.to && `Before that, from ${before.from} to ${before.to}, you were in ${before.name}, and some of what you built then is what this stretch asks you to use now.`,
    f.luck?.changeSoon,
    after?.from && !f.luck?.changeSoon && `The next one, ${after.name}, starts around ${after.from}, far enough off that the work now is to use the present one well.`,
    `${yearName} meets your chart this way: ${meets}.`,
    `Its stem brings ${lowerFirst(a.stemTenGod)}, so the year asks you to ${pullOf(a.stemTenGod)}.`,
    "Plan one thing for the rest of the year that you finish fully, rather than three you start.",
  );
}

function basisSection(facts: SajuFactsEn): string {
  const f = facts.prompt;
  return sentences(
    ...facts.check.limits,
    f.calculation[0],
    f.elements.basis,
    "The Ten Gods of a branch use its main hidden stem.",
    f.input.genderUse,
    "Another way of reading can weigh the same characters a little differently, so take this as one careful reading of your chart rather than the only one.",
  );
}

function observationSajuEn(facts: SajuFactsEn): string {
  const m = facts.prompt.monthly;
  if (!m) {
    return "Watch whether, in the coming weeks, the moment you stop working is set by the clock or by how empty you feel, and how the evening goes in each case.";
  }
  return sentences(
    `Watch whether, in the weeks after ${m.current.opensAt}, the ${m.current.name} month that is ${m.current.when ?? "in force"}, you reach for ${lowerFirst(plain(m.current.stemTenGod))} more than usual.`,
    `When ${m.next.opensAt} opens the ${m.next.name} month, compare how the same kind of day feels with ${lowerFirst(plain(m.next.stemTenGod))} in the air instead.`,
  );
}

function glanceEn(facts: SajuFactsEn, p: SajuParts): SajuReadingIntl["glance"] {
  const a = facts.prompt.annual;
  const scarce = p.scarce;
  const year = a.beforeStartOfSpring ? `Until the Start of Spring (立春), the ${a.name} year` : `The ${a.name} year`;
  return {
    goesWell: `Things go easily when you lean on ${leanOf(p.mostNames[0]!)}, the side of you the chart shows most clearly.`,
    watchOut: `Watch the moments when ${leanOf(scarce)} is asked of you, because that is where you tire fastest.`,
    remedy: "A short walk after work, with no phone and a fixed end, gives your mind a way to settle.",
    thisYear: `${year} asks you to ${pullOf(a.stemTenGod)} without taking on every role that is offered.`,
    thisYearAction: "For the rest of this year, keep one evening a week free of plans.",
  };
}

/**
 * A birth season for a title: "the month spring begins" → "early spring", "the middle of winter" → "midwinter" (review M6). The
 * American dictionaries close midwinter and midsummer; the other two keep the hyphen (review vf2 M7).
 */
const seasonShort = (text: string) =>
  text
    .replace(/^the month (\w+) begins$/, "early $1")
    .replace(/^the middle of (\w+)$/, (_, season: string) => (season === "winter" || season === "summer" ? `mid${season}` : `mid-${season}`))
    .replace(/^the month (\w+) ends$/, "late $1");

export function mockSajuTeaserIntl(facts: SajuFactsEn): SajuTeaserDraftIntl {
  const p = partsOf(facts);
  const f = facts.prompt;
  const love = facts.profile.loveStatus ? LOVE_LEAD[facts.profile.loveStatus] : undefined;
  const work = facts.profile.workStatus ? WORK_LEAD[facts.profile.workStatus] : undefined;
  const scarce = p.missing[0];
  return {
    title: upperFirst(`${p.dm.image} in ${f.season ? seasonShort(f.season.text) : "its own season"}`),
    summary: sentences(
      `Your Day Master is ${p.dm.name}, pictured as ${p.dm.image}, and you were born in ${f.season?.text ?? "a season the chart records"}.`,
      `${p.mostNames.join(" and ")} ${p.mostNames.length > 1 ? "lead" : "leads"} the count, so you lean toward ${leanOf(p.mostNames[0]!)}${scarce ? `, while ${scarce} does not show on the surface` : ""}.`,
      "That mix tends to show at the end of a long day, when you keep going a little past the point where stopping would have been kinder.",
      `Two forces you use often pull different ways, ${lowerFirst(plain(p.drive))} and ${lowerFirst(plain(p.second))}: do you feel the tug when a plan has to change at short notice?`,
      love
        ? `${love}, the full reading looks at which people let you keep your own pace${facts.check.marriage && love !== "Being married" ? ", and what each of you wants from marriage, if it comes up" : ""}.`
        : "Whoever is close to you now, the full reading looks at which people let you keep your own pace.",
      work && `${work}, it looks at where your effort goes furthest and where it leaks away.`,
      facts.profile.concern && `You wrote "${facts.profile.concern}", and the full reading answers that through your chart rather than around it.`,
      !facts.check.timeKnown && "Your birth time is unknown, so the reading uses six characters, without the hour pillar.",
      "The full reading goes into the two forces that drive you, the people close to you, your work and rest, and the 10-year Luck Pillar you are in now.",
    ),
  };
}

export function mockSajuReadingIntl(facts: SajuFactsEn): SajuReadingIntl {
  const p = partsOf(facts);
  const bodies = [natureSection(facts, p), elementsSection(facts, p), drivesSection(p), peopleSection(facts), workSection(facts), yearsSection(facts), basisSection(facts)];
  return {
    sections: SAJU_HEADINGS_EN.map((heading, i) => ({ heading, body: bodies[i] ?? "" })),
    observation: { heading: SAJU_OBSERVATION_HEADING_EN, body: observationSajuEn(facts) },
    glance: glanceEn(facts, p),
    followUps: ["How can I use this year well?", "Which of the two forces should I lean on at work?"],
  };
}

export function mockSajuFollowUpIntl(facts: SajuFactsEn, question: string): FollowUpAnswerIntl {
  const f = facts.prompt;
  const a = f.annual;
  const p = partsOf(facts);
  const cur = f.luck?.current;
  return {
    kind: /^\s*what\s+if\b/i.test(question) ? "scenario" : "clarify",
    answer: sentences(
      // the question first, in the reader's words (review M6: the answer took no notice of it)
      `You asked "${question.trim().replace(/[?.!]+$/, "")}", and the place to start is the year's pillar.`,
      a.beforeStartOfSpring ? `Until the Start of Spring (立春), the year's pillar is the ${a.name} year.` : `This year's pillar is ${a.name}.`,
      `Its stem brings ${lowerFirst(plain(a.stemTenGod))} and its branch ${lowerFirst(plain(a.branchTenGod))}, which in your chart asks you to ${pullOf(a.stemTenGod)}.`,
      cur && `It sits inside the 10-year Luck Pillar ${cur.name}, a stretch that leans on you to ${pullOf(cur.stemTenGod)}.`,
      `Your own lean is toward ${leanOf(p.mostNames[0]!)}, so the year goes furthest when you use that on purpose instead of by habit.`,
      "A reading cannot promise how the year turns out, but it can point at where your effort counts.",
      "Pick one commitment for the rest of the year and finish it fully, and let one smaller one go without guilt; that is the most direct answer the chart gives to what you asked.",
    ),
  };
}
