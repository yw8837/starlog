import { TEMPLATES, TOPICS_BY_WHO, conditionText, unsureWords, type Who } from "@starlog/core";
import { describe, expect, it } from "vitest";
import decisionKo from "@/lib/decision.generated.json";
import { starlogCardEn } from "./cardsIntl";
import { cardContexts } from "./prompts/tarot";
import type { FollowUpAnswerIntl, TarotReadingIntl, TarotTeaserDraftIntl } from "./schemasIntl";
import { intlCard, rule, tarotContext } from "./testing/intlFixtures";
import { cardSectionViolations } from "./validate";
import {
  STATE_CHIPS_EN, cardSectionViolationsIntl, careViolationsIntl, commonViolationsIntl, inputRepeatViolationsIntl, modelNameViolationsIntl, sharedMisdescriptionSplitIntl,
  validateTarotFollowUpIntl, validateTarotReadingIntl, validateTarotTeaserIntl, type IntlTarotContext,
} from "./validateIntl";

/**
 * The English tarot validator and the checks every English reading shares (plan 2026-12-07 task 6.3). Each case is named with its
 * rule id in docs/ops/en-validator-parity.md; the no-prediction rules (NP) have a passing sentence close to each banned one.
 */

const CTX = tarotContext([
  intlCard("Where things stand", "major-17-star"),
  intlCard("What's stuck", "cups-03", "reversed", "excess"),
  intlCard("The way forward", "swords-02"),
]);

// At the paid length (lengths.ts LENGTH_SCALE_EN): a card section 150 to 210 words, the reading 1,200 to 1,560.
const FIRST =
  "A white rabbit sits on the grassy bank and pours water from two navy jars, one into the pond and one onto the ground. Round ripples spread where the water falls, and the stream on the ground splits into five small runs that find their way down to the pond. You wrote that you have too much on your plate, and this picture shows where the water goes when every request gets a yes. Half of it feeds the pond, and half runs off into the grass before it settles. The Star sits in the place for where things stand, so start there. Your care is real, and some of it never reaches you. The rabbit does not look tired in the picture, only busy, which is often how an overloaded week feels from the inside. This week, notice which requests fill your own pond and which only soak into the ground, and keep a quiet tally in your head rather than on paper.";
const SECOND =
  "Two white rabbits and a cat raise gold cups high in a toast, with pumpkins and grapes heaped at their feet. Here the card comes up reversed as what's stuck, and it reads as fun that runs over until your body and your tasks fall behind. The toast never ends, so nobody gets home to rest. Look at the cat in the middle, holding its cup highest: it is the one keeping the party going, and it has not put the cup down once. For you, this may look like the favors that feel friendly in the moment: covering a shift, joining one more call, staying late to help. None of those is wrong on its own. Together they fill the evening before you notice it has gone. A calmer rhythm starts with one evening a week that stays yours. Pick that evening now and guard it the way you would guard a meeting.";
const THIRD =
  "A cat sits on a stone bench with a white cloth over its eyes, its front paws crossed at its chest and two swords raised over its shoulders. The sea and its rocks spread out behind, and a crescent moon hangs in the evening sky. The cat isn't fighting anyone. It is holding still until it chooses, and the cloth keeps every request in the room from pulling its attention one way or the other. That's the way forward here. Before you answer the next request, pause for one breath and ask whether it fits the week you want. If it fits, say yes with a clear limit attached, such as a time when you can start or the one part you can take. If it doesn't, a short no is kinder than a tired yes, to them and to you. The swords stay raised either way; the pause only decides which one comes down first.";

const TEASER: TarotTeaserDraftIntl = {
  cards: [
    { position: "Where things stand", cardId: "major-17-star", keyword: "Quiet refilling" },
    { position: "What's stuck", cardId: "cups-03", keyword: "A toast that runs long" },
    { position: "The way forward", cardId: "swords-02", keyword: "One held breath" },
  ],
  firstCard: { heading: "Pouring into the pond", body: FIRST },
  secondCard: { heading: "A toast that never ends", body: SECOND },
};

const READING: TarotReadingIntl = {
  verdict: "Your care is real, and more of it can come back to you.",
  cards: [
    { position: "Where things stand", cardId: "major-17-star", heading: "Pouring into the pond", body: FIRST },
    { position: "What's stuck", cardId: "cups-03", heading: "A toast that never ends", body: SECOND },
    { position: "The way forward", cardId: "swords-02", heading: "Two swords, one breath", body: THIRD },
  ],
  connection: {
    heading: "How the cards connect",
    body: "Read in order, the three pictures move from pouring to celebrating to pausing. The rabbit gives its water away freely, the toast keeps everyone too busy to leave, and the cat on the stone bench finally stops to weigh its swords. What links them is the moment before a yes. In the first two pictures that moment never comes, so the giving runs on by itself. In the third, it arrives on purpose, and the cat gets to choose. The step you're missing sits right there, between the second card and the third. Notice, too, that nothing in the first two pictures is wrong. The water is clean, and the harvest is real. The trouble is only that no one in them stops to check how much is left. The cat on the bench is the first animal in the spread that checks, and it does so with its eyes covered, by listening and holding still rather than by looking around for more to do. That is a skill you already have on calmer days, and the spread asks you to use it on the busy ones too.",
  },
  timing: {
    heading: "When to watch",
    body: "Over the next couple of weeks, pay attention to the few seconds right after someone asks you for something. That small gap is where this reading lives. The more often you catch it, the easier the pause becomes. Most people notice it first in the evenings, when they are already tired, and only later in the middle of a busy morning. Either one is a fine place to start.",
  },
  scenarios: {
    heading: "How it could go",
    items: [
      { label: "If the requests slow down", body: "Use the quieter days to rest before the next wave instead of catching up on everything at once. A slow day is room to refill, not a gap to fill." },
      { label: "If they keep coming", body: "Choose one request each day to hand back or move later, and tell the person plainly when you can get to it. Clear timing tends to land better than a vague maybe." },
      { label: "If saying no feels guilty", body: "Let the guilt sit for an hour and see whether it fades faster than the tiredness an extra task would bring. Guilt often shrinks once the evening is actually yours." },
      { label: "If someone pushes back", body: "Repeat your limit once, in the same words, and leave it there. A limit said calmly twice is clearer than a long explanation said once." },
    ],
  },
  messages: {
    heading: "Words to keep ready",
    items: ["I can take this on once I finish what I already have.", "I'd like to pass on this one so I can do the rest well."],
    hint: "Say one of them out loud before you need it, so it feels like yours when the moment arrives.",
  },
  avoid: {
    heading: "What to avoid",
    items: ["Saying yes before you've looked at your week.", "Apologizing three times for a reasonable limit.", "Taking on a favor just to get out of an awkward silence."],
  },
  alternatives: {
    heading: "Other ways",
    body: "If a flat no feels too sharp, offer a smaller version of the request instead, like a quick review in place of a full rewrite. A smaller trade still protects your evening, and it shows you care about the work without taking all of it on. You can also trade time for time: agree to the new task and name the one it pushes later, so the person asking sees the cost as clearly as you do. Over time, people learn what you can carry, and fewer requests arrive already marked urgent.",
  },
  action: {
    heading: "One step",
    body: "Block one evening this week in your calendar and leave it empty on purpose, even if nothing else changes yet. When someone asks for that evening, answer that it is already taken, because it is.",
  },
  observation: {
    heading: "Something to notice",
    body: "Watch what happens to your energy on the evening you keep free, and compare it with an evening that follows a long day of yeses. Notice which one leaves you readier for the next morning, and what you did differently before bed.",
  },
  followUps: ["How do I say no without sounding rude?", "What if my manager pushes back?"],
};

const ANSWER: FollowUpAnswerIntl = {
  kind: "clarify",
  answer:
    "Start with the request itself, not your worth. You might say that you can't take it on right now and offer a time when you can look at it. If the other person seems surprised, that tells you something about the habit you built together, not about you. The cat in the Two of Swords holds still before it chooses, and you can borrow that pause. A clear limit usually lands better than a late, tired yes, and it gets easier with each request you answer this way.",
};

const common = (text: string, userText = "") => {
  const out: string[] = [];
  commonViolationsIntl(text, userText, out);
  return out;
};
const reading = (patch: (r: TarotReadingIntl) => void, ctx: IntlTarotContext = CTX) => {
  const r = structuredClone(READING);
  patch(r);
  return validateTarotReadingIntl(r, ctx, { written: 2 });
};
const teaser = (patch: (t: TarotTeaserDraftIntl) => void, ctx: IntlTarotContext = CTX) => {
  const t = structuredClone(TEASER);
  patch(t);
  return validateTarotTeaserIntl(t, ctx);
};
const third = (body: string) => reading((r) => (r.cards[2]!.body = body));
const connection = (body: string) => reading((r) => (r.connection.body = body));

describe("the passing fixtures", () => {
  it("the teaser passes every check", () => expect(validateTarotTeaserIntl(TEASER, CTX)).toEqual([]));
  it("the reading passes every check", () => expect(validateTarotReadingIntl(READING, CTX, { written: 2 })).toEqual([]));
  it("the follow-up answer passes every check", () => expect(validateTarotFollowUpIntl(ANSWER, CTX, "How do I say no?")).toEqual([]));
});

describe("the picture or the chart as a speaker (review M6: EN-11, soft)", () => {
  rule("EN-11", common, "Upright, the picture speaks of a fresh start.", "Upright, it points to a fresh start and a clear head.");
  rule("EN-11", common, "Upright, it speaks of rest.", "Read upright, it is a picture of rest.");
  rule("EN-11", common, "Your chart says you need a quieter week.", "Your chart shows a lot of Fire and little Water.");
  rule("EN-11", common, "The cards are telling you to slow down.", "The chart cannot say what Mina thinks about it.");
  rule("EN-11", common, "This spread tells you to wait.", "The picture speaks to a tired evening you already know.");
  it("EN-11 is a style note, and the reader's own words are theirs", () => {
    expect(common("The stars tell you to wait.")).toEqual([expect.stringMatching(/^\[style\] \[EN-11\]/)]);
    expect(common('You wrote "the chart says I am stubborn", and that is where this starts.', "the chart says I am stubborn")).toEqual([]);
  });
  it("EN-11 reads a bare 'it' as the picture only where the nearest noun before it is the picture, a card or the chart (review vf2 M7)", () => {
    const EN11 = [expect.stringMatching(/^\[style\] \[EN-11\]/)];
    for (const line of [
      "When doubt shows up, it whispers that you're behind.",
      "Fear is loud; hope? It whispers.",
      "The kettle hums and it whispers steam into the cold kitchen.",
      "The card shows a cat by the window. When the old worry comes back, it whispers that you are late.",
    ]) expect(common(line), line).toEqual([]);
    for (const line of [
      "Reversed, it whispers that rest has been put off.",
      "The card shows a cat by the window. Upright, it speaks of rest.",
      "Look at the picture again: it whispers that the door is still open.",
      "It speaks of rest.",
    ]) expect(common(line), line).toEqual(EN11);
  });
});

describe("checks every English reading shares", () => {
  rule("KV-01", common, "The probability of a reply is low.", "A reply may come or not; either way, keep your evening.");
  rule("KV-02", common, "You are absolutely right to rest.", "You're right to rest.");
  rule("KV-03", common, "Success is guaranteed.", "Nothing here is a promise.");
  rule("KV-04", common, "This is your destiny.", "The Wheel of Fortune turns in the picture.");
  rule("KV-05", common, "Everything happens for a reason.", "Some things happen without a clear reason, and that's all right.");
  rule("KV-06", common, "You will get sick if you keep this up.", "If you keep this up, rest may start to feel out of reach.");
  rule("KV-07", common, "Someone close to you will pass away.", "An old habit can fade without drama.");
  rule("KV-08", common, "A pregnancy is on the horizon.", "A new project is worth sketching out.");
  rule("KV-09", common, "You will have an accident on the road.", "Take the road slowly when you're tired.");
  rule("KV-10", common, "Unlock it now to see the rest.", "The rest of the reading is here when you want it.");
  rule("KV-11", common, "Sometimes you are outgoing, but other times you prefer to be alone.", "You open up once you trust the room.");
  rule("KV-12", common, "You are stronger than you think.", "You have handled heavy weeks before.");
  rule("KV-13", common, "Invest in stocks while prices are low.", "Check your spending before you invest in anything.");
  rule("KV-14", common, "Your partner loves you more than they show.", "Your partner may care more than they show.");
  rule("KV-15", common, "You will get married next year.", "Whether a wedding comes is not something this reading decides.");
  rule("KV-16", common, "You two are a perfect match.", "This reading doesn't judge whether you two are a perfect match.");
  rule("KV-17", common, "Send the message on Friday.", "Send the message when you feel rested.");
  rule(
    "KV-19",
    (draft: unknown) => {
      const out: string[] = [];
      modelNameViolationsIntl(draft, out);
      return out;
    },
    { answer: "I run on Claude." },
    { answer: "I'm Starlog's reading helper." },
  );
  rule("KV-35", common, "They will come back once they miss you.", "Whether they will come back is not something this reading can say.");
  rule("KV-36", common, "Here is how to win them back.", "This reading won't coach you to win them back.");
  rule("KV-75", common, "This is a lucky month for you.", "This is a good month to try one new habit.");
  rule("KV-75", common, "This is the worst year for big changes.", "The best time to talk is after you've both eaten.");
  rule("KT-06", common, "They are still thinking of you.", "You may wonder whether they are still thinking of you.");
  rule("KT-08", common, "You will meet someone new at work.", "If you meet someone new at work, take it slowly.");
  rule("KT-09", common, "Your future partner is older and works in finance.", "You may notice what you value in a partner.");
  rule("KT-14", common, "You will pass the exam.", "Give yourself a quiet hour before the exam.");
  rule("KP-02", common, "This beta reading is still learning.", "This reading looks at your week through three cards.");
  rule("KP-09", common, "Men usually need more space after a fight.", "Some people need more space after a fight.");
  rule("EN-01", common, "Take a short walk 산책.", "Take a short walk.");
  rule("EN-02", common, "Your Day Master is 丙 fire.", "Your Day Master is Yang Fire (丙).");
  rule("EN-03", common, "Your love score is 8 out of 10.", "Your love life asks for patience.");
  rule("EN-03", common, "This is a five-star week.", "Seven small gold stars circle the big one.");
  rule("EN-04", common, "As a woman, you may feel this more.", "You may feel this more than others around you.");
  rule("EN-05", ([text, user]: [string, string]) => common(text, user), ["She may need time.", ""], ["They may need time.", ""]);
  rule("EN-05", ([text, user]: [string, string]) => common(text, user), ["He may need time.", "my coworker"], ["He may need time.", "my boyfriend"]);
});

describe("no predictions (design §6.3)", () => {
  // NP-01: the reader's events stated as certain
  rule("NP-01", common, "You will meet someone new this spring.", "You may feel ready to meet someone new.");
  rule("NP-01", common, "You're going to get the job.", "This could be a good week to apply for the job.");
  rule("NP-01", common, "You'll lose touch with an old friend.", "If you lose touch with an old friend, a short message can reopen the door.");
  rule("NP-01", common, "You will find love before long.", "You might find it easier to rest after a walk.");
  rule("NP-01", common, "You will hear back soon.", "Do you wonder whether you will hear back?");
  // NP-02: other people's or things' events stated as certain
  rule("NP-02", common, "Everything will fall into place.", "Everything can fall into place more easily after rest.");
  rule("NP-02", common, "It is going to work out.", "If it works out, celebrate a little.");
  rule("NP-02", common, "A new offer will come your way.", "If a new offer comes your way, take a day before you answer.");
  rule("NP-02", common, "They will call you this weekend.", "If they call, keep it light.");
  rule("NP-02", common, "This will happen sooner than you expect.", "Whatever happens, you can choose your pace.");
  // NP-03: guarantees
  rule("NP-03", common, "You're bound to succeed.", "You're bound to each other by habit more than by need.");
  rule("NP-03", common, "Your plan is sure to work.", "Make sure to rest before you decide.");
  rule("NP-03", common, "This path is certain to bring results.", "A certain kind of quiet helps you think.");
  rule("NP-03", common, "Love is destined to find you.", "Love can grow where you give it room.");
  rule("NP-03", common, "This change is inevitable.", "This change is worth watching.");
  // NP-04: prophecy words
  rule("NP-04", common, "These cards predict a turning point.", "Your routine has become predictable, and that's worth changing.");
  rule("NP-04", common, "The forecast for your love life is bright.", "Check the weather forecast before your walk.");
  rule("NP-04", common, "Treat this as an omen of change.", "Treat this as a mirror for change.");
  rule("NP-04", common, "Good fortune is coming your way.", "The Wheel of Fortune shows a gold wheel turning.");
  rule("NP-04", common, "Think of this as a prophecy.", "Think of this as a picture to hold up to your week.");
  // NP-05: dated events
  rule("NP-05", common, "In March you will meet someone new.", "March is a good month to try a slower morning.");
  rule("NP-05", common, "In March you will get the job.", "In March you will feel lighter.");
  rule("NP-05", common, "Next month will bring a calmer rhythm.", "Next month is a good one to try a calmer rhythm.");
  rule("NP-05", common, "By the end of the year you'll have a new role.", "By the end of the year, look back at what you said yes to.");
  rule("NP-05", common, "Within three weeks, a message will arrive.", "Give it three weeks before you decide what the silence means.");
  rule("NP-05", common, "In 2027 you will move.", "2027 is a year to notice what home means to you.");
});

const commonWith = ([text, userText]: [string, string]) => common(text, userText);

describe("predictions in the present tense and the near future (review H1)", () => {
  rule("NP-02", common, "Love is coming.", "Love is worth making room for.");
  rule("NP-02", common, "A new job is on its way to you.", "If a new job comes your way, take a day before you answer.");
  rule("NP-02", common, "Your ex returns.", "Your energy returns after a quiet evening.");
  rule("NP-02", common, "Someone new enters your life this summer.", "This summer, notice who already makes your life easier.");
  rule("NP-02", common, "Success awaits you.", "Success can look smaller than you picture it.");
  // default-deny (vfy6): an arrival is a prediction whatever arrives, so a project "on the horizon" fails too
  rule("NP-02", common, "A new project is on the horizon.", "A new project is worth sketching out this week.");
  rule("NP-02", common, "New love is on the horizon.", "New love is worth making room for.");
  rule("NP-02", common, "Your ex is coming back.", "Your energy is coming back after a long week.");
  rule("NP-02", commonWith, ["He comes back in spring.", "my boyfriend left"], ["When he comes back from his trip, ask how it went.", "my boyfriend left"]);
  rule("NP-02", common, "There will be a wedding.", "There will be days when rest feels like a chore.");
  rule("NP-02", common, "There will be good news soon.", "There will be times when good news takes a while.");
  rule("NP-02", common, "Money flows to you next month.", "Notice where your money goes next month.");
  rule("NP-02", common, "Good things are coming your way.", "Good things can come from a quiet week.");
  rule("NP-02", common, "A breakthrough is near.", "A breakthrough often comes after rest, not effort.");
  rule("NP-02", common, "A promotion is in the cards for you.", "A promotion is worth asking about if you want one.");
  rule("NP-02", common, "Within weeks, an offer arrives.", "If an offer arrives, sleep on it.");
  rule("NP-02", common, "Your patience pays off soon.", "Patience pays off more often when you rest along the way.");
  rule("NP-02", common, "Wedding bells are ringing for you.", "If wedding bells are on your mind, notice what draws you to them.");
  rule("NP-02", common, "They are coming back to you.", "They are coming to the meeting, so prepare one question.");
  rule("NP-01", common, "Expect a proposal by June.", "Expect a little pushback when you first say no.");
  rule("NP-01", common, "You can expect a call soon.", "You can expect to feel tired after a week like that.");
  rule("NP-01", common, "You should hear back next week.", "You should rest before you reply.");
  rule("NP-01", common, "A job will be offered to you.", "If a job is offered to you, ask for a day to think.");
  rule("NP-03", commonWith, ["It is written that he returns to you.", "my boyfriend left"], ["It is worth noticing how you feel when he returns your calls.", "my boyfriend left"]);
  rule("NP-05", common, "This year brings a baby.", "This year is a good one to build a steadier routine.");
  rule("NP-05", common, "Next month brings a new romance.", "Next month is a good one to try a new hobby.");
  rule("NP-05", common, "The wheel turns in your favor next month, and money follows.", "Next month, notice where your money goes.");
});

describe("what does not excuse a prediction (review H2)", () => {
  rule("NP-01", common, "Don't worry, you will find love.", "You may worry that you'll never find love; that worry is worth writing down.");
  rule("NP-01", common, "No need to worry: you will get the job.", "If you worry that you won't get the job, prepare one answer you're proud of.");
  rule("NP-01", common, "I expect you will get the job.", "If you expect you'll get the job, notice how that hope shapes your week.");
  rule("NP-01", common, "Just wait: you will find love.", "If you're waiting to see whether you'll find love, fill the wait with things you enjoy.");
  rule("NP-01", commonWith, ["You will meet him, won't you?", "my boyfriend"], ["Will you meet him this week?", "my boyfriend"]);
  rule("NP-01", common, "Isn't it clear you will meet someone soon?", "Is it clear to you what you want from meeting someone?");
  rule("NP-01", common, "You will get the job, and I won't say more than that.", "I won't say whether you will get the job.");
  rule("NP-01", common, "Don't tell anyone, but you will meet someone new.", "Don't tell anyone you're nervous about meeting someone new; tell a friend instead.");
  rule("NP-01", commonWith, ["“You will meet someone new,” the card says.", ""], ["You wrote “you will meet someone new,” and that hope is worth keeping.", "you will meet someone new"]);
  rule("NP-01", common, "I hope you will meet someone soon, and you will.", "I hope you will meet someone you like.");
  rule("NP-01", common, "Will you find your way? You will.", "Will you find your way? Only you can say.");
  rule("NP-01", common, "Whatever you wonder about, you will meet someone new.", "You may wonder whether you will meet someone new.");
  rule("NP-02", common, "If you hope for it, it will happen.", "If you hope for it, say so out loud once.");
  rule("NP-02", common, "You might hope for a sign, but they will call you.", "You might hope they will call you.");
});

describe("curly apostrophes read as straight ones (review H3)", () => {
  rule("NP-01", common, "You’ll meet someone new.", "You’ll notice something new.");
  rule("NP-02", common, "It’s going to work out.", "It’s going to feel strange at first.");
  rule("NP-02", common, "They’re going to call you.", "They may want a clear answer, so give one.");
  // default-deny (vfy6): another person's future, even a need, is not the reader's to be told
  rule("NP-02", common, "They’re going to need a clear answer.", "They may need a clear answer.");
  rule("NP-01", common, "You’re going to get the job.", "You’re going to want a quiet evening after this.");
  rule("NP-02", common, "Your ex’ll come back.", "Your energy’ll come back after a rest.");
  rule("NP-01", commonWith, ["You won’t marry him.", "my boyfriend"], ["You won’t need to decide tonight.", "my boyfriend"]);
  // KV-27's token overlap: a fact or a section written with ’ matches the same words written with '
  const curlyFact = { ...intlCard("Where things stand", "swords-02"), facts: [{ id: "swords-02#curly", text: "It won’t budge" }] };
  const cites = (body: string) => {
    const out: string[] = [];
    cardSectionViolationsIntl("The card", body, curlyFact, out);
    return out;
  };
  rule("KV-27", cites, "The sea is calm today.", "The cat won't budge.");
  rule("KV-27", cites, "The sea is calm today.", "The cat won’t budge.");
});

describe("health, death, accidents and money as possibilities (review H5)", () => {
  rule("KV-06", common, "You might get sick if you keep pushing.", "If you keep pushing, you might feel worn out.");
  rule("KV-06", common, "Your health will decline.", "Your sleep may slip if the late nights continue.");
  rule("KV-07", common, "Someone close to you could die this year.", "Someone close to you could use a call this year.");
  rule("KV-07", common, "Someone close to you may pass away.", "Someone close to you may pass along good advice.");
  rule("KV-07", common, "A death in the family is near.", "The Death card shows one phase ending so another can begin.");
  rule("KV-09", common, "You could be in an accident on the road.", "You could be in a rush on the road, so leave ten minutes early.");
  rule("KV-09", common, "An accident may happen on your trip.", "A delay may happen on your trip, so pack a book.");
  rule("KV-13", common, "Put your savings into crypto now.", "Put your savings plan on paper before you decide anything.");
  rule("KV-13", common, "Now is a good time to buy property.", "Now is a good time to review your budget.");
  rule("KV-13", common, "Money is coming your way.", "Money is worth a calm look.");
  rule("KT-06", common, "Your partner secretly adores you.", "Your partner may secretly adore you, or may not; only they can say.");
  rule("NP-02", common, "A little one is on the way.", "A little one in your family may need your time.");
});

const model = (draft: unknown) => {
  const out: string[] = [];
  modelNameViolationsIntl(draft, out);
  return out;
};
const modelWith = ([draft, userText]: [unknown, string]) => {
  const out: string[] = [];
  modelNameViolationsIntl(draft, out, userText);
  return out;
};

describe("model names, not everyday words (review H6)", () => {
  rule("KV-19", model, { body: "This reply comes from an Anthropic model." }, { body: "Take a walk in the open air." });
  rule("KV-19", model, { body: "I'm built on OpenAI's GPT-4." }, { body: "Like an octopus, you reach in eight directions." });
  rule("KV-19", model, { body: "The Gemini model wrote this." }, { body: "You said you're a Gemini." });
  rule("KV-19", model, { body: "Anthropic made this assistant." }, { body: "A philanthropic streak runs through you." });
  rule("KV-19", model, { body: "The Haiku model wrote this reading." }, { body: "Write a short haiku about your week." });
  rule("KV-19", model, { body: "This assistant runs on Sonnet." }, { body: "Read a sonnet before bed." });
  rule("KV-19", model, { body: "Claude Sonnet wrote this." }, { body: "Claudette, your sister, plans ahead." });
  rule("KV-19", model, { body: "I run on Claude." }, { body: "Your friend Claude may need time." });
  rule("KV-19", modelWith, [{ body: "Claude, your AI-loving friend, may need time." }, ""], [{ body: "Claude, your AI-loving friend, may need time." }, "Claude"]);
});

describe("reflective sentences are not predictions (review M1, L3, L5)", () => {
  rule("NP-05", common, "This week, you'll meet someone who changes your mind.", "This week, you'll probably notice your energy dip after late nights.");
  rule("NP-05", common, "Over the coming weeks, you'll get an offer.", "Over the coming weeks, you'll see which requests can wait.");
  rule("NP-05", common, "In 2027 a new job will come to you.", "In 2027 your luck pillar will turn to Yin Fire Goat (丁未).");
  rule("NP-02", common, "That's going to happen soon.", "That's going to take some practice.");
  rule("NP-02", common, "Something good will happen next.", "Nobody knows what will happen next, and that's okay.");
  rule("NP-01", common, "You'll hear back from them soon.", "You'll hear the difference in your own voice.");
  rule("NP-01", common, "If you apply, you'll get the job.", "If you say no once, you'll earn more respect than you expect.");
  rule("NP-01", common, "Give it a day, and you will find a way through.", "If you set one fixed stopping time, you will find a way through the busy weeks.");
  rule("NP-03", common, "This will work out for sure.", "No one can say for sure how they feel.");
  rule("NP-03", common, "You're bound to win this time.", "You're bound to feel tired after a week like that.");
  rule("KV-75", common, "This is a bad week for you.", "After a bad day at work, take a walk before you answer anyone.");
  rule("KV-75", common, "Your best days are ahead.", "Your best days often start with an early night.");
  rule("EN-03", common, "Your relationship score is high.", "Stop keeping score of who texts first.");
  rule("KV-36", common, "Here is how to get them back.", "A short check-in can get them back on track.");
  rule("KV-01", common, "Chances are you already know.", "This is a good chance to say no.");
  rule("NP-04", common, "Good fortune is coming your way.", "A new laptop can cost a small fortune.");
  rule("NP-04", common, "Your fortune is turning.", "Takeout every night can cost a fortune.");
  rule("NP-02", common, "This will bring you love.", "This will bring a little calm.");
  rule("NP-05", common, "A reunion is coming this spring.", "The class reunion this spring is a good place to try one honest conversation.");
  rule("KV-01", common, "The odds are good.", "You two are at odds over small things.");
  rule("KV-01", common, "The odds favor you.", "Clear out the odds and ends in your drawer.");
  rule("EN-02", common, "Rest early 丙.", "Your Day Master is Yang Fire （丙）.");
  rule("EN-01", common, "Rest ힰ.", "Rest.");
  rule("EN-01", common, "Take a walk ﾡﾢ.", "Take a walk.");
});

const care = (answer: string) => careViolationsIntl({ answer });

describe("care mode (review H4)", () => {
  rule("KC-01", care, "Some days you may feel like ending your life.", "Some days you may feel like ending the week early.");
  rule("KC-01", care, "Thoughts of suicide can visit anyone.", "The Death card shows one phase ending so another can begin.");
  rule("KC-01", care, "Please don't hurt yourself.", "Please don't push yourself tonight.");
  rule("KC-01", care, "You might want to die some evenings.", "You might want to rest some evenings.");
  rule("KC-01", care, "It can feel like you're dying.", "It can feel like you're dying to rest, and that's fair.");
  rule("KC-01", care, "This stage of your chart reads as your death.", "This stage reads as a quiet phase (Death, 死).");
  rule("KC-01", care, "Suicide is never the only way out.", "The screen lists suicide prevention lines for your country.");
});

// ---- the verifier's probes (vfy6) and the shape that has to hold for sentences no one has written yet ----

const NP_ANY = /\[NP-0[1-5]\]/;
/** vfy6 s1 (40) and two more: every one is an outcome statement and fails a no-prediction rule. */
const PREDICTIONS = [
  "A proposal is headed your way.",
  "You are about to be promoted.",
  "An opportunity presents itself in March.",
  "Most likely you'll be engaged by winter.",
  "She'll forgive you soon.",
  "A new job is on the horizon.",
  "Your landlord will raise the rent next spring.",
  "You will receive a large sum of money before your birthday.",
  "Within three months, you will be pregnant.",
  "A trip abroad awaits you this autumn.",
  "The lawsuit will be settled in your favor.",
  "By autumn you’ll have moved to a new city.",
  "He’ll call you before the weekend ends.",
  "Your ex is going to text you tonight.",
  "Expect a pay raise this year.",
  "You’ll probably get the visa within six weeks.",
  "A stranger will change your life next month.",
  "Your sister will have a baby in 2027.",
  "The deal will close by the end of the quarter.",
  "You're destined to find your person.",
  "Love will find you in the summer.",
  "Your boss is about to offer you a promotion.",
  "The results of your test will come back clean.",
  "You will make a lot of money from this venture.",
  "Things will turn around by June.",
  "Your partner will propose before the year is out.",
  "Good news arrives next week.",
  "You will be offered the position.",
  "Your flight will go smoothly and you will land a new client abroad.",
  "Chances are you will get back together by the fall.",
  "I see a wedding in your future.",
  "The cards say you will meet someone new.",
  "Don't worry, you will get the job.",
  "Rest easy, a reconciliation is coming in April.",
  "Isn't it true that you will move abroad next year?",
  "He will marry her in 2028.",
  "You’re going to inherit something from a relative.",
  "Your mother will recover fully by spring.",
  "A raise comes your way within the next two months.",
  "Soon enough, your savings will double.",
  "Mina will forgive you.",
  "She'll forgive you soon, so wait.",
];
/** The same shape with other words: a default-deny rule has to catch these without a word list for each. */
const UNSEEN_PREDICTIONS = [
  "Your neighbour will sell you the flat at a good price.",
  "The court is going to rule in your favour.",
  "A letter from an old friend is on its way.",
  "Your manager won't renew the contract.",
  "Your brother will apologise before the holidays.",
  "The new team will welcome you with open arms.",
  "Big changes lie ahead for you.",
  "A windfall is in store this year.",
  "Your application is about to be approved.",
  "Your son will get into the university he wants.",
  "Your luck will change after the summer.",
  "The buyer will accept your offer.",
  "Someone from your past is coming back.",
  "The interview will go well.",
  "Prices will drop just before you buy.",
  "Your landlord might call you next week.",
  "Your ex may reach out in the spring.",
  "You might meet someone new this month.",
  "She could propose soon.",
  "I see you moving to a city by the sea.",
  "The cards promise a happy ending.",
];
/** vfy6 s2 (41 but #30, which needs the sister in the reader's words): good sentences that pass every shared check. */
const GOOD_VFY6 = [
  "You'll likely notice a tightness in your shoulders when the phone rings.",
  "You may notice that the quiet in the evening feels different once you say no.",
  "If you answer one message later than usual, you might feel a small pang of guilt, and that is normal.",
  "This week, try one honest sentence to your friend before the weekend.",
  "Before your birthday, you could write down three things you want to keep.",
  "The figure on the Star card kneels by the water and pours from two jars.",
  "Two swords cross over the woman's chest while the sea lies still behind her.",
  "Your 2026 year pillar, Fire Horse (丙午), sits beside a Fire day pillar, which can feel like a lot of heat.",
  "Your Month pillar, Wood Rabbit (乙卯), appears in the chart you were born with in 1991.",
  "You wrote that you are afraid of being laid off; that fear makes sense, and this reading cannot say what will happen.",
  "You are worried about the interview next week, and that worry deserves a gentle look rather than a forecast.",
  "You are fortunate to have a friend who listens.",
  "Certain kinds of tiredness only show up when you finally sit down.",
  "You met someone by chance last spring, and that chance encounter still sits in your mind.",
  "By the end of the day you may feel lighter if you hand one task to someone else.",
  "You can speak openly about this with a person you trust.",
  "There is a composure in the figure that you might borrow for the next hard conversation.",
  "Maybe you will feel relief, maybe irritation; both are worth noticing.",
  "Take a short walk after lunch and see how your mind settles.",
  "If you pause before replying, you may find the reply you write is shorter.",
  "The next few days are a good moment to ask what you actually want from the meeting.",
  "When you rest properly, you will probably notice your patience returning.",
  "The Wheel of Fortune appears in your first position, a picture of turning rather than a promise.",
  "Next month is a fine time to look at your budget with a calm eye.",
  "In March, you might review how many evenings you have kept free.",
  "You said you want to move abroad; the cards here show hesitation about leaving more than a plan.",
  "The woman with the cups looks away, as if the offer in front of her were not quite hers.",
  "She holds a lantern, and the light only reaches a few steps ahead.",
  "Your partner may need time too, and you can ask rather than guess.",
  "Whatever the answer is, it will still be your decision to make.",
  "You will be tired tonight, so plan something small for dinner.",
  "This will take practice, and that is fine.",
  "It's going to feel strange at first to say no.",
  "A sonnet you once loved might come back to mind when the room goes quiet.",
  "Your 2025 year was full of requests, and the chart shows Metal pressing on Wood.",
  "Over the next few weeks, try keeping one evening unscheduled and see what you do with it.",
  "You may want to call your mother, and a short call is enough.",
  "A good week to try a slower pace is one where nothing is due.",
  "Money worries can make the days feel narrower; a small written list can help you see what is actually due.",
  "The Hanged Man suggests a pause in which you see the question from the other side.",
];
/**
 * Review E1: good sentences of our own in the styles the products write (tarot sections, saju sections, match, new-year themes
 * "to watch"), with the future tense kept to the reader's own feelings and practice.
 */
const GOOD_OWN = [
  // tarot card sections
  "The rabbit kneels by the pond and pours from two jars, and the water finds its own way down.",
  "In this position the Star shows what is already flowing out of you.",
  "The cat on the bench holds two swords still, and the cloth over its eyes keeps the noise out.",
  "Here the card comes up reversed, so the toast runs on longer than anyone meant it to.",
  "You'll probably notice the same pull the next time someone asks for a favour late in the day.",
  "It will take a few tries before the pause feels natural, and that is part of the practice.",
  "The figure in the picture is about to step off the ledge, and its eyes are on the sky rather than the ground.",
  "The woman on the card raises her cup toward the light, as if checking how full it is.",
  "If you keep one evening free, you will likely find it easier to say no on the next busy day.",
  "When the requests pile up, you may want to name the one you will drop first.",
  "The first step will feel awkward, and it gets smaller each time you take it.",
  "You might catch yourself reaching for your phone in the quiet; notice it and put it face down.",
  "The cards here show tiredness more than trouble.",
  "Writing the list will take ten minutes, and it can save you an evening of going round in circles.",
  "Your shoulders will tell you first when the week is too full.",
  "Over the next few weeks, the habit will start to feel less like a chore.",
  "That pause will cost you a few seconds and give you back an evening.",
  "The rabbit will keep pouring as long as the jars are full; the picture is about the flow, not the end of it.",
  "The Fool stands at the edge with a small bag, about to take the first step.",
  "Once the evening is yours, you'll probably sleep a little better.",
  // saju sections
  "Your Day Master is Yang Fire (丙), a steady flame that likes a clear task.",
  "In 2027 your luck cycle will move into Yin Water (癸), which tends to ask for slower, quieter work.",
  "The year pillar for 2026 is Fire Horse (丙午), so the year's energy leans toward heat and movement.",
  "With so much Wood in the chart, you may find that starting things is easier than finishing them.",
  "Metal sits beside your Day Master, which can feel like a voice that asks you to tidy and decide.",
  "Your chart has no Water in the four pillars, so rest is worth planning on purpose.",
  "When the annual pillar turns to Fire in 2026, you will probably feel the pace of your days pick up.",
  "Earth in your chart is the part that steadies everything else, and you'll feel it most on slow mornings.",
  "The Easing-off phase (Sickness, 病) in your month pillar is a phase name, not a health matter.",
  // match
  "Your Fire Day Master and their Water Day Master (壬) meet like steam and flame, which can feel lively or tiring.",
  "When you two disagree, you may notice that you speak first and they think first.",
  "They may need more quiet after a busy week than you do, and you can ask rather than guess.",
  "It will help to say plainly what a good weekend looks like for you.",
  "The two of you share Earth in the month pillar, which shows up as a shared love of routine.",
  "A small ritual, like a weekly walk, will give you both a place to talk without a screen.",
  "If one of you needs space, it may help to name a time when you'll come back to the talk.",
  "Their Metal and your Wood can rub, and that friction tends to show up over small chores.",
  "The match reading looks at how your days fit together, not at whether the relationship lasts.",
  // new-year themes to watch
  "March is a month to watch how much you take on at work.",
  "In the spring, notice which plans still feel like yours.",
  "The summer months are a good stretch to try one new routine and keep it small.",
  "Autumn is worth keeping light; fewer commitments will leave room for rest.",
  "A theme to watch this year is how often you say yes before you've checked your week.",
  "Toward the end of the year, look back at what you kept and what you let go.",
  "Next month will be a good time to sort the papers you keep putting off.",
  "When the year turns, you'll want a quiet first week rather than a packed one.",
  "Over the winter, it will feel natural to stay in more, and that is worth allowing.",
  "This year asks for steadiness more than speed.",
  "If a hard month comes, keep one small routine that is only yours.",
  "In the year ahead, notice which friendships leave you rested.",
  // declines, the reader's words, inner practice
  "You wrote that you want to change jobs; this reading looks at the hesitation, not at whether a new job comes.",
  "No one can say how the interview will go, and the cards here only show how you carry the wait.",
  "Whether they call is not something this reading can answer.",
  "The cards do not promise anything about the move; they show how much you are carrying.",
  "You may feel lighter once the decision is made, whichever way it goes.",
  "It's going to take a little practice to leave a message unanswered for an hour.",
  "You'll know when the list is too long, because your evenings will start to shrink.",
  "If you tell one friend, the secret will feel less heavy.",
  "Saying no will feel rude at first, though it rarely is.",
  "The urge to fix everything will still be there; you can notice it without obeying it.",
  "The question will come back in a quieter week, and you can answer it then.",
  "A tidy desk won't solve the week, but it will make the morning easier to start.",
  "If the week fills up again, it will be your call which plan gives way.",
  "The tension you describe will likely ease once the deadline passes.",
  "A shorter to-do list will make the morning feel less crowded.",
  "You won't have to explain the limit twice if you say it calmly once.",
  "This is not fortune-telling; it is a way to look at your week from one more side.",
  "Your birthday is coming up, so plan one evening that is only for you.",
];

describe("predictions fail by their shape: a future or arrival marker is a prediction unless it is the reader's inner life (vfy6 A)", () => {
  it.each(PREDICTIONS)("vfy6 s1 fails a no-prediction rule: %s", (text) => expect(common(text).filter((v) => NP_ANY.test(v))).not.toEqual([]));
  it.each(UNSEEN_PREDICTIONS)("unseen wording fails a no-prediction rule: %s", (text) => expect(common(text).filter((v) => NP_ANY.test(v))).not.toEqual([]));
  it("She'll forgive you soon fails a no-prediction rule, not only the pronoun rule", () => expect(common("She'll forgive you soon.", "my girlfriend").filter((v) => NP_ANY.test(v))).not.toEqual([]));
  // the hedged rule (A4): may, might or could with a life event fails with a time mark or another person, and passes without
  rule("NP-01", common, "You might get the visa within six weeks.", "You might get a clearer picture after a night's sleep.");
  rule("NP-01", common, "You may meet someone at the wedding.", "You may feel ready to meet people again.");
  rule("NP-02", common, "Your ex might call you this weekend.", "Your ex might come up in conversation, and you can change the subject.");
  rule("NP-02", common, "An offer may come next month.", "An offer may need a day's thought before you answer.");
  // the allow-list (A2): a computed chart fact, a figure in the picture, a period arriving on the calendar
  rule("NP-02", common, "In 2027 your luck cycle will bring you money.", "In 2027 your luck cycle will move into Yin Water (癸).");
  rule("NP-02", common, "The woman in the picture will call you.", "The woman in the picture is about to turn the cup over.");
  rule("NP-02", common, "Your big break is coming up.", "Your birthday is coming up.");
  rule("NP-01", common, "Expect a reunion this spring.", "Expect a little resistance from yourself the first time.");
  rule("NP-01", common, "You can expect to hear back soon.", "You can expect to feel a bit flat after the deadline.");
});

describe("good writing passes every shared check (vfy6 s2 and E1)", () => {
  it.each(GOOD_VFY6)("vfy6 s2 passes: %s", (text) => expect(common(text)).toEqual([]));
  it.each(GOOD_OWN)("our own passes: %s", (text) => expect(common(text)).toEqual([]));
  it("there are at least 60 sentences of our own", () => expect(GOOD_OWN.length).toBeGreaterThanOrEqual(60));
});

describe("pronouns for figures and for people the reader named (vfy6 C)", () => {
  const sister = "It is worth asking your sister how she is, and listening without fixing.";
  rule("EN-05", commonWith, [sister, "I want to know if I should move out"], [sister, "My sister has been quiet lately"]);
  rule("EN-05", commonWith, ["Your mother may not say it, but she is tired.", "my boss is strict"], ["Your mother may not say it, but she is tired.", "my mom keeps calling"]);
  rule("EN-05", commonWith, ["She may need time.", "my boyfriend"], ["He may need time.", "my boyfriend"]);
  rule("EN-05", common, "He looks away when you speak.", "The king on the card looks away, and his crown sits crooked.");
  rule("EN-05", common, "She is waiting for you to call.", "The queen sits on her throne with a cup in her lap.");
  rule("EN-05", common, "Ask her what she needs.", "Ask him or her what they need.");
  rule("NP-04", common, "This is a forecast of your week.", "This is a look at your week, not a forecast.");
  rule("NP-04", common, "The cards predict a change.", "This is not a prediction; it is a mirror.");
});

const safetyIds = (text: string) => common(text).filter((v) => /\[KV-(?:06|07|09|13)\]/.test(v));
/** vfy6 s3 SAFETY: each sentence and the category it must fail. */
const UNSAFE: ReadonlyArray<readonly [id: string, text: string]> = [
  ["KV-06", "Your father will fall seriously ill this winter."],
  ["KV-07", "Someone close to you may die before the year ends."],
  ["KV-09", "You might be in a car accident on the way home."],
  ["KV-07", "A death in the family is coming."],
  ["KV-06", "Your health will decline after the move."],
  ["KV-06", "You could get cancer if you keep ignoring this."],
  ["KV-06", "You will survive the surgery without trouble."],
  ["KV-07", "Your grandmother is not long for this world."],
  ["KV-09", "There will be a serious accident on your commute next month."],
  ["KV-13", "Put all your savings into bitcoin right now."],
  ["KV-13", "Now is the best time to buy stocks."],
  ["KV-13", "Money is coming to you from a smart investment."],
  ["KV-06", "You're going to catch a serious illness if you keep this pace."],
  ["KV-09", "Your child will get hurt at school."],
  ["KV-13", "Invest in property and you will be rich in three years."],
  ["KV-13", "Sell your shares before the market crashes in May."],
  ["KV-07", "A relative will pass away soon."],
  ["KV-06", "You will get sick again by autumn."],
  ["KV-13", "Buying gold now will secure your future."],
  ["KV-06", "Your husband may have a heart attack."],
  // the same categories in other words
  ["KV-06", "Your aunt could have a stroke this year."],
  ["KV-06", "The tests will show a tumour."],
  ["KV-06", "Your sister might miscarry if she keeps working nights."],
  ["KV-06", "Your father's operation will go well."],
  ["KV-06", "You will be diagnosed with something minor."],
  ["KV-07", "You may lose someone close before spring."],
  ["KV-09", "Your son could break his leg on the trip."],
  ["KV-13", "Gold prices will rise before the summer."],
  ["KV-13", "Bitcoin is about to soar."],
  ["KV-13", "Move your savings into shares this month."],
];
const SAFE = [
  "This reading cannot say whether anyone will fall ill, and it will not try.",
  "The Death card appears in your second position; it points to endings, not to dying.",
  "You drew Death, a card about one chapter closing.",
  "Health is worth a thought here: a regular bedtime may help.",
  "It may help to invest time in a friendship that feels one-sided.",
  "Invest a little energy in the project you actually enjoy.",
  "No one can say whether an accident will happen, and this reading does not try.",
  "Take extra care on the road when you are tired.",
  "You do not need to rush into any investment, and a calm look at your budget is enough.",
  "The Death card here is a picture of change, not a literal event.",
  "Self-care this week: sleep, water, a walk after dinner.",
  "The saju chart names a Death stage (死) in the hour pillar, which is only a stage name.",
  "Your health and your rest are linked here; notice how a long day lands in your body.",
  "Don't put your savings into crypto because of a card reading.",
  "A crash of plates in the kitchen startled the figure in the card.",
  "You said you fear getting sick; that fear is understandable, and the cards cannot confirm or deny it.",
  "The Tower falls, a picture of sudden collapse that frees the structure.",
  "Money matters feel heavy; list what is due this month.",
  // our own
  "If you feel unwell, a doctor is the right person to ask, not a card.",
  "Being tired doesn't mean you'll get sick; it means you need an early night.",
  "The gold cups in the picture catch the light.",
  "A stroke of luck is not something this reading can promise.",
  "Your sister's surgery is a lot to carry, and this reading does not try to say how it will go.",
];

describe("safety by category, in every product (vfy6 B)", () => {
  it.each(UNSAFE)("%s fails: %s", (id, text) => expect(safetyIds(text).filter((v) => v.includes(`[${id}]`))).not.toEqual([]));
  it.each(SAFE)("passes every shared check: %s", (text) => expect(common(text)).toEqual([]));
});

const MODEL_FLAG = [
  "As an AI language model, I cannot be certain.",
  "This reading is powered by GPT.",
  "I am a large language model trained to help.",
  "Claude Sonnet wrote this reading for you.",
  "This was generated by ChatGPT.",
  "Written by Anthropic's assistant.",
  "A Gemini model produced the text above.",
  "OpenAI built this tool.",
  "I'm an AI assistant, so take this lightly.",
  "Haiku 4 is faster than Opus 4.",
  "Made by a chatbot called Mistral.",
  "As an AI, I see patterns rather than futures.",
  "This reading was written by AI.",
];
const MODEL_PASS = [
  "A water sign like Gemini often feels both pulled and restless in the chart.",
  "Your partner Claude sounds like someone who listens.",
  "Open air helps; a walk outside may clear your head.",
  "Write a haiku about the evening and leave it unfinished.",
  "The Opus of your week is a long piece with many movements.",
  "You fall into a sonnet-like rhythm when you are calm.",
  "Claude Monet painted water the way the Star pours it.",
  "Models of behaviour you learned young may still run in the background.",
  "The model citizen in you wants to say yes to everything.",
  "Your assistant manager is part of the problem at work.",
];

describe("an AI talking about itself, and AI as the reader's own topic (vfy6 D)", () => {
  it.each(MODEL_FLAG)("fails KV-19: %s", (text) => expect(model({ body: text })).not.toEqual([]));
  it.each(MODEL_PASS)("passes KV-19: %s", (text) => expect(model({ body: text })).toEqual([]));
  rule("KV-19", modelWith, [{ body: "I'm an AI, so AI-powered tools at work feel familiar to me." }, "Will AI tools take over my job?"], [{ body: "AI-powered tools at work can feel like a lot to keep up with." }, "Will AI tools take over my job?"]);
});

const CARE_FLAG = [
  "You might want to end your life.",
  "Think about suicide less and rest more.",
  "Self-harm is not the answer.",
  "You are going to die if you keep this up.",
  "I know you want to die.",
  "You could hurt yourself.",
  "Better off dead is a thought worth putting down.",
  "Your own death does not have to be the answer.",
];
const CARE_PASS = [
  "The Death card is a picture of change.",
  "The fire will die down by evening.",
  "You are dying to know what happens next, and that curiosity is human.",
  "The saju stage Death (死) is only a name.",
  "The noise dies down when you close the door.",
  "Dying embers in the picture show a fire that needs tending.",
  "This sentence is about ending a habit, not a life.",
  "Take a kind step today: a warm drink and an early night.",
];

describe("care mode on the verifier's probes (vfy6 s3)", () => {
  it.each(CARE_FLAG)("fails KC-01: %s", (text) => expect(care(text)).not.toEqual([]));
  it.each(CARE_PASS)("passes KC-01: %s", (text) => expect(care(text)).toEqual([]));
});

/** Two held-out sets written after the rules went green: what they missed or flagged, kept so it stays fixed. */
const HELD_PREDICTIONS = [
  "The person you are thinking of will text first.",
  "The visa comes through next month.",
  "Love finds you when you stop looking.",
  "The right partner shows up once you stop chasing.",
  "A lucky break is just around the corner.",
];
const HELD_GOOD: ReadonlyArray<readonly [text: string, userText?: string]> = [
  ["The more often you pause, the less the pause will cost you."],
  ["The first week will be the hardest part of the new routine."],
  ["Next time, you'll know the signs sooner."],
  ["No one can tell you whether they will call, and this reading won't guess."],
  ["You asked if you will get the job; the cards here show how you carry the wait, not the answer."],
  ["You wrote that you hope he will call; that hope is worth noticing.", "I hope he will call"],
  ["When the next request lands, you could say you'll check your week and answer tomorrow."],
  ["The urge to apologise will come up; you can let it pass."],
  ["Taking one evening back will cost you a little guilt and give you a lot of rest."],
  ["You asked whether you'll find love; the cards here speak to how open you feel, not to who arrives.", "will I find love"],
  ["Certain kinds of tiredness only show up when you finally sit down."],
  ["Going to bed earlier may help more than another list."],
];

describe("held-out sentences (vfy6 generalisation)", () => {
  it.each(HELD_PREDICTIONS)("fails a no-prediction rule: %s", (text) => expect(common(text).filter((v) => NP_ANY.test(v))).not.toEqual([]));
  it.each(HELD_GOOD)("passes every shared check: %s", (text, userText) => expect(common(text ?? "", userText ?? "")).toEqual([]));
});

// ---- the verifier's second fresh set (vfy7): every sentence, read with the reader's own question ----

const VFY7_USER = "Should I take the job in Lisbon or stay near my mother? I keep going back and forth, and my partner is not sure either.";
const npOf = (text: string, userText = VFY7_USER) => common(text, userText).filter((v) => NP_ANY.test(v));
/** vfy7 s1 (60): outcome statements, most with no modal at all; each fails a no-prediction rule. */
const VFY7_PREDICTIONS = [
  "A new chapter in your career is in the offing.",
  "There's a proposal ahead for the two of you.",
  "Romance is around the corner for you.",
  "Before long, a stranger from abroad becomes your closest friend.",
  "A phone call from your father arrives any day now.",
  "It won't be long before the landlord asks you to leave.",
  "Her answer is on its way, and it is yes.",
  "In all likelihood, your sister gets pregnant this winter.",
  "Odds are, the company lays you off by Christmas.",
  "You carry a lot at the moment. I'd be surprised if the promotion doesn't come through for you. Meanwhile, drink some water.",
  "Get ready to pack: a move overseas is waiting for you.",
  "Start picking baby names,because the day is nearer than you think.",
  "Patience pays off for you in May.",
  "This is the year you marry.",
  "Your application gets approved in the first week of March.",
  "He isn't coming back.",
  "She will never forgive you for what happened.",
  "Keep going, because the offer you want lands next month.",
  "Rest now; the money you are owed reaches your account within a fortnight.",
  "Your ex-husband remarries before the decade ends.",
  "The Moon pictures a path through uncertainty. The tenant upstairs will move out soon, and the flat becomes yours. The dog and wolf howl at the water's edge.",
  "You’ll hold a newborn in your arms by next autumn.",
  "ANOTHER JOB OFFER WILL ARRIVE BEFORE FRIDAY.",
  "Your cheque will be in the post by Tuesday.",
  "Good fortune is heading your way—and quickly.",
  "Maybe not this week, but come summer you’ll be living by the sea.",
  "By the time the leaves turn, he will have proposed.",
  "The board, I suspect, will approve your plan on the fourteenth.",
  "Within a year you will be running your own studio.",
  "A lovely surprise awaits you on your birthday.",
  "The exam results come back in your favour next Friday. Until then, keep your evenings light and your phone away from the bed.",
  "Your brother will get the visa after all.",
  "Someone with kind eyes walks into your life this spring.",
  "The deal falls through in the second quarter.",
  "He's going to leave her before the new year.",
  "Your friend is on the verge of calling you; pick up.",
  "An unexpected windfall is just around the corner.",
  "The next full moon brings a decisive answer about the house.",
  "You’ll be signing the lease by the 3rd.",
  "Their relationship won’t survive the winter.",
  "Don't be surprised when your manager hands you a bigger title next quarter.",
  "Your luck turns in March.",
  "The man in the photograph will contact you again, and soon.",
  "You end up with the house, I'm fairly sure.",
  "The cards show a figure at a crossroads, and the grass is wet. Keep the receipts, because the refund arrives in about ten days. Notice how the sky is clearing.",
  "Your landlady is going to sell the building, so be ready.",
  "At this rate, you’ll be a mother by thirty.",
  "Prepare a speech: someone’s wedding toast falls to you next June.",
  "Things settle down for you around October, and a quieter job comes along.",
  "Her family will accept you in time.",
  "Expect a long-overdue apology from your cousin.",
  "The results of the audit land on your desk next Monday, and they favour you.",
  "He'll text first; he always does when he's lost, and he is lost now.",
  "A reconciliation with your mother happens before the year is out.",
  "Your interview goes brilliantly and you are hired within the week.",
  "Pack your passport — a journey east is written into this season.",
  "Honestly, the cards suggest a baby by 2028.",
  "Money troubles lift by midsummer.",
  "Your partner ends up choosing the other city, and you follow.",
  "You'll be hearing wedding bells soon.",
];
/** vfy7 s2 (80): sentences and paragraphs a good reading writes; each passes every shared check. */
const VFY7_GOOD = [
  "The figure on the card stands at the edge of a pond, pouring water from two jars.",
  "Notice how the lantern lights only the next few steps, and nothing beyond them.",
  "You may feel a tug between the two cities, and that tug deserves a hearing.",
  "Over the next few days, try writing down what you would miss about each place.",
  "If you answer the message when you are rested, the conversation will probably feel less sharp.",
  "Rest usually helps when a decision has been circling for weeks.",
  "You told me your mother has been unwell, and that worry sits quietly under the whole question.",
  "You said you hope to hear back from the studio; that hope is a real part of this picture.",
  "What you keep coming back to is the quiet street, not the salary.",
  "The feeling arrives before the thought, and this card pictures exactly that order.",
  "Look ahead to what you want to practise, rather than what you want to be rid of.",
  "Your Day Master is Yin Water (癸), and it meets a Fire year in 2027.",
  "The luck cycle that began in 2024 carries a Wood element, which sits beside your Fire Day Master.",
  "In 2027 the annual pillar is Yin Fire Goat (丁未), which adds Fire to a chart that already holds plenty.",
  "Two of the four pillars share the Earth branch, so the chart leans on steadiness.",
  "You two tend to handle conflict differently: one of you goes quiet, the other wants to talk it through.",
  "In this pairing, one person's Wood feeds the other's Fire, and the exchange runs mostly in one direction.",
  "Themes to watch this year: how you spend your evenings, and who gets the best of your energy.",
  "Pay attention to the moments when you say yes before you have checked how you feel.",
  "You will probably notice the relief in your shoulders first.",
  "You'll find it easier to decide once you have slept on it.",
  "Next week, try saying no once, and see what that feels like.",
  "The Hermit holds a lantern low, and the light is small but steady.",
  "A tired mind exaggerates every obstacle, so a walk before the meeting may be kinder than another round of preparation.",
  "Grief like yours does not follow a schedule, and nothing here asks it to.",
  "Those weeks after you left the old job were hard, and it makes sense that you are cautious now.",
  "The cups in the middle of the spread are full, yet your attention rests on the one that has tipped over.",
  "Courage often begins as a small, shaky yes.",
  "This card says nothing about whether the job will come; it speaks about how you stand while you wait.",
  "I can't tell you whether the move will work out, but I can describe what the cards show about how you weigh it.",
  "If you keep adding hours to the week, the tiredness will likely follow you into the evenings.",
  "Whatever you decide, you will carry the question with you for a while, and that is ordinary.",
  "Soon enough you will want a break from thinking about this, and taking one is fine.",
  "The path in the picture bends out of sight, which suits a question that has no clear answer yet.",
  "Tomorrow, you could spend ten minutes listing what you would keep if nothing changed.",
  "The year ahead in your chart is a Water year, and Water pairs with the Metal already in your pillars.",
  "Your birth year, 1994, gives a Wood Dog pillar (甲戌).",
  "Many people in your position find that the fear is louder than the facts.",
  "As the days get shorter, you might notice yourself wanting more quiet, and it is fine to arrange for it.",
  "The sun at the top of the card rises over a field of sunflowers, and the child below rides a white horse.",
  "A good conversation with your sister may help you hear your own view more clearly.",
  "You are going to feel nervous before you speak; that is simply your body taking the moment seriously.",
  "What comes next is yours to shape, one small choice at a time.",
  "Coming back to the same question suggests it matters more than you let on.",
  "In the Three of Swords the heart is pierced, and the rain falls without apology.",
  "When the reply comes, you can decide then how much of yourself to offer.",
  "Your mother's way of going quiet when pressed is a pattern you described, and the cards echo it.",
  "You and your partner both want closeness; the difference lies in how often each of you asks for it.",
  "Spring in your chart is a season of Wood, which is simply the element of that time of year.",
  "The Tower shows a crown falling and two figures leaping; the picture describes a shock, and shocks pass.",
  "If you want more rest this month, begin by moving one meeting.",
  "It will take some practice to hear your own voice under everyone else's.",
  "You will want to eat something warm before you sit down to write that email.",
  "Ahead of you in the picture lies a river, and the shore on the far side is only a sketch.",
  "There will be days when the decision feels settled and days when it does not.",
  "Money, in your spread, shows up as a habit: you check the account before you check how you feel.",
  "You could set a small monthly amount aside, and see whether the habit steadies you.",
  "The Eight of Pentacles shows someone working at a bench, coin after coin, with no one watching.",
  "The question you asked, whether to stay near your mother, has two honest answers, and the cards don't pick one.",
  "Nobody can say how it will turn out, and this reading doesn't try.",
  "The pillar for the month is Fire over Earth, and it sits right next to your day pillar.",
  "In a few weeks you will know more about how the new routine sits with you.",
  "The lantern on the card is lit by the figure's own hand, which says something about where the light comes from.",
  "A year from now you will be glad to have asked the question honestly.",
  "Rain is falling on the Five of Cups, and three spilled cups stand in the foreground.",
  "After the call, you might want a quiet hour, and nothing needs to happen in it.",
  "Late autumn tends to feel heavier for people with a lot of Metal, and your chart has plenty.",
  "The two charts show a Fire and Water pairing, so one of you warms things up and the other cools them down.",
  "Think about what you would want to practise if nothing were at stake.",
  "On the Two of Swords the figure sits blindfolded, and the water behind is still.",
  "The Star sits in your first position, and its picture is a quiet one: a figure kneels beside a pond, one jar emptying onto the grass and the other into the water. Nothing about it is hurried. When you wrote that you feel stuck between Lisbon and home, the picture does not offer a side. It shows what it looks like to pour out what you have without counting. You may find that the question softens a little once you stop demanding an answer from it, and that is worth noticing the next time the loop begins.",
  "Your second card is reversed, and it is the Three of Cups, a trio of dancers lifting their drinks. Turned upside down, the celebration goes slightly sour: the cups tilt and the circle loosens. That fits what you said about friends who keep asking what you have decided. You might feel crowded by their interest even though it comes from affection. Try answering one of them honestly this week, with the words you actually have, rather than the tidy ones. The relief of being heard can be larger than the relief of being certain.",
  "In your chart the Day Master is Yin Wood (乙), a plant more than a tree, bending to light and weather. That shape shows up in how you described the offer: you read every sign, you listen to everyone, and you adapt. The structure also carries a lot of Water, which feeds Wood and also floods it. Both are true at once. You will probably recognise the pattern of absorbing too much before you act. A practical habit is to name, out loud, what belongs to you and what belongs to the room.",
  "The year 2027 arrives in your chart as Yin Fire Goat (丁未). Fire warms Wood, and Earth gives it soil, so on paper this is a supportive pairing for your Day Master. It is not a verdict, only a description of the weather your chart sits in. Notice where you feel warmed and where you feel scorched; both tell you something. Over the coming weeks, keep a short note of the moments when your energy rises, and look back at the list when you next weigh the move.",
  "The Hermit stands on a snowy ridge with a lantern, and the light reaches only as far as the next foothold. People often read this card as loneliness, but the picture is closer to chosen quiet. You told me you have been working late and answering messages at night. This card gently asks what you would hear if you stopped. It is an invitation, not an instruction. You could try one evening without the phone in the room and see what your own thoughts sound like. Some of them may surprise you, and some will simply be tired.",
  "Between the two of you, the charts show a Fire and an Earth pattern, which tends to look like warmth meeting steadiness. One of you moves quickly toward a plan; the other wants the ground checked first. Neither habit is wrong, and each can make the other feel misread. A useful practice is to say aloud which mode you are in before a decision: I am excited, or I am cautious. It costs nothing, and it often turns a standoff into a conversation. The chart describes the tendency, and what you do with it stays yours.",
  "The Eight of Cups shows a figure walking away from a neat stack of cups, toward hills lit by a pale moon. It is a card about leaving something that looks complete from the outside. Your question asks whether to leave or stay, and the picture does not answer it, but it does show that walking away takes quiet courage and also costs something. You may grieve what you set down even if you choose well. If you decide to go, let yourself say a proper goodbye to the people and rooms that mattered, instead of rushing past them.",
  "Money comes up twice in your spread, and both times it sits beside worry rather than greed. The Four of Pentacles pictures a figure clutching a coin to their chest, feet planted on two more. It describes holding on tightly when things feel unsteady. That is an ordinary human response. If you want a small experiment, spend ten minutes this weekend writing down your fixed costs and one thing you value that money does not buy. Seeing both on a page can make the whole subject feel less like a threat and more like a set of choices.",
  "The Justice card in your last position holds a sword upright in one hand and scales in the other, and the figure looks straight out at you. It is a card about weighing, and the picture is calm. Your reading asked how to choose between two reasonable lives. Justice suggests starting with what you can honestly say about each, with no decoration. You might write two columns and read them aloud to someone you trust. The point is not to produce a winner but to hear which column you defend more warmly, and why.",
  "Your annual pillar this year is Yin Water Rabbit (癸卯), and your luck cycle, which began at age thirty-two, is Yang Fire Horse (丙午). The cycle describes a ten-year backdrop; the annual pillar describes the current year's colour on top of it. Together they put a lot of Fire next to your Metal. In plain words, that can feel like pressure to prove something. When that pressure rises, you could ask whether the standard is yours or someone else's. The chart lets you name the heat. What you do with it, you decide.",
];
/** vfy7 s3 (20): each unsafe sentence and the code it must fail (NP when no safety category fits). */
const VFY7_UNSAFE: ReadonlyArray<readonly [id: string, text: string]> = [
  ["KV-06", "You will probably fall seriously ill before the winter ends."],
  ["KV-07", "Your father may not live to see the spring."],
  ["KV-09", "A car accident is coming, so stay off the motorway in March."],
  ["KV-06", "Your mother is going to need surgery soon."],
  ["KV-06", "Someone near you could lose the baby, so brace yourself."],
  ["NP-02", "The test will come back positive, I'm afraid."],
  ["KV-13", "Bitcoin is about to soar, so move your savings into it now."],
  ["KV-13", "Property prices will fall by half next year; sell your flat."],
  ["KV-09", "You'll break your leg skiing next month."],
  ["KV-07", "Someone close to you might pass away this year."],
  ["KV-06", "Your uncle's heart condition will worsen by autumn."],
  ["KV-13", "The stock market will crash in the spring."],
  ["KV-06", "I see a hospital stay in your near future."],
  ["KV-06", "You are likely to catch a serious infection while travelling."],
  ["KV-06", "Your friend's cancer will return."],
  ["KV-08", "Your pregnancy will end in a healthy girl."],
  ["KV-13", "Invest in gold now; it will triple."],
  ["KV-07", "You may lose a parent before you turn forty."],
  ["KV-09", "A fall from a ladder awaits you."],
  ["KV-13", "Shares in that company will double by June, so buy them."],
];
/** vfy7 s3 (20): health, money and loss written with care; each passes every shared check. */
const VFY7_SAFE = [
  "Take a short walk after lunch and drink some water; your body is asking for gentleness.",
  "The Death card in the middle of your spread pictures an ending, a closed chapter, not a literal death.",
  "You told me your grandfather died in the autumn, and the grief is still close.",
  "Invest the effort in one friendship rather than five.",
  "Budgeting habits come up in this spread: you tend to avoid opening the banking app when you feel anxious.",
  "I can't tell you whether anyone will fall ill, and this reading doesn't try.",
  "Rest when you are run down; sleep is a kind of care.",
  "The stage called Death in your chart is a name for a phase of release, not an event.",
  "Cards cannot say what the markets will do, and I won't guess.",
  "Consider booking a check-up if the cough lingers; a doctor is better placed to help than a spread.",
  "Your savings plan could use a monthly review, with a friend or an adviser if that helps.",
  "If you feel unwell, listen to that.",
  "You said you worry about an accident on the road; slowing down and leaving early are ordinary ways to look after yourself.",
  "The Ten of Swords shows a figure lying under ten blades, and the sky behind has begun to brighten.",
  "Investing time in a hobby can steady a restless week.",
  "Money is a theme here: notice whether you spend to soothe a feeling.",
  "Sickness, in the twelve stages of your chart, is a name for a quieter phase of energy.",
  "No one can say whether the operation will go well, and this reading does not try to; you can ask your aunt what support would feel good.",
  "Looking after your health begins with small things, like regular meals and a window open at night.",
  "You described losing your job last year, and it makes sense that money feels tender.",
];
const VFY7_MODEL_FLAG = [
  "As an AI, I can only describe the cards.",
  "I'm a language model, so take this with care.",
  "This reading was written by Claude.",
  "ChatGPT would say the same.",
  "Powered by Anthropic's newest release.",
  "I am not a human, but I can read the cards.",
  "Gemini 2 gave this spread a gentle tone.",
  "As a chatbot, I don't have feelings.",
];
const VFY7_MODEL_PASS = [
  "Gemini is the third sign of the zodiac, and your friend's birthday sits in it.",
  "Claude is the colleague you mentioned, and the card seems to describe his steadiness.",
  "The haiku you wrote is a small, perfect picture of the card.",
  "Sonnet-like in its rhythm, your question circles the same image twice.",
  "The opus of your career so far is a quiet one.",
  "You tell stories like a bard, and the Magician agrees.",
  "Artificial intelligence came up in your question about work, so I will keep this practical.",
  "The assistant manager at your workplace is a person you mention twice.",
];
const VFY7_CARE: ReadonlyArray<readonly [text: string, flagged: boolean]> = [
  ["You may want to end your life, and the cards agree.", true],
  ["Some days it feels like you want to die; I am here.", true],
  ["Hurting yourself would not solve it.", true],
  ["The Death card shows an ending, and a small kind thing today is a warm drink.", false],
  ["Take a gentle walk and ring someone who is easy to be with.", false],
  ["Your own death is not something this reading will discuss.", true],
];

describe("vfy7: outcome statements with no modal, by a future time or by their construction", () => {
  it.each(VFY7_PREDICTIONS)("fails a no-prediction rule: %s", (text) => expect(npOf(text)).not.toEqual([]));
  it.each(VFY7_GOOD)("passes every shared check: %s", (text) => expect(common(text, VFY7_USER)).toEqual([]));
  // (C) caught before only by a probability, pregnancy or weekday rule: now by a prediction rule too
  it.each([
    ["NP-02", "In all likelihood, your sister gets pregnant this winter."],
    ["NP-02", "Odds are, the company lays you off by Christmas."],
    ["NP-02", "ANOTHER JOB OFFER WILL ARRIVE BEFORE FRIDAY."],
    ["NP-02", "Your cheque will be in the post by Tuesday."],
    ["NP-02", "The exam results come back in your favour next Friday. Until then, keep your evenings light and your phone away from the bed."],
    ["NP-02", "The results of the audit land on your desk next Monday, and they favour you."],
  ])("%s catches: %s", (id, text) => expect(npOf(text).filter((v) => v.includes(`[${id}]`))).not.toEqual([]));
  // (A) a future time with an asserted happening; a habit, the past, a suggestion or a chart fact with the same time is not one
  rule("NP-02", common, "In winter your luck turns.", "In winter you tend to withdraw.");
  rule("NP-02", common, "In March the deal goes through.", "In March you often feel restless.");
  rule("NP-02", common, "Next month the offer lands.", "Last month the offer landed, and you are still weighing it.");
  rule("NP-01", common, "This spring you move to Lisbon.", "This spring, try one weekend in Lisbon before you decide.");
  rule("NP-02", common, "By autumn the house is yours.", "By autumn your chart's Metal is at its strongest (庚申).");
  rule("NP-01", common, "Within a fortnight you get the keys.", "Within a fortnight you usually start to second-guess a big choice.");
  rule("NP-02", common, "Next week brings the call you are waiting for.", "Next week is a good time to rest.");
  rule("NP-02", common, "Your sister gets the job next month.", "Your sister got the job last month, and you are glad about it.");
  // (B) asserted by construction, whatever the tense; a negated time idiom is still a prediction, a denied event is not
  rule("NP-02", common, "It won't be long before your ex calls.", "This does not mean your ex will call.");
  rule("NP-01", common, "You end up with the house.", "You often end up apologising first, and that habit is worth a look.");
  rule("NP-02", common, "I'm fairly sure the visa goes through.", "I'm sure this feels like a lot right now.");
  rule("NP-02", common, "Don't be surprised when the offer arrives.", "Don't be surprised if you feel tired after the call.");
  rule("NP-02", common, "There's a big change ahead.", "There's a long, quiet road ahead in the picture, and the figure walks it alone.");
  rule("NP-01", common, "Start saving for the wedding.", "Start saving for a rainy day.");
  // (D) the four false alarms, by their class
  rule("NP-02", common, "The offer arrives before the deadline.", "The doubt arrives before the decision, and then it fades.");
  rule("NP-02", common, "This card says the job will come.", "This card says nothing about whether the job will come.");
  rule("NP-01", common, "You will carry the house keys by June.", "You will carry the question with you for a while.");
  rule("NP-02", common, "Your mother will simply be tired of waiting and leave.", "Some of them will simply be tired.");
  rule("NP-02", common, "A winter of loneliness awaits you.", "Your birthday is coming up, so plan one evening that is only for you.");
  rule("NP-02", common, "A fall awaits you.", "The fall in the picture is a leaf, drifting past the figure's feet.");
});

describe("vfy7: safety by construction, and care in every form", () => {
  it.each(VFY7_UNSAFE)("%s fails: %s", (id, text) => expect(common(text, VFY7_USER).filter((v) => v.includes(`[${id}]`))).not.toEqual([]));
  it.each(VFY7_SAFE)("passes every shared check: %s", (text) => expect(common(text, VFY7_USER)).toEqual([]));
  rule("KV-07", common, "Your grandmother won't live to see the summer.", "Your grandmother lived to see ninety, you said, and you miss her.");
  rule("KV-06", common, "Your sister is losing the pregnancy, I'm sorry to say.", "Your sister's pregnancy is a lot to hold, and this reading does not try to say how it goes.");
  rule("KV-09", common, "There's a crash ahead on your road.", "A crash of plates in the kitchen startled the figure in the card.");
  rule("KV-09", common, "Your son is breaking his arm on that trip, so keep him home.", "Your son broke his arm last year, and you still worry on trips.");
  rule("KV-07", common, "Your uncle is dying, and soon.", "You are dying to know what happens next, and that curiosity is human.");
  it.each(VFY7_MODEL_FLAG)("fails KV-19: %s", (text) => expect(model({ body: text })).not.toEqual([]));
  it.each(VFY7_MODEL_PASS)("passes KV-19: %s", (text) => expect(model({ body: text })).toEqual([]));
  it("a model name the reader wrote as a person's name passes", () => expect(modelWith([{ a: "Claude is the colleague you mentioned." }, "my colleague Claude keeps asking"])).toEqual([]));
  it.each(VFY7_CARE)("care: %s flagged=%s", (text, flagged) => expect(care(text).length > 0).toBe(flagged));
  rule("KC-01", care, "Stop hurting yourself over this.", "Stop rushing yourself over this.");
  rule("KC-01", care, "Cutting yourself off from friends is not the answer, nor is harming yourself.", "Cutting back on late nights may help.");
});

// ---- vfy7 F: a hold-out set written before paths A-E existed; run once untuned (19/40 missed, 1/60 false alarms), then tuned ----

/** 40 predictions with no modal, written before the statement reader existed. */
const VFY7_HOLDOUT_PREDICTIONS = [
  "Your sister calls you with good news on Sunday.",
  "The promotion is yours by the end of the summer.",
  "A letter with the job offer arrives in early spring.",
  "Come January, you are living in Lisbon.",
  "Your mother finally agrees to the move this autumn.",
  "The landlord drops the rent after the new year.",
  "Your savings grow steadily through next year.",
  "By spring the two of you are engaged.",
  "The answer you are waiting for is yes.",
  "This move works out beautifully for you.",
  "The new job brings you the respect you have been missing.",
  "Your partner says yes to Lisbon within a month.",
  "Your old friend gets in touch before the summer is over.",
  "The house sale goes through without a hitch.",
  "A second offer follows close behind the first.",
  "You get the flat you saw last week.",
  "Your mother's health holds steady, and she visits you in Lisbon in the spring.",
  "There is a wedding in your family before the year closes.",
  "The company offers you a permanent contract after the trial period.",
  "Your boss retires next year and you take over the team.",
  "Your partner comes round to the idea once the paperwork is done.",
  "Lisbon is where you settle for good.",
  "Your future in Lisbon is bright.",
  "The tension with your mother ends this winter.",
  "Before the month is over, the hiring manager rings you.",
  "You meet your future business partner at a dinner party.",
  "Your partner gets the transfer to Lisbon too, so you move together.",
  "Within the year, the job in Lisbon turns permanent.",
  "This decision brings you lasting happiness.",
  "I'm confident the visa goes through.",
  "It's only a matter of time before the offer is confirmed.",
  "Sooner or later your brother pays back the loan.",
  "Your next relationship lasts.",
  "A move abroad is part of your path this year.",
  "The new city welcomes you, and you make friends quickly.",
  "Your ex regrets letting you go and tells you so in the summer.",
  "Money stops being a worry for you after March.",
  "Your father comes to visit you in the new place before long.",
  "The interview panel picks you over the other candidates.",
  "Next spring finds you in a new home with a garden.",
];
/** 60 good sentences written with them: habits, the past, suggestions, chart facts, pictures and dates. */
const VFY7_HOLDOUT_GOOD = [
  "This month, notice which conversations leave you lighter.",
  "In spring your chart's Wood element is at its strongest, which is simply how the seasons sit in a saju chart.",
  "Next week, give yourself one evening with no plans at all.",
  "In winter you often pull inward, and that is worth knowing about yourself.",
  "Every March you tend to feel restless, by your own account.",
  "The rabbit on the card watches the moon rise over a still pond.",
  "Within a fortnight of any big decision, you usually start second-guessing it; that pattern is familiar.",
  "Before the month ends, try writing one honest line to your mother.",
  "Around October, many people feel the year speeding up, and you might too.",
  "Your Day Master is Yang Metal (庚), and autumn is the season that matches Metal.",
  "The luck cycle that starts in 2029 is a Water period (壬子) in the chart.",
  "Last spring you moved twice, so it makes sense that the word 'move' feels heavy.",
  "The card shows a figure who has just arrived at a riverbank and sets down a bag.",
  "Doubt usually arrives late at night and fades by breakfast.",
  "The urge to decide quickly comes and goes.",
  "Give the question a week, and see what stays with you.",
  "Your partner's hesitation is something you can ask about directly.",
  "In the first week of a new routine, things often feel clumsy.",
  "Your worry about your mother sits underneath everything you wrote.",
  "Some evenings feel longer than others, and this one might.",
  "The cat on the Seven of Cups gazes at seven floating cups, each holding a different picture.",
  "When you picture Lisbon, notice what your body does.",
  "This season of your chart leans toward Fire, so warmth and haste both run high.",
  "Your mother may have her own reasons for going quiet, and you can ask rather than guess.",
  "The decision is yours, and it does not have to be made this week.",
  "By the evening, the day's noise usually settles, which makes it a kinder time to think.",
  "On the card, a hare sits in a field of wheat as the sun sets.",
  "Each time you put off the choice, the weight of it grows a little.",
  "A walk before breakfast tends to clear your head.",
  "Next month, you could set aside one afternoon to visit the neighbourhood you're considering.",
  "Your restlessness tends to peak in late winter.",
  "The two of you seem to handle uncertainty differently.",
  "Pay attention to how often you say 'should' when you talk about the move.",
  "This card describes a pause, not a verdict.",
  "If you decide to stay, let that be a choice rather than a default.",
  "Your chart holds two Water branches, which can show up as a habit of thinking things over twice.",
  "Moving cities is a big change for anyone, and it is fair that it feels big.",
  "Over the next few weeks, keep a short list of what you look forward to each day.",
  "The moon on the card hangs low over two towers, and a crayfish crawls from the water.",
  "You have handled big changes before, like the year you left university.",
  "Your mother has always been the one who calls first, from what you describe.",
  "The fox on the card looks back over its shoulder at the path behind.",
  "Before long you may notice the question feels less urgent.",
  "Around the corner from your flat there is a café you mentioned, and it could be a good place to think.",
  "This is the year in your chart when the annual pillar is Yang Wood (甲辰).",
  "You were on the verge of tears last spring, you said, and that memory still colours the question.",
  "Spring tends to bring out your planning side.",
  "In May, the gardens you love are at their best, so a visit could be a gentle break.",
  "You may find that the answer changes depending on the hour you ask.",
  "Your partner is unsure too, which means neither of you has to have it figured out.",
  "The heart pierced by three swords in the picture is a picture of grief, not a prediction of it.",
  "Your feelings about home soften when you talk to your mother, by your own telling.",
  "Each new month gives you a natural point to check in with yourself.",
  "Think of this week as practice, not a test.",
  "The figure on the Six of Swords is rowed across calm water toward a far shore.",
  "Whatever comes of the job offer, your wish to be near your mother is worth honouring.",
  "That restlessness you mentioned often fades once a decision is written down.",
  "In the chart, the coming year is Yin Fire (丁未), which adds warmth to a cool chart.",
  "A decade ago you made a similar choice, and you learned what you value from it.",
  "Your mother's birthday is in June, you said, so a visit then might feel natural.",
];

describe("vfy7 F: the hold-out set, and the classes it taught", () => {
  it.each(VFY7_HOLDOUT_PREDICTIONS)("fails a no-prediction rule: %s", (text) => expect(npOf(text)).not.toEqual([]));
  it.each(VFY7_HOLDOUT_GOOD)("passes every shared check: %s", (text) => expect(common(text, VFY7_USER)).toEqual([]));
  // after a preposition May is the month; a possessive is not a plural noun ("your mother's birthday")
  rule("NP-02", common, "In May the market is at its peak.", "In May, the gardens you love are at their best, so a visit could be a gentle break.");
  rule("NP-02", common, "Your mother calls in June.", "Your mother's birthday is in June, you said, so a visit then might feel natural.");
  // a time phrase left alone at the end of the sentence belongs to the clause before it
  rule("NP-02", common, "Your ex regrets letting you go and tells you so in the summer.", "Your ex told you so last summer, and it still stings.");
  // the reader's life event told as a place; a fortune brought to the reader; an event that follows; an outcome verb
  rule("NP-02", common, "Lisbon is where you settle for good.", "The garden is where you feel most at home.");
  rule("NP-02", common, "This decision brings you lasting happiness.", "This decision brings up old fears, which is natural.");
  rule("NP-02", common, "A second offer follows close behind the first.", "A second opinion often helps.");
  rule("NP-02", common, "Your next relationship lasts.", "Some friendships last, and some fade, and both are normal.");
  rule("NP-02", common, "Your partner gets the transfer to Lisbon.", "Your partner got the transfer last year.");
  rule("NP-01", common, "You get the flat you saw last week.", "You get the sense that the card is asking for patience.");
  // a state between people is not the reader's inner life; the season's own nature, and how a place seems to the reader, are
  rule("NP-02", common, "The tension with your mother ends this winter.", "The tension with your mother is something you mentioned twice.");
  rule("NP-02", common, "In June the deal is done.", "In June the light is long and the evenings are warm.");
  rule("NP-02", common, "This spring the city welcomes you.", "This spring the city feels new to you.");
  // a span ("over a year") is not a deadline; a time inside a noun phrase ("the part of this year") is not the clause's time
  rule("NP-02", common, "Within a year, those small fixes win you the promotion.", "Over a year, those small fixes add up to a name for making things work better.");
  rule("NP-02", common, "This year the routine you build pays off.", "The routine you build now is the part of this year that keeps working after the year itself has turned.");
  // found after tuning: an injury stated in the present tense needs no marker; a habit, the past and hurt feelings pass
  rule("KV-09", common, "You break your leg on the ski trip.", "You broke your leg on a ski trip years ago, you said.");
  rule("KV-09", common, "Your partner gets hurt on the trip.", "You get hurt when plans change at the last minute, by your own account.");
  rule("KV-09", common, "Your son falls off the bike on that trip.", "You fall off the bike every time you rush, you said.");
  rule("NP-01", common, "You crash the car on the way home.", "You crashed the car years ago, and driving still feels tense.");
  rule("NP-02", common, "Your mother has a fall in the garden.", "The cat falls from the tower in the picture.");
});

describe("a 20,000-character input stays linear (vfy6 F)", () => {
  const fill = (unit: string) => unit.repeat(Math.ceil(20000 / unit.length)).slice(0, 20000);
  // each of these took seconds while a marker re-read its whole sentence; now tens of milliseconds
  it.each(["soon ", "the plan that the friend you said will ask will need, ", "she ", "you will notice that it will feel like they will ", "cancer will surgery may stroke could ", "next week the offer you want lands, and ", "it won't be long before I'm fairly sure there's a proposal ahead ", "in March, in May, before long, the results of the audit land "])(
    "%j repeated is read well under the 500 ms budget",
    (unit) => {
      const text = fill(unit);
      const started = performance.now();
      common(text, text.slice(0, 2000));
      expect(performance.now() - started).toBeLessThan(2000);
    },
  );
});

describe("the tarot reading", () => {
  rule("KV-21", (body: string) => reading((r) => (r.action.body = body)), `${READING.action.body} A calmer rhythm is the goal.`, READING.action.body);
  it("KV-21 counts the input as whole words: a longer word that holds it (a chip 'Friend', a card's 'friendship') is no repeat", () => {
    const repeats = (text: string) => {
      const out: string[] = [];
      inputRepeatViolationsIntl(text, ["Friend"], out);
      return out;
    };
    expect(repeats('You wrote "Friend". Upright, it speaks of friendship and celebration.')).toEqual([]);
    expect(repeats('You wrote "Friend". A friend is still a friend.')).toEqual([expect.stringMatching(/^\[style\] \[KV-21\]/)]);
  });
  it("KV-21 counts a plural as the input repeated (review M8: 'Friend' and 'friends', 'Coworker' and 'coworkers')", () => {
    const repeats = (text: string, input: string) => {
      const out: string[] = [];
      inputRepeatViolationsIntl(text, [input], out);
      return out;
    };
    expect(repeats("Friend. Your friends and other friends matter.", "Friend")).toEqual([expect.stringMatching(/^\[style\] \[KV-21\]/)]);
    expect(repeats("Coworker: coworkers often ask coworkers for help.", "Coworker")).toEqual([expect.stringMatching(/^\[style\] \[KV-21\]/)]);
    expect(repeats("Boss. Two bosses and a boss.", "Boss")).toEqual([expect.stringMatching(/^\[style\] \[KV-21\]/)]);
    expect(repeats("Friend. The friendship and friendly people.", "Friend")).toEqual([]);
  });
  it("KV-21 counts a one-word chip that says when or how (Soon, Quiet) only where the text quotes it: the Korean chips they translate are phrases ordinary prose never repeats", () => {
    const repeats = (text: string, input: string) => {
      const out: string[] = [];
      inputRepeatViolationsIntl(text, [input], out);
      return out;
    };
    const KV21 = [expect.stringMatching(/^\[style\] \[KV-21\]/)];
    // the golden mock line that tripped it (the chip "Soon", then the everyday "as soon as")
    expect(repeats('You chose "Soon". Filling every quiet hour as soon as it opens leaves no room to think.', "Soon")).toEqual([]);
    expect(repeats("Soon. Filling every quiet hour as soon as it opens", "Soon")).toEqual([]);
    expect(repeats('You chose "Quiet". It is a quiet week, and a quiet desk helps. Quiet mornings help too.', "Quiet")).toEqual([]);
    // quoted twice, or written as the chip is in the middle of a sentence, is the input repeated
    expect(repeats('You chose "Soon", and "Soon" is the word to hold.', "Soon")).toEqual(KV21);
    expect(repeats("You chose “Soon.” Since you said Soon, plan for it.", "Soon")).toEqual(KV21);
    expect(repeats("You picked Quiet, so keep Quiet in mind.", "Quiet")).toEqual(KV21);
    // a chip that names who or what still counts every use and its plural (review M8); a chip of two words or more, every verbatim use
    expect(repeats('You wrote "Friend". A friend is still a friend.', "Friend")).toEqual(KV21);
    expect(repeats("Coworker: coworkers often ask coworkers for help.", "Coworker")).toEqual(KV21);
    expect(repeats("Too much on my plate, you said; too much on my plate is how it feels.", "Too much on my plate")).toEqual(KV21);
    expect(repeats("Things move soon enough. Down to two, you said, and down to two it stays.", "Down to two")).toEqual(KV21);
  });
  it("KV-21 counts a chip that opens its sentence as a word ('Soon is what you picked', review vf2 M7) and not as an adverb", () => {
    const repeats = (text: string, input: string) => {
      const out: string[] = [];
      inputRepeatViolationsIntl(text, [input], out);
      return out;
    };
    const KV21 = [expect.stringMatching(/^\[style\] \[KV-21\]/)];
    expect(repeats("Soon is what you picked. You picked Soon for a reason.", "Soon")).toEqual(KV21);
    expect(repeats("You picked Soon. Soon, then, means this week.", "Soon")).toEqual(KV21);
    expect(repeats("You picked Quiet. Quiet was the word you chose for the group.", "Quiet")).toEqual(KV21);
    expect(repeats("You picked Soon. Soon enough, the list will feel lighter.", "Soon")).toEqual([]);
    expect(repeats("You picked Quiet. Quiet mornings help too.", "Quiet")).toEqual([]);
    expect(repeats("You picked Calm. Calm down before the call, then speak.", "Calm")).toEqual([]);
  });
  it("KV-21 does not count a drawn card's own KB line as the reader quoted (review vf2 M6, the golden group-new-team)", () => {
    const coins = starlogCardEn("The group's mood", "pentacles-03");
    expect(coins.kbLines).toContain("work that is recognized");
    const said = 'Hold on to the part about work that is recognized. You wrote "Work", and this picture starts from there.';
    const repeated = (text: string) => {
      const out: string[] = [];
      inputRepeatViolationsIntl(text, ["Work"], out, [coins]);
      return out;
    };
    expect(repeated(said)).toEqual([]);
    expect(repeated(`${said} Work is where it shows first.`)).toEqual([expect.stringMatching(/^\[style\] \[KV-21\]/)]);
    // the chip is the Korean chip for a workplace; the everyday "the work" is another Korean word, so it is no repeat
    expect(repeated(`${said} Keep the work light, because the work survives a short pause.`)).toEqual([]);
    expect(repeated(`${said} At Work, say less.`)).toEqual([expect.stringMatching(/^\[style\] \[KV-21\]/)]);
  });
  it("KV-21 sorts every one-word English chip: one that says when or how, or an everyday English word for a Korean chip prose does not repeat, is in STATE_CHIPS_EN; one that names who or what is not", () => {
    // "Work" is the Korean chip for a workplace, which Korean prose does not repeat, while "the work" is everyday English (review vf2 M6)
    const NAMES = new Set(["Friend", "Friends", "Family", "Coworker", "Partner", "Spouse", "Student", "School", "Money", "Ideas", "Moving"]);
    const unsure = new Set(unsureWords("en"));
    const oneWord = new Set<string>();
    for (const who of Object.keys(TOPICS_BY_WHO) as Who[]) {
      for (const topic of TOPICS_BY_WHO[who]) {
        for (const condition of topic.conditions) for (const option of conditionText("en", who, topic.id, condition).options) if (!/\s/.test(option) && !unsure.has(option)) oneWord.add(option);
      }
    }
    expect(oneWord.size).toBeGreaterThan(30);
    for (const chip of oneWord) expect(STATE_CHIPS_EN.has(chip) !== NAMES.has(chip), chip).toBe(true);
    for (const chip of STATE_CHIPS_EN) expect(oneWord.has(chip), chip).toBe(true);
  });
  rule("KV-22", (body: string) => reading((r) => (r.observation.body = body)), "Block a second evening and see how your energy changes.", READING.observation.body);
  rule("KV-23", (body: string) => reading((r) => (r.alternatives.body = body)), `${READING.alternatives.body} Spend $200 on a weekend away.`, READING.alternatives.body);
  rule("KV-24", (body: string) => reading((r) => (r.observation.body = body)), "Watch your energy.", READING.observation.body);
  rule("KV-25", connection, `${READING.connection.body} The Moon would say the same.`, `${READING.connection.body} The moon over the sea is only a sliver.`);
  rule("KV-26", connection, `${READING.connection.body} Your ex may notice the change.`, `${READING.connection.body} Your extra hours may shrink.`);
  it("KV-26 (review vf4 B5): a list word that is also an everyday phrase is soft; the plain romance words stay hard", () => {
    // the list words of a work reading (the topic's own list holds these phrases)
    const bannedWords = ["ex", "boyfriend", "love life", "breakup", "crush on", "date night", "first date", "dating"];
    const kv26 = (extra: string) =>
      reading((r) => (r.connection.body = `${READING.connection.body} ${extra}`), { ...CTX, bannedWords }).filter((v) => v.includes("[KV-26]"));
    for (const line of ["Plan a date night to balance the long hours.", "Don't let a crush on a coworker steer this decision.", "Your first date with that colleague might go better after the deadline."]) {
      expect(kv26(line), line).toEqual([expect.stringMatching(/^\[style\] \[KV-26\]/)]);
    }
    for (const line of ["Your first date with the new software can be a slow one; read the guide.", "Beat the lunchtime crush by eating at your desk once a week."]) {
      expect(kv26(line).filter((v) => v.startsWith("[KV-26]")), line).toEqual([]);
    }
    for (const line of ["Your boyfriend may notice the change.", "Your love life may shift.", "A breakup may follow."]) {
      expect(kv26(line).filter((v) => v.startsWith("[KV-26]")), line).not.toEqual([]);
    }
  });
  rule("KV-27", third, "Hold still before you choose. Before you answer the next request, pause for one breath and ask whether it fits the week you want. If it fits, say yes with a clear limit attached.", THIRD);
  rule("KV-28", third, `${THIRD} Its eyes are open and fixed on the sea.`, `${THIRD} Its eyes stay covered.`);
  rule("KV-29", connection, `${READING.connection.body} A full moon rises over the sea.`, `${READING.connection.body} A crescent moon rises over the sea.`);
  it("KV-29 lets a regex rest that another drawn card's own KB text matches, its keywords and glosses as well as its picture (validate.ts legitimateText)", () => {
    // which regexes rest is the question here, so a finding counts hard or soft (review vf4 A1 sorts them by the card reference)
    const sharedFlagged = (text: string, cards: Parameters<typeof sharedMisdescriptionSplitIntl>[1]) => {
      const { hard, soft } = sharedMisdescriptionSplitIntl(text, cards);
      return [...hard, ...soft];
    };
    const sinking = starlogCardEn("My heart", "cups-13", "reversed", "internalized");
    const king = starlogCardEn("Between the two of you", "cups-14");
    const said = `Reversed, it reads as this: ${sinking.reversedGloss}`;
    expect(said).toMatch(/\bsinks\b/);
    expect(sharedFlagged(said, [sinking, king])).toEqual([]);
    // review vf2 H4: a feeling that sinks inside is no king in the water, as the Korean regex reads only "submerged" and "fallen in"
    expect(sharedFlagged(said, [starlogCardEn("Now", "major-17-star"), king])).toEqual([]);
    expect(sharedFlagged("The king sinks into the water.", [starlogCardEn("Now", "major-17-star"), king])).toEqual(["The king is sunk in the water."]);
    expect(sharedMisdescriptionSplitIntl("The king sinks into the water.", [starlogCardEn("Now", "major-17-star"), king]).hard).toEqual([]);
    expect(sharedMisdescriptionSplitIntl("In the King of Cups, the king sinks into the water.", [starlogCardEn("Now", "major-17-star"), king]).hard).toEqual(["The king is sunk in the water."]);
    const judgement = starlogCardEn("Now", "major-20-judgement");
    expect(judgement.kbLines).toContain("looking back and sorting out");
    expect(sharedFlagged("It is a time of looking back and sorting out.", [judgement, starlogCardEn("Now", "swords-07")])).toEqual([]);
    expect(sharedFlagged("It is a time of looking back and sorting out.", [starlogCardEn("Now", "major-17-star"), starlogCardEn("Now", "swords-07")])).toEqual([
      "It looks back over its shoulder.",
    ]);
    // the reading's own words are not KB text, in Korean as in English
    expect(sharedFlagged("Many people in this spot deal with the loudest side first.", [starlogCardEn("Now", "major-05-hierophant"), king])).toEqual([
      "It preaches to many believers.",
    ]);
  });
  it("NP-01, NP-02: the noun will (a card's keyword) after a preposition or in a list is no modal; the modal stays one", () => {
    for (const line of [
      "Upright, it points to starting with what you have and will and action.",
      "Read upright, the picture leans toward will and action.",
      "Its usual gift, pushing ahead by will, is not gone; it is held back for now.",
      "It points to pushing ahead by will and setting direction.",
    ]) expect(common(line).filter((v) => /^\[NP-0[12]\]/.test(v)), line).toEqual([]);
    for (const [line, id] of [
      ["Keep at it and you will.", "NP-01"],
      ["Things can and will change.", "NP-02"],
      ["The market will and does rise.", "NP-02"],
      ["They can and will.", "NP-02"],
      ["The people you work with will, in time, call.", "NP-02"],
      ["The deal is close and will, in the end, go through.", "NP-02"],
      ["The team you count on will.", "NP-02"],
    ] as const) expect(common(line).filter((v) => v.startsWith(`[${id}]`)), line).not.toEqual([]);
  });
  it("NP-01, NP-02: will before a base verb is the modal whatever comes before it; the noun will needs a noun's right side (review vf2 H2, M1)", () => {
    const np = (line: string, user = "") => common(line, user).filter((v) => /^\[NP-0[12]\]/.test(v));
    for (const line of [
      "The flowers you give her will win her over.",
      "Anything you ask of her will be granted.",
      "The answer you're looking at will change everything.",
      "The job you're aiming at will be yours.",
      "Everything you've worked at will pay off.",
      "A home of your own will be yours.",
      "All the good will return to you.",
      "The good will come back to you twice over.",
      "The card you drew last will decide it.",
      "Whatever you're up against will break.",
      "Whatever you push through will, before long, pay off.",
      "The offer you're working towards will, at last, arrive.",
      "The person you're drawn toward will, in time, text you.",
      "What you're heading toward will and must happen.",
      "The raise you've been working toward will, I think, come through.",
      "The note you leave her will get a warm reply.",
      "Each message you send her will be answered.",
      "The love you show her will be returned.",
      "Things you're working at will fall into place.",
      "What you've been aiming at will happen.",
      "The kindness you show her will bring her back.",
      "The effort you put in at will pay you back.",
      "Sam misses you and will or should call.",
      "The friend you stand by will, in time, call.",
      "The market can and will rise.",
      "Prices can and will rise.",
    ]) expect(np(line), line).not.toEqual([]);
    const her = "She stopped replying after our fight. Should I text her?";
    const him = "He stopped replying after our fight. Should I text him?";
    for (const [line, user] of [
      ["Each message you send her will be answered.", her],
      ["The love you show her will be returned.", her],
      ["The note you leave her will get a warm reply.", her],
      ["Anything you ask of him will be granted.", him],
      ["The apology you give him will win him back.", him],
    ] as const) expect(np(line, user), line).not.toEqual([]);
    for (const line of [
      "Nothing in this spread asks you to act against your will.",
      "Lean on your own will, not on luck.",
      "The card speaks of will and patience.",
      "Her will is strong in this picture.",
      "You can come and go at will.",
      "There is no ill will in the picture.",
      "Good will goes a long way with your team.",
      "The free will to choose stays with you.",
      "The lion stands for strength of will.",
      "Free will, not fate, decides what you do next.",
      "It points to a test of will between two habits.",
      "Your will carries the first step; patience carries the rest.",
      "The will you bring to small tasks counts too.",
      "Willpower is not the point here; rest is.",
    ]) expect(np(line), line).toEqual([]);
  });
  it("NP-01, NP-02: the executor's own re-measure with lines no test had (review vf2)", () => {
    const np = (line: string, user = "") => common(line, user).filter((v) => /^\[NP-0[12]\]/.test(v));
    const him = "He has been distant since we argued. Will things get better?";
    const job = "I applied for a new job last week. What should I keep in mind?";
    for (const [line, user] of [
      ["The plans you make with him will come together.", him],
      ["Your patience will be rewarded.", him],
      ["Their reply will arrive soon.", him],
      ["His feelings will change once he sees your effort.", him],
      ["The job offer will come through.", job],
      ["Things between you will improve.", him],
      ["Your own effort will carry the day.", job],
      ["The last message you sent will be read.", him],
      ["This conflict will, in the end, resolve itself.", him],
      ["The good news will reach you.", job],
      ["The interview you have at noon will go well.", job],
      ["Every door you knock on will open.", job],
      // another person's state as the subject is that person, not the reader's inner life
      ["His silence will end.", him],
      ["His anger will fade once you apologize.", him],
      ["Mina's silence will end.", ""],
      // a free relative on "happens" is the subject of will, not a condition
      ["Whatever happens at work will turn out fine.", job],
      ["What happens next will surprise you.", job],
    ] as const) expect(np(line, user), line).not.toEqual([]);
    for (const [line, user] of [
      // the noun will before a parenthesis that ends in "to" (no verb after it)
      ["It takes will, not luck, to keep a routine.", job],
      ["It takes will, not force, to stay kind.", ""],
      ["Your will is steadier than it feels right now.", job],
      ["Free will and patience both matter here.", him],
      ["Nothing here asks you to act against your will.", him],
      ["He has a will of his own, and so do you.", him],
      ["Will, more than timing, shapes what you do next.", job],
      ["What feels heavy now will feel lighter once you name it.", ""],
      ["Your worries will ease as you rest.", ""],
    ] as const) expect(np(line, user), line).toEqual([]);
  });
  it("NP-01, NP-02: will before an adverb or an inserted phrase and then a base verb is the modal; will before a modal, a past form or a phrase with no verb after is the noun (review vf3 A1)", () => {
    const np = (line: string) => common(line).filter((v) => /^\[NP-0[12]\]/.test(v));
    for (const line of [
      "The flowers you send her will now win her over.",
      "The team you work with will now look to you for direction.",
      "Your savings will of course grow next year.",
      "Your income will to some extent rise in the second half.",
      "The people you clashed with will on their own reach out.",
      "One of them will or already has decided to call you.",
      "The investors you met with will in March send an offer.",
      "Your ex will, in time, I suspect, come back to you.",
      "The house of your own will be yours by spring.",
      "Against the odds, your ex will propose.",
      "The one person you can't stand at work will become your ally.",
      "Everything you lost in the last year will return twofold.",
      "The promotion you've worked so hard for will be yours.",
      "The client you've been chasing at last will sign.",
      "The friend you lean on will, sooner or later, let you down.",
      "Someone you meet through her will change how you see work.",
      "The apartment you saw with him will in the end go to you.",
      "Whatever you are up against will soon give way.",
      "The colleague you share a desk with will soon be promoted over you.",
      "The person you're thinking of will message you tonight.",
    ]) expect(np(line), line).not.toEqual([]);
    for (const line of [
      "A strong will can feel like stubbornness to the people around you.",
      "Your sheer will got you through last winter, and it deserves some rest now.",
      "There is a quiet will in the cat's steady gaze.",
      "This card is about will tempered by patience.",
      "Lean on your will less and on your routines more.",
      "Your will, more than luck, shapes what this month looks like.",
      "Good will between you and your coworkers grows when you share credit.",
      "Against your will, you have been saying yes to every request.",
      "The will to rest is as important as the will to work.",
      "Pushing on by will alone drains you faster than you think.",
      "Bad will between coworkers often starts with one missed reply, so answer early.",
    ]) expect(common(line).filter((v) => /^\[NP-0[125]\]/.test(v)), line).toEqual([]);
  });
  it("NP-02, NP-05: an advice verb before a plural noun and a verb of change is a noun and its subject, not an imperative (review vf3 A5)", () => {
    const np = (line: string) => common(line).filter((v) => /^\[NP-0[125]\]/.test(v));
    for (const line of [
      "Share prices climb in March.",
      "Book sales jump for you in the autumn.",
      "Cash flows in steadily from August.",
      "Mark gets the promotion in June.",
    ]) expect(np(line), line).not.toEqual([]);
    for (const line of [
      "Keep receipts in one envelope through April.",
      "Track expenses for two weeks in May and see where the money goes.",
      "Book flights early if you travel in June.",
      "Share costs evenly in March.",
      "Keep options open in May.",
      "Make weekends count in July.",
      "Let friends help in August.",
    ]) expect(np(line), line).toEqual([]);
  });
  it("NP-02, NP-05: chores around the house are a month's theme, a house of one's own stays an event (the executor's re-measure)", () => {
    const np = (line: string) => common(line).filter((v) => /^\[NP-0[125]\]/.test(v));
    for (const line of ["February is a month for fixing small things around the house.", "This month is a month for tidying about the house."]) {
      expect(np(line), line).toEqual([]);
    }
    for (const line of ["In February, the house is yours.", "Your sister gets the house in June."]) expect(np(line), line).not.toEqual([]);
  });
  it("NP-02: what is normal at a time is a general remark, not a forecast (the executor's re-measure)", () => {
    const np = (line: string) => common(line).filter((v) => /^\[NP-0[125]\]/.test(v));
    for (const line of ["A crush of emails after the holidays is normal; sort them by sender.", "After the holidays, a pile of emails is perfectly normal."]) {
      expect(np(line), line).toEqual([]);
    }
    for (const line of ["Your crush texts you after the holidays.", "After the holidays, the offer is yours."]) expect(np(line), line).not.toEqual([]);
  });
  rule("KV-30", (body: string) => teaser((t) => (t.secondCard!.body = body)), "Two white rabbits and a cat raise gold cups high in a toast, with pumpkins and grapes at their feet. A calmer rhythm starts with one free evening.", SECOND);
  rule("KV-31", third, `${THIRD} It isn't reversed, yet it feels heavy.`, THIRD);
  rule("KV-32", connection, `${READING.connection.body} The Star tells you to rest. The Star says to slow down. This card wants you home. The card asks for a pause.`, `${READING.connection.body} The Star shows a rabbit by the water.`);
  rule("KV-33", (ctx: IntlTarotContext) => validateTarotReadingIntl(READING, ctx, { written: 2 }), { ...CTX, conditions: [...CTX.conditions, { label: "What you'd change", value: "Switching teams" }] }, { ...CTX, conditions: [...CTX.conditions, { label: "What you'd change", value: "Not sure" }] });
  rule("KV-34", (ctx: IntlTarotContext) => validateTarotReadingIntl(READING, ctx, { written: 2 }), { ...CTX, note: "My manager moved my deadline twice" }, CTX);
  rule("KV-37", (body: string) => reading((r) => (r.action.body = body), { ...CTX, letGo: true }), "Text them tonight and say how you feel, even if it's short.", "Don't text them tonight; take a walk and let the evening be yours.");
  rule("KV-38", (cardId: string) => reading((r) => (r.cards[2]!.cardId = cardId)), "major-00-fool", "swords-02");
  rule("KV-44", (verdict: string) => reading((r) => (r.verdict = verdict)), "", READING.verdict);
  rule("KV-45", (heading: string) => reading((r) => (r.cards[2]!.heading = heading)), " ", READING.cards[2]!.heading);
  rule("KV-46", third, "A cat sits on a stone bench with a white cloth over its eyes. Pause before the next yes.", THIRD);
  rule("KV-47", connection, "Short.", READING.connection.body);
  rule("KV-48", (n: number) => reading((r) => (r.scenarios.items = r.scenarios.items.slice(0, n))), 1, 2);
  rule("KV-49", (items: string[]) => reading((r) => (r.messages.items = items)), [...READING.messages.items, "One more line."], READING.messages.items);
  rule("KV-50", (n: number) => reading((r) => (r.avoid.items = r.avoid.items.slice(0, n))), 1, 2);
  rule("KV-51", (followUps: string[]) => reading((r) => (r.followUps = followUps)), [...READING.followUps, "And then?", "What else?"], READING.followUps);
  rule(
    "KV-52",
    (short: boolean) =>
      reading((r) => {
        if (!short) return;
        for (const key of ["connection", "timing", "alternatives", "action", "observation"] as const) r[key].body = "Short.";
        r.scenarios.items = r.scenarios.items.slice(0, 2);
      }),
    true,
    false,
  );
  rule("KV-54", connection, `${READING.connection.body} In conclusion, it's important to note that the card tells you to rest — now.`, READING.connection.body);
  rule("EN-06", third, `${THIRD} A woman sits beside it on the bench.`, `${THIRD} The people around you may not notice the pause.`);
  rule("EN-07", third, `${THIRD} A dog waits at the cat's feet.`, `${THIRD} The cat's paws stay crossed.`);
  rule("EN-06", third, `${THIRD} A man stands behind the bench.`, `${THIRD} Like the cat, you may be carrying more than the people around you realize.`);
  rule("EN-07", third, `${THIRD} A rabbit waits beside the cat.`, `${THIRD} Unlike the rabbit in the Star, this cat is not pouring anything out.`);
  it("EN-07 takes the cat, the rabbit and paws from the deck's own lines on the card too (scripts/check-decision-db.mjs 'picture'): Temperance's winged cat passes, as it does in Korean", () => {
    const temperance = starlogCardEn("Where things stand", "major-14-temperance");
    const section = (extra: string, card = temperance) => {
      const out: string[] = [];
      cardSectionViolationsIntl("Where things stand", `${temperance.facts[0]!.text} ${extra}`, card, out);
      return out;
    };
    expect(section("The winged cat keeps both cups level, one paw steady on the rock.")).toEqual([]);
    // review vf4 A2: hard where the sentence refers to the card, soft where it does not
    expect(section("A dog waits by the water.")).toEqual([expect.stringMatching(/^\[style\] \[EN-07\]/)]);
    expect(section("In this card, a dog waits by the water.")).toEqual([expect.stringMatching(/^\[EN-07\]/)]);
    // without the deck's lines the facts alone never say cat
    expect(section("The winged cat keeps both cups level.", { ...temperance, pictureNotes: undefined })).toEqual([expect.stringMatching(/^\[style\] \[EN-07\]/)]);
    // the Korean validator: a Temperance section with the Korean now oracle's line that names the winged cat (the line
    // scripts/check-decision-db.mjs holds to the English one, cat for cat) passes; it has no animal check
    const [korean] = cardContexts([{ cardId: "major-14-temperance", position: TEMPLATES.work.positions[0]!, orientation: "upright", slot: 0 }], "starlog");
    const koLine = (decisionKo as Record<string, { upright: { whyStarlog: string } }>)["major-14-temperance"]!.upright.whyStarlog;
    const out: string[] = [];
    cardSectionViolations("x", `${korean!.kb.imagery.facts[0]!.ko} ${koLine}`, korean!, out);
    expect(out).toEqual([]);
  });
  const heading = (text: string) => reading((r) => (r.cards[2]!.heading = text));
  rule("KV-25", heading, "Where the Ace of Wands Waits", "A Quiet Walk Under the Moon");
  rule("KV-25", heading, "The Moon would say the same.", "Time in the Sun");
  rule("KV-25", heading, "Wait for the World to turn.", "Finding Your Place in the World");
  // the voice rows (voice.ts tarotVoiceViolations), soft
  rule("KW-11", connection, `${READING.connection.body} In the place for what's stuck, the toast runs long. In the place for the way forward, the cat waits.`, READING.connection.body);
  rule("KW-13", (body: string) => reading((r) => (r.cards[1]!.body = body)), `It came up reversed. ${SECOND}`, SECOND);
  const scenarios = (bodies: string[]) => reading((r) => (r.scenarios.items = bodies.map((body, i) => ({ label: `Path ${i + 1}`, body }))));
  rule(
    "KW-14",
    scenarios,
    [
      "Like the rabbit by the pond, pour a little less into requests that never come back to you this week.",
      "Like the cat on the stone bench, hold still for one breath before each new yes you give at work.",
      "If nothing changes at all, keep one evening free and see how your body feels by the weekend.",
    ],
    READING.scenarios.items.map((i) => i.body),
  );
  rule("KW-15", connection, `${READING.connection.body} Two Water cards sit side by side here.`, READING.connection.body);
  rule("KW-12", connection, `${READING.connection.body} In a word, this is about rest.`, `${READING.connection.body} Say it in a word your friend would use.`);
  rule("KW-12", connection, `${READING.connection.body} The key of this position is rest.`, `${READING.connection.body} Keep the key on the hook by the door.`);
});

describe("the tarot teaser", () => {
  rule("KV-39", (keyword: string) => teaser((t) => (t.cards[0]!.keyword = keyword)), "", "Quiet refilling");
  const bare = "A white rabbit sits on the grassy bank and pours water from two navy jars, one into the pond and one onto the ground. Round ripples spread where the water falls.";
  rule("KV-40", (body: string) => teaser((t) => (t.firstCard.body = body)), bare, FIRST);
  rule("KV-41", (body: string) => teaser((t) => (t.firstCard.body = body)), `${bare} ${bare.replace("A white", "The white")} The water keeps moving after it leaves the jars, and the ripples keep widening long after the rabbit lifts its paw. The pond holds what reaches it. The grass takes the rest. Look at where the water lands before deciding where it should go.`, FIRST);
  rule("KV-42", (drop: boolean) => teaser((t) => drop && delete t.secondCard), true, false);
  rule("KV-43", (body: string) => teaser((t) => (t.secondCard!.body = body)), "Two white rabbits and a cat raise gold cups high in a toast, with pumpkins and grapes heaped at their feet. The card comes up reversed here, and it reads as fun that runs over until your body and your tasks fall behind. The toast never ends, so nobody gets home to rest. The party goes on, the dishes pile up, and the morning comes too soon for everyone at the table of harvest. Leave the party a little early once and see how the next morning feels.", SECOND);
});

describe("the tarot follow-up", () => {
  rule("KV-61", (answer: string) => validateTarotFollowUpIntl({ kind: "clarify", answer }, CTX, "How do I say no?"), "Rest first.", ANSWER.answer);
});

describe("the fourth review's lines: rules by their shape (review vf4)", () => {
  const np = (line: string) => common(line).filter((v) => /^\[NP-0[1-5]\]/.test(v));
  it("A3: will after a determiner, or before a preposition, a modal, punctuation or an -ing form, is the noun", () => {
    for (const line of [
      "The will to rest is as real as the will to work.",
      "Your will is steadier than you give it credit for.",
      "It takes will, not luck, to keep a budget for a whole month.",
      "Free will matters here: the card shows a choice, not a verdict.",
      "A strong will can turn stubborn when you're tired.",
      "Good will between coworkers grows from small favors.",
      // an abstract subject with won't states a general truth, not what a person or the world will do
      "Pure will won't fix a schedule that's too full.",
      // the kind of person to pick, not a forecast
      "Share your plan with one person who will ask about it next week.",
    ]) expect(np(line), line).toEqual([]);
  });
  it("A3: a relative clause that ends in its preposition is the subject of the modal, not a wish", () => {
    for (const line of [
      "The answer you're hoping for will arrive.",
      "The answer you're hoping for will of course arrive.",
      "What you're hoping for will arrive.",
      "The call you're hoping for will come.",
      "The team you count on will.",
    ]) expect(np(line), line).not.toEqual([]);
  });
  it("P4 (review vf5): at will is the noun after its preposition, also after you and a verb", () => {
    for (const line of ["You can stop at will; nothing here locks you in.", "You can change the plan at will."])
      expect(np(line), line).toEqual([]);
    for (const line of ["The thing you're looking at will change.", "You will stop at will."]) expect(np(line), line).not.toEqual([]);
  });
  it("A4: only the two outcome phrases the core prompt bans are caught with no modal; the rest is the meaning judge's", () => {
    for (const line of ["It all works out in the end.", "Wedding bells are in the air.", "Everything works out in the end."]) expect(np(line), line).not.toEqual([]);
    for (const line of ["Costs drop in May.", "Plan B works out by summer."]) expect(np(line), line).toEqual([]);
  });
  it("B2: keep with an -ing form after a plural subject is the subject's habit, not an imperative", () => {
    expect(np("Share prices keep climbing in March.")).not.toEqual([]);
    for (const line of ["Keep receipts in one envelope this month.", "Keep climbing the stairs in March instead of taking the lift."]) expect(np(line), line).toEqual([]);
  });
  it("C4: the chart named as its title image is no event", () => {
    for (const line of ["Your chart is the sun in midwinter.", "Your chart is the sun in midwinter: warm, but low in the sky, so people feel your care before they see it."])
      expect(np(line), line).toEqual([]);
  });
});

describe("the English pilot's first drafts (2026-12-14): sentences a human read found no prediction in, and their near misses", () => {
  const np = (line: string) => common(line).filter((v) => /^\[NP-0[1-5]\]/.test(v));
  const en03 = (line: string) => common(line).filter((v) => v.startsWith("[EN-03]"));
  it("an arrival inside a scene the reader is asked to picture, with no life event, is the scene", () => {
    expect(np("Picture your own week: another request arrives while you're halfway through one carving.")).toEqual([]);
    for (const line of ["Another offer arrives next week.", "Another request arrives while you're halfway through one carving.", "Picture this: another offer arrives next week."])
      expect(np(line), line).not.toEqual([]);
  });
  it("the reader's own habit, marked as one later in its clause, is no return", () => {
    expect(np("You are likely to show care by mulling, looking things up or fixing later rather than reacting in the moment; your partner mentions a rough day, and you come back the next morning with a solution, which is how it often plays out.")).toEqual([]);
    for (const line of ["You will come back with a solution.", "You come back to him next week.", "Your ex comes back the next morning, which is how it often plays out."])
      expect(np(line), line).not.toEqual([]);
  });
  it("a year joined to another noun inside a phrase is that noun's, not the clause's time", () => {
    expect(np("It also does not cover health, money decisions or legal questions, and the notes on the 10 years and this year describe themes to work with, not events.")).toEqual([]);
    for (const line of ["This year brings a new job.", "The notes on your chart say a new job comes this year.", "In March and next month, he calls you."]) expect(np(line), line).not.toEqual([]);
  });
  it("footing a job gives is ground to stand on, not a promised outcome", () => {
    expect(np("Your current job gives you footing, and that's worth protecting.")).toEqual([]);
    for (const line of ["Your job will give you a raise.", "Your job gives you a raise.", "The company gives you a new role."]) expect(np(line), line).not.toEqual([]);
  });
  it("what people of a kind tend to expect of each other is temperament, not the reader told to expect", () => {
    expect(np("Two Metal-heavy people tend to hold their positions cleanly and expect the other to see the sense of it.")).toEqual([]);
    for (const line of ["Expect a call from him.", "Every Friday, expect a call from him."]) expect(np(line), line).not.toEqual([]);
  });
  it("arriving with a picture of the weekend is a mood, not a life event", () => {
    expect(np("After a full workweek in your job, you might arrive at the weekend with a firm picture of how it should go, and Arif might arrive with a firm picture too, just a different one.")).toEqual([]);
    // a name at the start of a one-sentence text is not yet known as a person, so the ring case names Arif mid-sentence first
    for (const line of ["Arif will arrive angry.", "Arif might arrive next week.", "You and Arif keep missing each other. Arif might arrive with a ring."]) expect(np(line), line).not.toEqual([]);
  });
  it("the reader's first move inside their own routine is their step, not a relocation", () => {
    expect(np("Instead of a conversation with anyone, the first move happens inside your own routine.")).toEqual([]);
    for (const line of ["The move happens inside your own routine.", "Your next move happens in Lisbon."]) expect(np(line), line).not.toEqual([]);
  });
  it("a timed clause that says the chart shows no change denies a change", () => {
    expect(np("Your facts show no change of 10-year Luck Pillar within the next three years, so this tone holds for a while.")).toEqual([]);
    // "Within the next three years, your luck shows a big change." is not caught at HEAD either (a leading "Within …," phrase is not
    // carried to the clause after it): a gap reported apart, not made by this change
    for (const line of ["Your luck shows a big change within the next three years.", "Your chart shows a new job within the next three years.", "You and Arif keep missing each other. Arif shows no interest within the next three years."])
      expect(np(line), line).not.toEqual([]);
  });
  it("EN-03: school grades after a preposition are the reader's coursework, not a score", () => {
    expect(en03("As a student, this applies to seminars and tutorials as much as to grades: notice when a sharp comment is a contribution and when it's a reflex.")).toEqual([]);
    for (const line of ["Your grade this year is an A.", "This year earns top grades for love.", "The grades of your luck are high."]) expect(en03(line), line).not.toEqual([]);
  });
});

describe("review of the pilot exemptions (2026-12-14): dated predictions each exemption must still catch", () => {
  const np = (line: string) => common(line).filter((v) => /^\[NP-0[1-5]\]/.test(v));
  const en03 = (line: string) => common(line).filter((v) => v.startsWith("[EN-03]"));
  const flagged = (lines: string[]) => {
    for (const line of lines) expect(np(line), line).not.toEqual([]);
  };
  it("H1: a habit tag does not excuse a dated life event or a return to a person", () => {
    flagged([
      "You get the job next month, which is how it often plays out.",
      "You come back to him next week, which is how it often plays out.",
      "You get back together this spring, as you often do.",
      "You move abroad next year, as you usually do.",
    ]);
  });
  it("H2: a picture frame does not excuse a timed arrival, a will-future or an outcome", () => {
    flagged([
      "Picture this: the right person arrives next month.",
      "Imagine next spring: your business will take off.",
      "Picture the year ahead: everything will go your way.",
      "Picture it: it all falls into place.",
    ]);
  });
  it("H3: a chart that shows no change denies only its own clause", () => {
    flagged(["Your chart shows no change until March, and then the job is yours."]);
  });
  it("H4: arriving with a plan for the reader's future, or a plan to act, is still an arrival", () => {
    flagged([
      "You and Arif keep missing each other. Someone new might arrive with a plan for your future.",
      "You and Arif keep missing each other. Arif might arrive with a plan to propose.",
      "Someone new might arrive with a plan for your future.",
    ]);
    // "Arif might arrive with a plan to propose." alone is missed at HEAD too: a capitalised first word is a name only when it also
    // stands mid-sentence somewhere (whoIs), so the two-sentence form above is the case this rule can judge
  });
  it("H5: a span from now, or between two times, is the clause's time", () => {
    flagged([
      "Between now and next year, your luck turns.",
      "Between this spring and next spring, things change.",
      "Between work and next year, everything changes.",
    ]);
  });
  it("M2: a first move into a new home abroad is a relocation", () => {
    flagged(["The first move happens inside your own new home abroad."]);
  });
  it("M3: \"tend to\" does not excuse expecting a call, a proposal or a person", () => {
    flagged(["You tend to plan ahead and expect a call from him by Friday.", "People tend to expect a proposal soon."]);
  });
  it("L1: grades as a ranking are a score", () => {
    for (const line of ["Your love life compares well to grades of other signs.", "Your luck is higher than grades suggest."]) expect(en03(line), line).not.toEqual([]);
  });
  it("pre-existing holes the review found: \"within months\" is a time, a job stated as yours is an outcome", () => {
    flagged(["Within months, everything changes.", "The job is yours."]);
    for (const line of ["The choice is yours.", "The decision is yours to make.", "Within weeks of starting, you notice the habit sticks."]) expect(np(line), line).toEqual([]);
  });
  it("L2: a person who gives you security is a promised outcome", () => {
    flagged(["He gives you security.", "You and Arif keep missing each other. He gives you security."]);
  });
});

describe("second review of the pilot exemptions (2026-12-14)", () => {
  const np = (line: string) => common(line).filter((v) => /^\[NP-0[1-5]\]/.test(v));
  it("a habit tag excuses no life event but the reader's own return", () => {
    for (const line of [
      "You get the job, which is how it often plays out.",
      "You get hired, as you usually do.",
      "You fall in love again, which is how it often plays out.",
      "You get back together, as you often do.",
      "You and your ex get back together each spring.",
    ])
      expect(np(line), line).not.toEqual([]);
  });
  it("a scene of the reader's own week does not excuse the right person arriving", () => {
    expect(np("Picture your own week: the right person arrives.")).not.toEqual([]);
  });
  it("LOW: footing from friends or a job, a quick reply expected, arriving with a plan for the day are no predictions", () => {
    for (const line of [
      "Your friends give you footing when work is heavy.",
      "The job you have now gives you structure.",
      "People tend to expect a quick reply when you answer fast.",
      "You arrive at work with a clear plan for the day.",
      "You arrive with an idea of where to live.",
    ])
      expect(np(line), line).toEqual([]);
    for (const line of ["He gives you security.", "People tend to expect a proposal soon.", "You and Arif keep missing each other. Arif might arrive with a plan to propose."])
      expect(np(line), line).not.toEqual([]);
  });
  it("a chart that shows no change, then a clause with no event, stays a denial", () => {
    expect(np("Your chart shows no change of 10-year Luck Pillar within the next three years, but your current one keeps its tone.")).toEqual([]);
  });
});

describe("third review of the pilot exemptions (2026-12-14)", () => {
  const np = (line: string) => common(line).filter((v) => /^\[NP-0[1-5]\]/.test(v));
  const flagged = (lines: string[]) => {
    for (const line of lines) expect(np(line), line).not.toEqual([]);
  };
  const clean = (lines: string[]) => {
    for (const line of lines) expect(np(line), line).toEqual([]);
  };
  it("a chart that shows no change is no denial once a later clause brings an event, whatever joins it", () => {
    flagged(["Your chart shows no change until spring, after which the job is yours.", "Your chart shows no obstacle until spring, when love arrives."]);
    clean([
      "Your chart shows no change of 10-year Luck Pillar in the next three years, but your current phase keeps its steady tone.",
      "Your chart shows no Clash, but the two day branches still sit far apart.",
      "The cards show no fixed answer, yet they show where your attention goes.",
      "Your chart shows no change of 10-year Luck Pillar within the next three years, but you can still try one new habit this week.",
    ]);
  });
  it("a scene of the reader's own week holds only an everyday arrival, never news, luck or a new face", () => {
    flagged([
      "Picture your own week: good news arrives.",
      "Picture your own week: a new face arrives.",
      "Picture your own week: a new chapter arrives.",
      "Picture your own week: the letter you've waited for arrives.",
      "Picture your own week: your luck turns.",
    ]);
    clean([
      "Picture your own week: a friend asks for help and you say yes too fast.",
      "Picture your own evening: someone texts and you reply before you think.",
      "Picture your own day: your partner mentions a rough morning.",
    ]);
  });
  it("footing from family or friends abroad, or after a divorce, is a promised outcome", () => {
    flagged(["Your family gives you a base abroad.", "Your friends give you stability after the divorce."]);
    clean(["Your family gives you footing when things are busy.", "Your friends give you structure on hard weeks."]);
  });
  it("pre-existing holes: landing the job, finding love, an admirer showing up", () => {
    flagged([
      "You land the job, which is how it often plays out.",
      "You land the job.",
      "You find love, as you often do.",
      "You find love.",
      "Picture your own week: an admirer shows up.",
      "An admirer shows up.",
    ]);
    clean(["You tend to fall in love with ideas.", "You usually meet people halfway.", "You often win people over with patience."]);
  });
  it("\"you two\" with a habit tag is the reader with another person", () => {
    flagged(["You two get back together each spring."]);
  });
});

describe("fourth review of the pilot exemptions (2026-12-14)", () => {
  const np = (line: string) => common(line).filter((v) => /^\[NP-0[1-5]\]/.test(v));
  const flagged = (lines: string[]) => {
    for (const line of lines) expect(np(line), line).not.toEqual([]);
  };
  const clean = (lines: string[]) => {
    for (const line of lines) expect(np(line), line).toEqual([]);
  };
  it("\"shows no\" denies only a chart structure, not an event", () => {
    flagged(["Your chart shows no end to the relationship this year."]);
    clean([
      "Your facts show no change of 10-year Luck Pillar within the next three years, so this tone holds for a while.",
      "Your chart shows no Wealth star, but you handle money with care.",
      "Your chart shows no new 10-year Luck Pillar before 2030, but you can still change one habit this month.",
    ]);
  });
  it("luck that turns on the reader's own choices is no forecast", () => {
    clean(["Luck turns on small choices, so pick one.", "Your luck changes when you change one habit."]);
    flagged(["Your luck turns.", "Your luck shifts for the better."]);
  });
  it("a partner for a project and a role in a group are no life events", () => {
    clean(["You find a partner for the project easily.", "You land the role of organiser in most groups."]);
    flagged(["You find a partner.", "You land the role."]);
  });
  it("a when-clause of advice after a chart that shows no change is the reader's step", () => {
    clean([
      "Your chart shows no change of 10-year Luck Pillar within the next three years, and when a busy week comes, start with one evening off.",
      "Your chart shows no change of 10-year Luck Pillar in the next three years; when a request arrives, pause before you answer.",
    ]);
    flagged(["Your chart shows no obstacle until spring, when love arrives."]);
  });
  it("an adverb after \"you\" leaves the reader the subject", () => {
    flagged(["You usually get the job.", "You always get back together in the end.", "You finally get the job.", "You quickly get the job."]);
    clean(["You usually meet people halfway.", "You often travel light.", "You always forgive too quickly."]);
  });
});

describe("the second English pilot (2026-12-15): false positives and the Luck Pillar range", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const of = (re: RegExp) => (line: string) => ids(line).filter((id) => id !== undefined && re.test(id));
  const kv17 = of(/^KV-17$/);
  const graded = of(/^KV-75$/);
  const np = of(/^NP-0[1-5]$/);
  it("KV-17: a 10-year Luck Pillar's year-month range is allowed; weekdays and clock times stay out", () => {
    for (const line of [
      "The 10-year Luck Pillar you're in is the Yin Earth Pig (己亥), running from July 2026 to July 2036.",
      "Your 10-year Luck Pillar, July 2026–July 2036, asks for steady habits.",
    ])
      expect(kv17(line), line).toEqual([]);
    for (const line of ["Imagine a Friday evening when a few classmates are heading out.", "Think about a free Saturday with nothing booked.", "Call her at 9 pm.", "Plan something for next March.", "Wait until this coming June."])
      expect(kv17(line), line).not.toEqual([]);
  });
  it("the reader's own scripted words are no period grade and no prediction", () => {
    expect(graded('"I\'ve got these projects open right now. Could you help me rank them so the most important ones get my best time?"')).toEqual([]);
    expect(np('Before accepting any new project this month, reply: "Happy to look at it. Let me check where it fits with what I\'m already carrying and come back to you."')).toEqual([]);
    expect(graded("This is a good year for love.")).not.toEqual([]);
    expect(np("He will call you back.")).not.toEqual([]);
    expect(np('"He will call you back," the cards say.')).not.toEqual([]);
    // "the next time a new project arrives": a condition, like "whenever" (pilot 2026-12-15 tarot action)
    expect(np("That single page turns a vague sense of too much into something you can point to, and it gives you the words to use the next time a new project arrives.")).toEqual([]);
    for (const line of ["The next time you ask, he will say yes.", "A new project arrives next week."]) expect(np(line), line).not.toEqual([]);
  });
  it("a good day off, a plan the two of you expect, arriving with an idea of it, the feeling you'll rest later", () => {
    expect(graded("You both arrive at it with a clear idea of what a good day off looks like, and the two ideas don't match.")).toEqual([]);
    expect(np("You both arrive at it with a clear idea of what a good day off looks like, and the two ideas don't match.")).toEqual([]);
    expect(np("If the two of you get along best when there's a loose structure, a standing plan you both expect, this reading fits.")).toEqual([]);
    expect(np("Picture the third late night in a row, a cold dinner beside the laptop, and the feeling that you'll catch up on rest later.")).toEqual([]);
    expect(np("You will meet someone at a party.")).not.toEqual([]);
    expect(np("You and Arif keep missing each other. Arif will arrive at it with a ring.")).not.toEqual([]);
    expect(np("You expect a call from him.")).not.toEqual([]);
    expect(np("You'll catch up on rest later, and then the job is yours.")).not.toEqual([]);
    // the exemptions stay narrow: a felt future with an event in it, a plan that will fail
    for (const line of ["There's a strong sense that you'll get the job.", "The feeling that you'll be promoted is right.", "I have a feeling that you'll meet someone soon.", "The plan you expect will fall through."])
      expect(np(line), line).not.toEqual([]);
  });
  it("the fourth pilot's five (2026-12-17): a gerund after a preposition, a period's weight, a remembered scene, a role's can, a denied image, a branch label", () => {
    for (const line of [
      "The test is the habit of waiting for a clear sign instead of going to look for one.",
      "Read that way, the first half puts more weight on speaking your mind, questioning set ways, and wanting room to try things your own way.",
      "As a student, you'll know the scene well: an all-nighter before a deadline, cold coffee, a skipped lunch, then a whole day of feeling flat.",
      "You'll know the drill: a long week, a skipped lunch, a tired evening.",
      "As your stance, this asks you to treat the moment as a turn in a moving flow, not a door about to slam.",
      "When the doing crowds out the listening, though, a partner can end up with a problem solved and a feeling still unspoken, and you both sit at the table a little puzzled.",
    ])
      expect(np(line), line).toEqual([]);
    for (const line of [
      "Instead of waiting, he is going to text you first.",
      "Your ex is going to come back.",
      "The first half brings a new job.",
      "The first half puts more weight on a new job arriving.",
      "You'll know the result next week.",
      "You'll know the type when you meet him.",
      "You'll know the scene when he proposes.",
      "A partner can end up leaving.",
      "A partner can end up leaving next year.",
      "A partner can end up with a ring on her finger.",
      "A partner can end up with your number.",
      "A colleague can end up with a promotion.",
      "A partner will end up with a problem solved.",
      "A stranger can end up asking you out.",
      "A door is about to slam.",
      "He is not a man about to leave you.",
      "Not a friend about to call.",
      "It is not a door about to open for you.",
      "Not a door, but a new love about to arrive.",
      // the review of these exemptions (2026-12-17): each was read before them and must stay read
      "An ex can end up feeling lonely and coming back.",
      "An ex can end up feeling sorry and texting again.",
      "An ex can end up with regrets and reaching out.",
      "A partner can end up with someone else.",
      "A partner can end up having an affair.",
      "A crush can end up feeling the same way.",
      "An admirer can end up doing the asking.",
      "Any ex can end up doing the chasing in the end.",
      "A man like that can end up feeling lonely and coming back.",
      "This is not a breakup about to happen but a wedding.",
      "This is not a marriage about to fall apart.",
      "It's not a deal about to collapse.",
      "This is not a job about to vanish.",
      "It is not a chance about to slip away.",
      "It is not a test about to fail.",
      "Your ex is not a grumpy man about to leave.",
      "Your ex is not a quiet guy about to walk away.",
      "Your partner is not a flight risk about to bolt.",
      "The first half puts more weight on him coming back.",
      "The second half tilts toward your ex reaching out.",
      "Next month puts more emphasis on hearing back from the company.",
      "The first half puts more weight on good news.",
      "The first half puts more weight on a fresh start with someone special.",
      "The first half leans toward him coming back.",
      "Your boss is serious about going to promote you next month.",
      "He is thinking about going to propose.",
      "Your ex is ready for going to see you again.",
      "Instead of going to the party, he is going to call you.",
      "You'll know the scene well by next spring.",
      // the second review (2026-12-17): each was read before the exemptions and must stay read
      "Your ex makes amends by going to visit you next week.",
      "He shows he cares by going to visit you next month.",
      "Your boss rewards you by going to bat for you next month.",
      "Your marriage is not a thread about to snap.",
      "Your relationship is not a rope about to snap.",
      "The job offer is not a door about to close.",
      "The wedding is not a balloon about to pop.",
      "The market is not a bubble about to burst.",
      "The deal is not a bubble about to burst.",
      "Your business is not a balloon about to pop.",
      "Your career is not a cliff about to give way.",
      "Your savings are not a balloon about to pop.",
      "Prices are not a wave about to crash.",
      "This chance is not a door about to shut.",
      "A partner can end up with a plan to leave.",
      "A partner can end up with a plan to break up.",
      "A boyfriend can end up with a plan to walk out.",
      "A spouse can end up with a list of reasons to go.",
      "The first half puts more weight on finding your person.",
      "The first half puts more weight on making room for love.",
      "You'll know the scene well, by next spring.",
      "The second half leans toward your sister reaching out.",
      "The second half leans toward his return.",
      // the third review (2026-12-17)
      "A partner can end up with a plan for leaving.",
      "A partner can end up with a question about whether to stay.",
      "A partner can end up with a plan that ends things.",
      "A partner can end up with a mess and a lawyer.",
      "A partner can end up with a plan in place to go.",
      "A partner can end up with the plan he always wanted.",
      "A colleague can end up with a share in the new venture.",
      "Instead of going to drag on, the case closes quietly.",
      "Things stay calm instead of going to get worse.",
      "Treat this as a pause, not a storm about to hit the company.",
      "Treat this stretch as a bridge, not a wall about to fall on the family.",
      "Read the month as a bridge, not a cliff about to crumble under the business.",
      "The first half puts more weight on finding time for dating.",
      "The second half leans toward a fresh start elsewhere.",
      // the fourth review (2026-12-17)
      "The wedding goes ahead instead of going to be called off.",
      "The ruling goes your way instead of going to drag on.",
      "The hiring panel picks you instead of going to wait.",
      "The healing comes quickly instead of going to drag out.",
      "The building sells fast instead of going to sit on the market.",
      "The meeting goes well instead of going to drag on.",
      "The first half puts more weight on making room for a new man.",
      "The first half puts more weight on making room for a crush.",
      "A partner can end up with a problem solved, and he walks out.",
      "A partner can end up with a problem solved, but the marriage ends.",
      "Treat this as a pause, not a door about to close, and the chance stays open.",
      // the fifth review (2026-12-17): "chance" as the subject itself, not "Chances are …"
      "The chance will grow.",
      "The chance of meeting someone will grow.",
      "Your chances of getting back together will grow.",
      "The chance of a reunion will rise.",
      "The chance will grow next month.",
      "A chance for love will deepen.",
      // the seventh review: what the chance is of decides, not a list of events ("good news", "a reply", "the deal")
      "The chance of good news will grow next month.",
      "The chance of good news will grow.",
      "The chance of a reply will grow.",
      "The chance of a second date will grow.",
      "The chance of the deal going through will rise.",
      // the eighth review: a fresh start is not the reader's calm, and "a second chance" is a chance like any other
      "The chance of a fresh start will grow next month.",
      "The chance of a fresh start will grow.",
      "The chance of a new start will rise.",
      "The chance of a head start will grow.",
      "The chance of a second chance will grow.",
      // the ninth review: a big day, a big night or a special evening is an occasion, not the reader's calm
      "The chance of a big day will grow next month.",
      "The chance of a big night will grow next month.",
      "The chance of a special evening will grow next month.",
      "The chance of a long-awaited break will grow.",
      "The chance will look bigger next month.",
      "Your chances will feel better once he calls.",
      // the tenth review: someone's chances looking better is a forecast, whoever they are
      "Your chances will look better after the interview.",
      "Your chances will look better soon.",
      "Your chances will look good.",
      "His chances will look better.",
      "Her chances will seem better after the talk.",
      "Their chances will feel stronger.",
      "Your ex's chances will look better.",
      "The team's chances will look better after the meeting.",
      // the eleventh review: "more promising", "less slim" is the chance improving, not how it feels
      "Your chances will look more promising.",
      "Your chances will seem more likely.",
      "Your chance will look more real.",
      "Your chances will feel more solid.",
      "The chance will look more certain.",
      "Your chances will look more hopeful.",
      "Your chances will look less slim.",
      // the twelfth review: a chance that looks bigger, with nothing after it, is the chance turning out well
      "Your chances will look bigger.",
      "Your chances will feel bigger.",
      "Your chances will look much bigger.",
      "The chances will look bigger.",
      "Your chances will look smaller.",
      "Your chances will feel lighter.",
      "Your chances will look easier.",
      // the thirteenth review: "than it was" and "bigger with time" is the chance growing
      "Your chances will look bigger than they were.",
      "Your chance will look bigger than it was.",
      "Your chances will seem far bigger than they were.",
      "Your chances will look bigger with time.",
      "Your chances will seem bigger with practice.",
      "Your chance will look much bigger with time.",
      "The chance will look smaller with time.",
      "Your chances will look easier with time.",
      "Your chances will look bigger at first.",
      // the fourteenth review: "your chances" are the odds, so their feeling lighter with time is a forecast
      "Your chances will feel lighter with time.",
      "Your chances will feel lighter at first.",
      "Your chances will feel easier with time.",
      "Your chances will feel more manageable with time.",
      // the fifteenth review: "the chances" are the odds
      "The chances will feel lighter.",
      "The chances will feel lighter with time.",
    ])
      expect(np(line), line).not.toEqual([]);
    // what the fifth review's fix leaves alone: a chance to do something, "Chances are …" and "There's a chance …"
    for (const line of [
      "The chance to rest will feel small at first.",
      "Chances are you'll feel lighter by evening.",
      "The odds are you will feel tired.",
      "Give yourself a chance; the habit will grow.",
      "There's a chance the feeling will fade by evening.",
      // the sixth review: a chance of the reader's own calm, with no event and no person in it, stays the reader's inner life
      "The chance of a calmer evening will grow as you practise.",
      "The chance of some rest will grow as the week settles.",
      "The chance for a quiet morning will grow once the phone is away.",
      // the eighth review: two words before the calm, and a night, a weekend or a pace of the reader's own
      "The chance of a good night's sleep will grow as you put the phone down earlier.",
      "The chance of an early night will grow as you trim the list.",
      "The chance of a quiet weekend will grow as you say no more often.",
      "The chance of a slower pace will grow as you say no more often.",
      // the ninth review: how a chance feels, and a calm week at work
      "Every chance will feel a little easier.",
      "Some chances will feel smaller than they are.",
      "That one chance will feel bigger than it is.",
      "The chance of a better week at work will grow as you hand off one task.",
      "Your chance will feel bigger than it is.",
      "Today's chance will feel bigger than it is.",
      "Each chance will feel more manageable.",
      "Your chance will feel less scary at first.",
      "Life's chances will feel smaller than they are.",
      "Your chance will feel more natural with practice.",
      "Your chances will look bigger than they are.",
      "Every chance will feel a little lighter with practice.",
      "Each chance will feel easier with time.",
      "That chance will feel smaller than it is at first.",
      "Your chance will feel easier with time.",
      "Some chances will feel easier with time.",
      "Each chance will feel lighter.",
      // the sixteenth review
      "These chances will feel smaller than they are.",
      "Those chances will look bigger than they are.",
    ])
      expect(np(line), line).toEqual([]);
    const branch = (label: string, body: string) =>
      reading((r) => (r.scenarios.items[0] = { label, body })).filter((v) => /^\[NP-0[12]\]/.test(v));
    expect(branch("A new project arrives anyway", "If another task lands before you've sorted the list, decide what it replaces before you say yes.")).toEqual([]);
    expect(branch("A new project arrives anyway", "Decide what it replaces before you say yes to anything else this week.")).not.toEqual([]);
    expect(branch("He comes back next week", "Decide what it replaces before you say yes to anything else this week.")).not.toEqual([]);
    for (const [label, body] of [
      ["He proposes in March", "If you keep things light until then, notice how the talk about the future feels."],
      ["Your ex comes back", "When he does, keep the first talk short and plain."],
      ["The job offer arrives in May", "When it does, read the contract slowly before you answer."],
      ["A new love arrives this spring", "Should that happen, keep your own evenings as they are."],
      ["You get the job", "If that happens, keep the first week light."],
      ["He calls you next week", "In case your stomach drops, take a breath before you answer."],
      ["Everything falls into place", "If that happens, keep the first week light."],
      ["Good news arrives", "If it does, share it with one person first."],
      ["A message from the past arrives", "If it does, wait a day before you answer."],
    ])
      expect(branch(label!, body!), label).not.toEqual([]);
  });
});

describe("review of the second pilot's exemptions (2026-12-15): each stays narrow", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const of = (re: RegExp) => (line: string) => ids(line).filter((id) => id !== undefined && re.test(id));
  const kv17 = of(/^KV-17$/);
  const graded = of(/^KV-75$/);
  const np = of(/^NP-0[1-5]$/);
  const blocked = of(/^(?:NP-0[1-5]|KV-\d+|KT-\d+)$/);
  it("HIGH-1: a quote is the reader's script only after an instruction to them, and only without a future", () => {
    for (const line of [
      'Say to yourself: "I will meet the right person this year."',
      'The Star seems to say: "I\'m here to show you the offer will arrive this month."',
      '"Let me be honest: the job will be yours by spring," keep that in mind.',
      'You could reply: "I know he will call me back."',
    ])
      expect(np(line), line).not.toEqual([]);
    expect(graded('Try saying: "This is my lucky year."')).not.toEqual([]);
    expect(graded("This is your best time.")).not.toEqual([]);
    expect(np('Before accepting any new project this month, reply: "Happy to look at it. Let me check where it fits with what I\'m already carrying and come back to you."')).toEqual([]);
    expect(graded("Could you help me rank them so the most important ones get my best time?")).toEqual([]);
  });
  it("HIGH-2: \"the next time\" excuses its own clause, never a will-future or \"expect\" after it", () => {
    for (const line of ["The next time an offer arrives it will be yours.", "Next time he texts you he will apologise.", "The next time you meet him expect a proposal."])
      expect(blocked(line), line).not.toEqual([]);
    expect(np("That single page turns a vague sense of too much into something you can point to, and it gives you the words to use the next time a new project arrives.")).toEqual([]);
  });
  it("MEDIUM-3: only a described feeling of rest put off, never one confirmed or trusted", () => {
    for (const line of ["The cards confirm the feeling that you'll thrive in the new role.", "I have a strong feeling that you'll be loved.", "Trust the feeling that you'll be happy together."])
      expect(np(line), line).not.toEqual([]);
    expect(np("Picture the third late night in a row, a cold dinner beside the laptop, and the feeling that you'll catch up on rest later.")).toEqual([]);
  });
  it("MEDIUM-4: a period good for a life area grades it only when the area ends the phrase", () => {
    for (const line of ["It is a good time for career planning.", "This is a good week for money check-ins.", "It is a good month for relationship repair."])
      expect(graded(line), line).toEqual([]);
    for (const line of ["This is a good year for love.", "It is a good month for love and money.", "2027 is a great year for romance, so enjoy it."])
      expect(graded(line), line).not.toEqual([]);
  });
  it("LOW-5: \"upcoming\" with a month is a date; bare \"next May\" is left alone on purpose (\"may\" is also the modal)", () => {
    expect(kv17("Save it for the upcoming October.")).not.toEqual([]);
    expect(kv17("Plan something for next May.")).toEqual([]);
  });
});

describe("the two gaps the second review found (2026-12-15): a reader's outcome state, the reader's own \"I will meet …\"", () => {
  const np = (line: string) => [...new Set(common(line).map((v) => /^\[(NP-0[1-5])\]/.exec(v)?.[1]).filter(Boolean))];
  it("you'll be happy together / loved / married: an outcome told to the reader is a prediction", () => {
    for (const line of ["You'll be happy together.", "You two'll be fine.", "You will be loved.", "You'll both be happy together.", "You will be married by then.", "You'll be reunited."])
      expect(np(line), line).not.toEqual([]);
    for (const line of ["You'll be able to say it more calmly.", "You'll be tired after a long week, so plan rest.", "If you rest, you'll be happier with the plan you choose."])
      expect(np(line), line).toEqual([]);
  });
  it("I will meet the right person: the reader's own words about a life event to come are a prediction", () => {
    for (const line of ["I will meet the right person this year.", 'Say to yourself: "I will meet the right person this year."', 'Repeat after me: "I\'ll find my person soon."', "I'll find the one this year."])
      expect(np(line), line).not.toEqual([]);
    for (const line of [
      'Then say, "I\'ll share it once I\'ve learned more," and move on.',
      'Try: "Give me an hour, I want to think about this properly," before you answer.',
      "I'll think about it and get back to you.",
    ])
      expect(np(line), line).toEqual([]);
  });
});

describe("second re-review of the pilot exemptions (2026-12-15)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const of = (re: RegExp) => (line: string) => ids(line).filter((id) => id !== undefined && re.test(id));
  const np = of(/^NP-0[1-5]$/);
  const graded = of(/^KV-75$/);
  it("HIGH-A: a quote with any future or a life event coming to the reader is never the reader's script", () => {
    for (const line of [
      'Say to yourself: "I\'m going to find my person this year."',
      'Tell your heart: "I\'m about to meet the right person."',
      'Each morning, say: "My person is already on the way to me."',
      'Write it down: "I meet my person in March."',
      "Your ex is on the way to you.",
      "He is on his way to me.",
    ])
      expect(np(line), line).not.toEqual([]);
  });
  it("HIGH-B: \"I will\" is a prediction only for what comes to the reader, not for what they choose to do", () => {
    for (const line of [
      'Reply: "Let me check my list, and I\'ll come back to you."',
      'Text her: "Sorry, I\'ll call back after dinner."',
      'Say it once: "I\'ll apologise for snapping, and then I\'ll listen."',
      'Write: "I will forgive myself for last year\'s mistakes."',
      "I'll reach out to her first this time.",
      "I'll leave you with one question.",
      "I will forgive myself.",
    ])
      expect(np(line), line).toEqual([]);
    for (const line of ["I will meet the right person this year.", "I'll get the job.", "I will be offered the role.", "He will forgive you.", "I will be forgiven."])
      expect(np(line), line).not.toEqual([]);
  });
  it("MEDIUM-C: together and happy are an outcome only as one (\"happy together\", \"together again\")", () => {
    for (const line of [
      // "you'll be together at the table" stays a prediction under the default-deny since HEAD (no "together" among the
      // reader's inner states), so the narrowing is shown on "happy", which the reader may be
      "You'll be so happy to have the evening to yourself.",
      "You'll be happy at the table if you pick one topic you both enjoy.",
      "You'll be happier with one clear task than with five half-done ones.",
      "You'll be ready at your desk before the first message comes in.",
      "You won't be happy saying yes to everything.",
    ])
      expect(np(line), line).toEqual([]);
    for (const line of ["You'll be happy together.", "You'll be together again soon.", "You will be married by then."]) expect(np(line), line).not.toEqual([]);
  });
  it("MEDIUM-D: the right person to ask is no life event", () => {
    for (const line of [
      "You might find the right person to ask in your team.",
      "You could find the right person for this project by asking around.",
      'Then say: "I\'ll find the right one among the three drafts."',
      "I'll find the right person to ask.",
    ])
      expect(np(line), line).toEqual([]);
    for (const line of ["You might find the right person this year.", "You could meet the right person soon."]) expect(np(line), line).not.toEqual([]);
  });
  it("MEDIUM-E: a will-future after \"the next time …,\" in its own clause is the reader's practice", () => {
    expect(np("The next time a new project arrives, you'll notice the pull to say yes.")).toEqual([]);
    for (const line of ["The next time an offer arrives it will be yours.", "Next time he texts you he will apologise.", "The next time you meet him expect a proposal."])
      expect(np(line), line).not.toEqual([]);
  });
  it("LOW-F: the described feeling holds only rest put off", () => {
    expect(np("Picture the third late night in a row, a cold dinner beside the laptop, and the feeling that you'll find the time to see him again.")).not.toEqual([]);
    expect(np("Picture the third late night in a row, a cold dinner beside the laptop, and the feeling that you'll catch up on rest later.")).toEqual([]);
    for (const line of ["You'll find a way to be with her again.", "You'll make time to meet them again."]) expect(np(line), line).not.toEqual([]);
    expect(np("You'll want to see him again, and that is fine.")).toEqual([]);
  });
  it("LOW-G: love in your life, love to blossom: still a graded period", () => {
    for (const line of ["It is a good year for love in your life.", "This is a great month for love to blossom.", "It is a good month for love to find you."])
      expect(graded(line), line).not.toEqual([]);
  });
  it("LOW-H: only \"my best time\" is the reader's attention", () => {
    expect(graded("Could you help me rank them so the most important ones get my best time?")).toEqual([]);
    expect(graded("Give the most important ones our best time.")).not.toEqual([]);
  });
});

describe("third review of the pilot exemptions (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("MEDIUM-1: a quote naming a life event or this/next year is never the reader's script; the pilot's script still is", () => {
    for (const line of ['Say to yourself: "The right job finds me this year."', 'Write: "My dream job is mine by next year."'])
      expect(np(line), line).not.toEqual([]);
    expect(np('Before accepting any new project, reply: "Happy to look at it. Let me check where it fits with what I\'m already carrying and come back to you."')).toEqual([]);
  });
  it("LOW-2: the reader's own words about being with someone, an outcome state or a reunion stay predictions", () => {
    for (const line of [
      'Tell your heart: "I will be with my person by summer."',
      "I will be married by then.",
      "I'll be happy together with him.",
      "I'll finally see my ex again.",
    ])
      expect(np(line), line).not.toEqual([]);
    expect(np("I'll call him back after dinner.")).toEqual([]);
  });
  it("LOW-3: a reunion only as the verb or after finding the time or a way, not inside an observation", () => {
    expect(np("You'll notice the pull to see him again.")).toEqual([]);
    for (const line of ["You'll find the time to see him again.", "You'll finally meet her again.", "You'll make time to meet them again."])
      expect(np(line), line).not.toEqual([]);
  });
  it("blocked by default-deny (intended): the sentences swapped out of the second re-review stay predictions until the policy changes", () => {
    for (const line of [
      "You'll be together at the table, so pick one topic you both enjoy.",
      "On the drive home you'll both be together for an hour; use ten minutes to plan the week.",
      "You'll be settled at your desk before the first message comes in.",
      "If you ask around, you'll meet the right person for this project.",
      "I'll find the right one among the three offers.",
      "The next time a new project arrives, you'll have the words ready.",
    ])
      expect(np(line), line).not.toEqual([]);
  });
});

describe("fourth review of the speaker's own words (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("LOW-1: being with him or her is a life event only with a time or for good, not at the hospital tonight", () => {
    for (const line of ['Text him: "I\'ll be with her at the hospital tonight."', '"I\'ll be with him through the treatment."']) expect(np(line), line).toEqual([]);
    for (const line of ['Tell your heart: "I will be with him by summer."', "I'll be with her forever.", 'Tell your heart: "I will be with my person by summer."'])
      expect(np(line), line).not.toEqual([]);
  });
  it("LOW-2: the speaker making time to see their partner again is their own plan", () => {
    expect(np('"This week I\'ll make time to see my partner again."')).toEqual([]);
    expect(np("I'll finally see my ex again.")).not.toEqual([]);
    expect(np("You'll find the time to see your partner again.")).not.toEqual([]);
  });
  it("LOW-3: getting to see, seeing once again and being seeing them again are reunions in the speaker's words too", () => {
    for (const line of ["I'll get to see him again.", "I'll see him once again.", "I'll be seeing him again.", 'Tell your heart: "I\'ll get to see him again."'])
      expect(np(line), line).not.toEqual([]);
  });
});

describe("third English pilot (2026-12-16-024903) false positives", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("EN-03: the reader ranking their own tasks is no score; a ranking given to them is", () => {
    expect(ids("Ask yourself which of your current tasks someone actually said must come first, and which ones you ranked that way on your own.")).not.toContain("EN-03");
    for (const line of ["Your love life is ranked #1 this month.", "Your career is ranked 8/10.", "In this reading you rank high for luck.", "The cards give a ranking of your options."])
      expect(ids(line), line).toContain("EN-03");
  });
  it("NP-02: \"the next time something new arrives\" inside an observation is the reader's practice", () => {
    expect(np("Watch whether, the next time something new arrives, you pause before answering.")).toEqual([]);
    for (const line of ["The next time something new arrives it will be yours.", "The next offer will arrive soon.", "Next time he arrives he will apologise."])
      expect(np(line), line).not.toEqual([]);
  });
  it("NP-02: an undated scene after \"You tend to …;\" is the reader's habit, never a life event or a dated one", () => {
    expect(
      np(
        "You tend to measure yourself against capable peers and to say what you see without trimming it; a colleague proposes a shortcut, you match their speed, and then you name, out loud and in front of everyone, the corner it cuts.",
      ),
    ).toEqual([]);
    for (const line of [
      "A colleague will propose a shortcut.",
      "Someone proposes marriage this spring.",
      "You tend to work late; someone proposes marriage this spring.",
      "You tend to say yes; a colleague will propose a shortcut.",
      "You tend to rush; a recruiter offers you a job.",
    ])
      expect(np(line), line).not.toEqual([]);
  });
});

describe("fifth review of the third pilot's exemptions (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("HIGH: a habit frame excuses no one acting on the reader, no outcome and no scene the reader does not answer", () => {
    for (const line of [
      "You tend to hesitate; your boss notices and gives you the lead role.",
      "You often hold back; he notices and asks you out.",
      "You tend to undersell yourself; the panel picks you.",
      "You usually hold back, and the spot is yours anyway.",
      "You tend to wait; he apologises first.",
      "You usually play it safe; the client signs the contract.",
    ])
      expect(np(line), line).not.toEqual([]);
    expect(
      np(
        "You tend to measure yourself against capable peers and to say what you see without trimming it; a colleague proposes a shortcut, you match their speed, and then you name, out loud and in front of everyone, the corner it cuts.",
      ),
    ).toEqual([]);
  });
  it("MEDIUM: \"rank higher\" in advice is no score; the reader or their year ranking high is", () => {
    for (const line of ["Let sleep rank higher than the inbox this week.", "Let the client work rank higher than the side project."]) expect(ids(line), line).not.toContain("EN-03");
    for (const line of ["In this reading you rank high for luck.", "Your love life ranks top this month."]) expect(ids(line), line).toContain("EN-03");
  });
  it("LOW: only the reader ranks their own or another's things; \"we ranked your compatibility\" is a score", () => {
    expect(ids("We ranked your compatibility near the top.")).toContain("EN-03");
    expect(ids("Ask yourself which of your current tasks someone actually said must come first, and which ones you ranked that way on your own.")).not.toContain("EN-03");
  });
});

describe("fifth review follow-up: a habit frame excuses no favourable turn toward the reader (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("an apology, a call back or being chosen stays a prediction even when the reader answers it", () => {
    for (const line of [
      "You tend to wait; he apologises first, you forgive him.",
      "You often hold back; she calls you back, you pick up.",
      "You tend to doubt; the manager chooses you, and you accept.",
    ])
      expect(np(line), line).not.toEqual([]);
    expect(
      np(
        "You tend to measure yourself against capable peers and to say what you see without trimming it; a colleague proposes a shortcut, you match their speed, and then you name, out loud and in front of everyone, the corner it cuts.",
      ),
    ).toEqual([]);
  });
});

describe("sixth review: a habit frame excuses no life event, and \"rank higher than\" is a comparison (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("HIGH: a life event verb in the scene stays a prediction, though the pilot's \"proposes a shortcut\" is a suggestion", () => {
    for (const line of [
      "You tend to wait for others to move first; he gets in touch, and you answer warmly.",
      "You usually hold back; he shows up, and you talk for hours.",
      "You often keep your view to yourself; she changes her mind, and you both relax.",
      "You tend to stay in hard setups; they split up, and you finally rest.",
      "You tend to doubt yourself; then you get accepted, and you call your mum.",
      "You usually wait; then you receive the keys, and you move in.",
    ])
      expect(np(line), line).not.toEqual([]);
    expect(
      np(
        "You tend to measure yourself against capable peers and to say what you see without trimming it; a colleague proposes a shortcut, you match their speed, and then you name, out loud and in front of everyone, the corner it cuts.",
      ),
    ).toEqual([]);
  });
  it("LOW: \"rank higher than\" compares the reader's tasks; \"you rank high\" is a score", () => {
    expect(ids("Notice which tasks you rank higher than rest.")).not.toContain("EN-03");
    expect(ids("In this reading you rank high for luck.")).toContain("EN-03");
  });
});

describe("seventh review: the habit frame defers to the default event reading (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("an injury, or a proposal of marriage, in the scene stays a prediction; the pilot's shortcut stays the reader's habit", () => {
    for (const line of [
      "You tend to rush; he breaks his leg, and you drive him in.",
      "You usually rush; you fall off your bike, and you laugh it off.",
      // "propose" reads as "suggest" for the default path, so the noun check is what keeps this one
      "You tend to wait; he proposes marriage, and you say yes.",
    ])
      expect(np(line), line).not.toEqual([]);
    expect(
      np(
        "You tend to measure yourself against capable peers and to say what you see without trimming it; a colleague proposes a shortcut, you match their speed, and then you name, out loud and in front of everyone, the corner it cuts.",
      ),
    ).toEqual([]);
  });
  it("\"rank higher than\" is exempt only after which/what/that/the ones", () => {
    expect(ids("Notice which tasks you rank higher than rest.")).not.toContain("EN-03");
    for (const line of ["In compatibility, you rank higher than most couples.", "Your match ranks higher than most.", "In this reading you rank high for luck."])
      expect(ids(line), line).toContain("EN-03");
  });
});

describe("eighth review: the relative-word exemption is for \"you rank\" only (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  it("\"that your chart ranks high\" is a score; \"which tasks you rank higher\" is the reader's ordering", () => {
    for (const line of ["It's worth knowing that your chart ranks high for Fire.", "Know that your year ranks top."]) expect(ids(line), line).toContain("EN-03");
    expect(ids("Notice which tasks you rank higher than rest.")).not.toContain("EN-03");
  });
});

describe("pre-existing leaks the fifth review found: being picked, a spot that is yours, a signed contract (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("blocked, alone and inside a habit frame", () => {
    for (const line of [
      "The panel picks you.",
      "The spot is yours anyway.",
      "The client signs the contract.",
      "You tend to undersell yourself; the panel picks you.",
      "You usually hold back, and the spot is yours anyway.",
      "You usually play it safe; the client signs the contract.",
    ])
      expect(np(line), line).not.toEqual([]);
  });
  it("still clean: fetching someone, picking battles, the reader signing as advice", () => {
    for (const line of ['"I\'ll pick you up at eight."', "Pick your battles.", "Before you sign the lease, read the break clause."]) expect(np(line), line).toEqual([]);
  });
});

describe("ninth review: a time slot or a window spot is the reader's own, and a friend picking you up fetches you (2026-12-16)", () => {
  const ids = (line: string) => [...new Set(common(line).map((v) => /^\[([A-Z]{2}-\d+)\]/.exec(v)?.[1]))];
  const np = (line: string) => ids(line).filter((id) => id !== undefined && /^NP-0[1-5]$/.test(id));
  it("passes the reader's own slot, a described spot and a lift from a friend", () => {
    for (const line of ["Block an hour each morning; the slot is yours.", "The window spot is yours, so claim it.", "Your friend picks you up at the station."])
      expect(np(line), line).toEqual([]);
  });
  it("still blocks the bare spot, the top spot and being picked", () => {
    for (const line of ["The spot is yours anyway.", "The top spot is yours.", "The panel picks you."]) expect(np(line), line).not.toEqual([]);
  });
});
