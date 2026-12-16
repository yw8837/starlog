import type { GuideArticle } from "../guideMeta";
import { BIRTH_CARD_2027, BIRTH_CARD_EXAMPLE, MAJOR_NAMES_EN, PAIR_CARDS } from "./computed";

/**
 * English guide, batch 1, tarot (articles 1-6). Written fresh for an international reader, not translated from the Korean
 * pages. Every picture claim follows the card's facts in content/kb/i18n/en (the 1909 Rider-Waite-Smith scans) and avoids
 * the misdescriptions listed there; Waite is quoted from content/kb/sources/pkt.json (public domain). Numbers come from
 * ./computed.ts, which guideArticlesEn.test.ts recomputes with lib/birthCard.ts.
 *
 * Tool links are inline [text](/en/<path>) links to the English pages (/en/now, /en/birth-card), which EnGuideText renders
 * through hrefIn("en") so the English host can drop the prefix.
 */

/** English pages are linked as /en/<path>; app/(intl)/en/guide/EnGuideText.tsx renders them through hrefIn("en"). */
const EN = "/en";
const WIKISOURCE = "https://en.wikisource.org/wiki/The_Pictorial_Key_to_the_Tarot";
const DATE = "2026-12-15";

const cardLabel = (n: number) => `${n} ${MAJOR_NAMES_EN[n]}`;
const days2027 = (n: number) => BIRTH_CARD_2027.find(([card]) => card === n)?.[1] ?? 0;

// ---- 1. Tarot birth card calculator ----

const BIRTH_CARD_CALCULATOR: GuideArticle = {
  slug: "tarot-birth-card-calculator",
  title: "Tarot Birth Card Calculator: How the Math Works",
  category: "tarot",
  description: "Add the digits of your birth date, fold the total down to 22 or less, and you get one of 22 major arcana. See the rule and all 365 days of 2027.",
  published: DATE,
  updated: DATE,
  summary:
    "A tarot birth card comes from simple arithmetic: add every digit of your birth date, keep adding the digits of the total while it is over 22, and read 22 as 0, The Fool. A fictional birthday of May 15, 1990 adds up to 30, then 3, The Empress. Run over every day of 2027, the rule gives 19 different cards, and The Fool and The World come up most often, 36 days each.",
  keyPoints: [
    "Add all eight digits of the date, then fold any total over 22 by adding its digits again.",
    "In 2027 no date lands on The Magician, The High Priestess or The Hanged Man.",
    "Cards 1 and 2 still reach people as pair cards of 10, 11 and 20.",
  ],
  madeHow: {
    short: "Drafted with AI tools; every count recomputed with the app's birth card rule",
    long: "This article was drafted with AI tools. The worked example, the 2027 day counts and the pair-card table were computed with the same birth card rule the app runs, and an automated test recomputes them and fails if the article's numbers ever differ.",
  },
  related: ["tarot-birth-card-meanings", "how-to-read-a-tarot-card", "yes-or-no-tarot-one-card"],
  sections: [
    {
      heading: "The rule, one step at a time",
      body: "A birth card calculator does nothing mysterious. It takes the date you were born, written as numbers, and turns it into a number between 0 and 21, the range of the 22 major arcana. Starlog uses one fixed version of the rule, so the same date always gives the same card.",
      blocks: [
        {
          kind: "steps",
          items: [
            { title: "Write the date as eight digits", text: "Year, month and day, with a zero in front of single-digit months and days. A fictional birthday of May 15, 1990 becomes 1 9 9 0 0 5 1 5." },
            { title: "Add every digit", text: "1 + 9 + 9 + 0 + 0 + 5 + 1 + 5 = 30. The order does not matter, and the zeros add nothing, but writing them keeps you from skipping a digit." },
            { title: "Fold anything over 22", text: "30 is over 22, so add its digits again: 3 + 0 = 3. If the total had been 22 or less, you would stop at once." },
            { title: "Read 22 as 0", text: "A total of exactly 22 becomes 0, The Fool, so every number from 0 to 21 has a card. The fictional birthday above lands on 3, The Empress." },
          ],
        },
        {
          kind: "p",
          text: "That is the whole calculation. You can check it with a pencil in under a minute, and you should get the same answer as any calculator that uses this version of the rule. Other books and sites sometimes fold totals down further, to a single digit, or treat 22 differently, which is why two calculators can disagree on the same date. Neither one is broken; they are using different rules.",
        },
      ],
    },
    {
      heading: "Why some cards are common and others rare",
      body: "Dates are not spread evenly across the totals. Every year in the 1900s and 2000s adds a fixed amount before the month and day come in, so the totals bunch up in a narrow band and some cards are reached far more often than others.",
      blocks: [
        {
          kind: "p",
          text: "Take 2027. Its digits add up to 11. The month and day can add as little as 2 (January 1, written 0101) and as much as 20 (September 29, written 0929), so every total in 2027 sits between 13 and 31. Totals from 13 to 21 are used as they are. A total of 22 becomes The Fool. Totals from 23 to 29 fold back down to 5 through 11, 30 gives 3 and 31 gives 4.",
        },
        {
          kind: "p",
          text: "A total of 1, 2 or 12 cannot happen in 2027 at all, and that is why The Magician, The High Priestess and The Hanged Man get no days. For any date from 1900 on, the digits add up to at least 4, and 10, 11, 19 and 20 are kept as they are, so cards 1 and 2 never come straight out of the sum in any year.",
        },
        { kind: "callout", tone: "note", title: "Rare does not mean special", text: "A card that few dates reach is not more powerful or luckier. It only means the arithmetic of the calendar lands on it less often." },
      ],
    },
    {
      heading: "Every day of 2027, counted",
      body: "To see the spread for a whole year, we ran the app's rule over all 365 days of 2027 and counted how many dates land on each card. The chart and the table show the same numbers.",
      blocks: [
        {
          kind: "chart",
          chart: "bar",
          caption: "Birth cards for the 365 days of 2027",
          unit: "days",
          rows: MAJOR_NAMES_EN.map((_, n) => ({ label: cardLabel(n), value: days2027(n) })),
        },
        {
          kind: "table",
          caption: "Days of 2027 on each major arcana card",
          head: ["Card", "Days in 2027"],
          rows: MAJOR_NAMES_EN.map((_, n) => [cardLabel(n), String(days2027(n))]),
        },
        {
          kind: "p",
          text: `The Fool and The World share the top spot with ${days2027(0)} days each, followed by Judgement with ${days2027(20)}. At the other end, The Emperor gets ${days2027(4)} day, The Empress ${days2027(3)} and Death ${days2027(13)}. A child born in 2027 is far more likely to have The World than The Emperor as a birth card, and that says something about how 2027 is written in digits. It says nothing about the children.`,
        },
      ],
    },
    {
      heading: "Pair cards: how the missing cards come back",
      body: "Because a few cards can never be reached directly, the birth card tradition gives the higher cards a pair. For any card from 10 to 21, add its two digits once and you get a second card that sits alongside the first.",
      blocks: [
        {
          kind: "table",
          caption: "Pair cards for 10 to 21 (add the two digits once)",
          head: ["Your card", "Pair card"],
          rows: PAIR_CARDS.map(([card, pair]) => [cardLabel(card), cardLabel(pair)]),
        },
        {
          kind: "p",
          text: "This is how The Magician and The High Priestess become someone's card after all. Wheel of Fortune pairs with The Magician, and Justice and Judgement both pair with The High Priestess. The Sun pairs with Wheel of Fortune, whose own pair is The Magician, but the app adds the digits only once, so a page shows one rule and at most one pair card. Cards 0 to 9 have no pair.",
        },
      ],
    },
    {
      heading: "Common mistakes when you work it out by hand",
      body: "Most disagreements between a hand calculation and a calculator come from a handful of slips, and each one is easy to catch once you know it.",
      blocks: [
        {
          kind: "list",
          items: [
            "Dropping the zero in a month or day. May is 05, not 5, but since zero adds nothing the total stays the same; the real risk is losing track of digits, so write all eight.",
            "Using a lunar birthday. The rule adds the solar (Gregorian) date. If your family records a lunar birthday, convert it to the solar date before you enter it.",
            "Using the date in another time zone. Use the date on the calendar where you were born, the one on your birth record.",
            "Folding too far. Stop as soon as the total is 22 or less; 19 stays 19, it does not become 10.",
          ],
        },
        {
          kind: "p",
          text: "If you get a different card from a site that uses another method, check which rule it states before deciding which answer to keep. A rule that is written down and repeatable is more useful than a card that feels right on one site and changes on the next.",
        },
      ],
    },
    {
      heading: "Find your own card",
      body: `The free [tarot birth card calculator](${EN}/birth-card) runs this exact rule. You enter your solar (Gregorian) birth date, and it shows your card, three short lines about the kind of person the card describes, and your pair card if you have one.`,
      blocks: [
        {
          kind: "p",
          text: "The date is used on your screen to find the card and is not sent anywhere or stored. The page address carries only the card's name, so sharing your result does not share your birthday. A birth card is a playful mirror built from the digits of a date. Treat what it says as a question to try on, and leave anything that does not fit.",
        },
      ],
    },
  ],
};

// ---- 2. Birth card meanings ----

/** Card number, what the 1909 picture shows (content/kb/i18n/en facts), and the app's question for that birth card (content/i18n/en/birthCards.json "asks"). */
const MEANING_ROWS: ReadonlyArray<readonly [number, string, string]> = [
  [0, "A young traveler stands at the edge of a cliff with his head tilted back toward the sky, a white rose in one hand and a small white dog leaping at the lower right.", "Is there a first step you've been putting off lately?"],
  [1, "One hand raises a white wand while the other points at the ground; a cup, a pentacle, a sword and a wand lie on the table, and a sideways figure eight floats overhead.", "What talent do you have that you haven't used yet?"],
  [2, "She sits between a black pillar marked B on the left and a white pillar marked J on the right, with a scroll reading TORA half hidden in her lap and a crescent moon at her feet.", "Is there something you know but haven't said yet?"],
  [3, "She leans back on red cushions, a crown of white stars on her head and a heart-shaped shield with the Venus sign at the lower left, while ripe wheat grows in front of her.", "Do you look after yourself as much as you look after others?"],
  [4, "He sits on a stone throne carved with ram's heads, holding an ankh-shaped scepter and a golden orb, with bare orange mountains behind him.", "How far does your responsibility reach right now?"],
  [5, "He wears a triple crown and raises two fingers in blessing; two crossed keys lie on the rug at his feet, and two kneeling figures face him.", "Have you asked someone who's been through this before?"],
  [6, "An angel with red wings spreads its arms above a naked woman on the left and a naked man on the right, who stand apart; a snake winds around the tree behind her.", "Does what you're choosing match what you care about?"],
  [7, "A crowned figure stands in a stone chariot under a starry canopy, a long wand in the right hand and nothing to steer with, while a black sphinx and a white sphinx sit in front.", "While you're racing, are you looking after your body and mind?"],
  [8, "A woman in white holds the red lion's jaws in both hands with a calm, bowed face, a sideways figure eight above her and a vine of flowers running from her waist to its mane.", "Have you set your own feelings aside just to hold things in?"],
  [9, "An old man in a gray hooded cloak stands alone on a snowy peak, holding a lantern up at head height with a star shape inside it, his eyes turned down.", "Has your time sorting things out alone turned into isolation?"],
  [10, "A large orange wheel lettered T, A, R, O fills the center, a blue sphinx with a sword sits on top, a yellow snake goes down the left, and a man, an eagle, a bull and a lion read open books in the corners.", "Is there a choice you've put off and left to luck?"],
  [11, "A crowned figure sits between two gray pillars, a double-edged sword held straight up in the right hand and scales hanging from the left, looking straight ahead.", "While sorting right from wrong, did you overlook a feeling along the way?"],
  [12, "A man hangs upside down by one foot from a living T-shaped tree, the free leg crossed behind the other like a 4, with a yellow halo around a calm face.", "Has a long wait left something undecided?"],
  [13, "A skeleton in black armor rides a white horse and carries a black banner with a white rose; a king lies fallen and a bishop stands with joined hands.", "Is there something already over that you're still holding on to?"],
  [14, "An angel with reddish wings pours water from one gold cup into another, the right foot in the water and the left on a rock, with yellow irises at the right.", "Has fitting in with everyone blurred where you stand?"],
  [15, "A horned figure with bat wings crouches on a black pedestal, and a naked man and woman are linked to it by chains whose loops hang loose around their necks.", "Is there a habit you know about but haven't been able to quit?"],
  [16, "Lightning strikes the top of a gray tower on a rocky peak, its gold crown knocked off, flames at the windows and two people falling headfirst.", "Are you getting by on painting over the cracks?"],
  [17, "A naked woman kneels with her left knee on the ground and her right foot on the pool, pouring one jug into the water and one onto the land under a large eight-pointed star and seven smaller ones.", "Is there a small step you've put off while only hoping?"],
  [18, "A dog on the left and a wolf on the right howl at a moon holding a face with closed eyes; a crayfish crawls out of the pool and a path winds between two towers.", "Are you treating a guess as if it were fact?"],
  [19, "A naked child rides a white horse with no saddle, arms spread wide beside a large orange-red banner, with four sunflowers above a gray stone wall.", "While you were looking at the bright side, did you skip a check or two?"],
  [20, "An angel in the clouds blows a gold trumpet hung with a red-cross banner while six gray figures rise from open coffins floating on water.", "Could you be judging yourself too harshly?"],
  [21, "A woman wrapped in a purple cloth floats inside a large green wreath tied with red ribbons, holding a white wand in each hand, with a man, an eagle, a bull and a lion in the corners.", "Now that you've arrived, are you hesitating over the next step?"],
];

const meaningTable = (from: number, to: number, caption: string) => ({
  kind: "table" as const,
  caption,
  head: ["Card", "What the 1909 picture shows", "The app's question for you"],
  rows: MEANING_ROWS.filter(([n]) => n >= from && n <= to).map(([n, picture, asks]) => [cardLabel(n), picture, asks]),
});

const BIRTH_CARD_MEANINGS: GuideArticle = {
  slug: "tarot-birth-card-meanings",
  title: "Tarot Birth Card Meanings for All 22 Major Arcana",
  category: "tarot",
  description: "What each of the 22 major arcana means as a birth card, read from the 1909 Rider-Waite-Smith pictures, with the one question each card puts to you.",
  published: DATE,
  updated: DATE,
  summary:
    "Your tarot birth card is one of the 22 major arcana, found by adding the digits of your birth date. Each meaning here starts from what is drawn on the 1909 Rider-Waite-Smith card and ends in one question for you. It describes a leaning you might recognize and leaves room for everything else about you.",
  keyPoints: [
    "Read the picture first: every meaning here starts from a detail that is really on the card.",
    "Each card comes with a question, because a birth card works better as a prompt than a label.",
    "Pair cards add a second picture for anyone whose card is 10 or higher.",
  ],
  madeHow: {
    short: "Drafted with AI tools; picture notes follow the app's card knowledge base, scanned for known misdescriptions",
    long: "This article was drafted with AI tools. Each picture note follows Starlog's card knowledge base, written from the 1909 Rider-Waite-Smith scans, and an automated test scans every row for the misdescriptions recorded for that card. The questions are the app's own birth card lines, and the test checks they match the app word for word.",
  },
  related: ["tarot-birth-card-calculator", "how-to-read-a-tarot-card", "the-tower-tarot-card-meaning", "reversed-tarot-cards"],
  sections: [
    {
      heading: "How to read a birth card meaning",
      body: "A birth card is the major arcana card your birth date adds up to; our calculator guide covers the arithmetic. This page is about each card once you have it.",
      blocks: [
        {
          kind: "p",
          text: "Every card below starts with the picture Pamela Colman Smith drew in 1909, since most modern meanings grew out of those images. Popular descriptions sometimes add things that are not drawn, such as a crystal ball on The Magician's table or a blindfold on Justice; we leave those out. Next to each picture is the question the app asks people with that birth card, because a question leaves room for you.",
        },
      ],
    },
    {
      heading: "Cards 0 to 7: setting out",
      body: "The first eight cards are often read as setting out: picking up tools, learning from others, making a first big choice.",
      blocks: [
        meaningTable(0, 7, "Birth cards 0 to 7"),
        {
          kind: "p",
          text: "The Fool is about to take a step and is not falling; the cliff is there, but so is the open sky. The Magician has all four suit objects on the table at once, which is why the card is read as starting with what you already have. The Empress and The Emperor make a pair: growing things and comfort on one side, stone and bare mountains on the other.",
        },
      ],
    },
    {
      heading: "Cards 8 to 14: turning inward",
      body: "The middle cards slow down, often to a single figure holding, waiting, weighing or pouring.",
      blocks: [
        meaningTable(8, 14, "Birth cards 8 to 14"),
        {
          kind: "p",
          text: "Strength shows why the picture matters: the woman is not wrestling the lion, and the lion lifts its head into her hands, so the card is about gentle firmness. Death shows a rider moving past people of every rank; as a birth card it describes someone who can close a chapter cleanly, nothing about the end of a life.",
        },
      ],
    },
    {
      heading: "Cards 15 to 21: shaking things up and coming through",
      body: "The last seven cards hold the deck's most dramatic images and end on its most complete one.",
      blocks: [
        meaningTable(15, 21, "Birth cards 15 to 21"),
        {
          kind: "p",
          text: "The chains on The Devil hang loose, which is why the card is often read as a habit that holds you mostly because you stay. The Tower is followed directly by The Star: a shock, then a slow refilling.",
        },
      ],
    },
    {
      heading: "Pair cards, and the cards no date reaches",
      body: "If your birth card is 10 or higher, you also have a pair card: add your card's two digits once. Wheel of Fortune (10) pairs with The Magician (1), The Tower (16) with The Chariot (7), The World (21) with The Empress (3).",
      blocks: [
        {
          kind: "p",
          text: "The Magician and The High Priestess are never reached straight from a date's digits, so they only appear as pair cards: The Magician for Wheel of Fortune, The High Priestess for Justice and Judgement.",
        },
      ],
    },
    {
      heading: "Using your birth card well",
      body: `Eight digits cannot describe a whole person, so read your card as one angle among many. You can find yours with the free [tarot birth card calculator](${EN}/birth-card), which shows your card, its three short lines and your pair card.`,
      blocks: [
        {
          kind: "p",
          text: "If a line fits, use it as a prompt for the week; if it does not, set it aside.",
        },
      ],
    },
  ],
};

// ---- 3. Yes or no tarot ----

const YES_NO_ROWS: ReadonlyArray<readonly [number, string, string]> = [
  [0, "Yes, if you start small", "A traveler mid-step at the cliff edge: go, but look where your feet land."],
  [1, "Yes, with what you have", "All four tools are already on the table."],
  [2, "Not yet", "She sits still between the pillars with the scroll half hidden; there is more to learn first."],
  [3, "Yes, if you can let it grow", "Ripe wheat and a forest: things that take a season."],
  [4, "Yes, if you set a clear plan", "A stone throne and a scepter: structure first."],
  [5, "Yes, after asking someone who knows", "Two figures kneel before a teacher."],
  [6, "Yes, if it fits your values", "The woman looks up at the angel; the choice is about what you care about."],
  [7, "Yes, if you keep your own direction", "No reins, yet the chariot holds steady by willpower."],
  [8, "Yes, gently", "A calm hand and no force."],
  [9, "Not yet", "A lone figure lighting the way a step at a time."],
  [10, "It depends on timing", "A wheel that keeps turning."],
  [11, "Yes, if it is fair to everyone involved", "A sword held upright and scales hanging level."],
  [12, "Not yet", "A man hanging still, seeing things upside down."],
  [13, "No to the old way, yes to closing it", "A rider moving through; something is finishing."],
  [14, "Yes, in moderation", "Water poured carefully from cup to cup."],
  [15, "No for now, look at what holds you", "Two figures chained, the loops loose."],
  [16, "No for now, check what is unstable", "Lightning at the top of a tower."],
  [17, "Yes, slowly", "Water poured back into the pool and the land."],
  [18, "Not yet, the picture is unclear", "A path between two towers under a dim moon."],
  [19, "Yes", "A child on a horse in full daylight, arms wide."],
  [20, "Yes, if you answer honestly", "A trumpet calling figures to rise."],
  [21, "Yes, and then decide what comes next", "A dancer inside a closed wreath."],
];

const YES_OR_NO: GuideArticle = {
  slug: "yes-or-no-tarot-one-card",
  title: "Yes or No Tarot: A Careful Way to Read One Card",
  category: "tarot",
  description: "One card can lean yes, not yet or no for now. How to word a yes-or-no question, read the picture, and keep the answer useful and open.",
  published: DATE,
  updated: DATE,
  summary:
    "A single tarot card can give a yes-or-no question a leaning: yes, not yet, or no for now. It works best when the question is about your own next step, since a card cannot speak for someone else's choices, and when you read the leaning from what is drawn on the card. Treat the answer as a nudge with a condition attached.",
  keyPoints: [
    "Ask about your own next step; one card cannot read another person's mind.",
    "Read three leanings, not two: yes, not yet, or no for now.",
    "Every yes comes with a condition from the picture.",
  ],
  madeHow: {
    short: "Drafted with AI tools; picture notes follow the app's card knowledge base, scanned for known misdescriptions",
    long: "This article was drafted with AI tools. The picture notes in the table follow Starlog's card knowledge base, written from the 1909 Rider-Waite-Smith scans, and an automated test scans each row for the misdescriptions recorded for that card.",
  },
  related: ["how-to-read-a-tarot-card", "reversed-tarot-cards", "the-tower-tarot-card-meaning"],
  sections: [
    {
      heading: "Can one tarot card answer yes or no?",
      body: "It can give a leaning, and that is often what people need when they ask. A tarot card is a picture, and a picture rarely says a flat yes or no. What it can do is show the shape of the situation: someone setting out, someone waiting, something shaking loose. From that shape you can read whether the moment leans toward going ahead, holding off, or rethinking.",
      blocks: [
        {
          kind: "p",
          text: "The careful version of a yes-or-no reading uses three answers. Yes, with a condition. Not yet, which means the picture shows waiting, learning or unclear ground. No for now, which means the picture shows something to fix or let go of before moving. Keeping a middle answer stops a reading from forcing every situation into a coin toss.",
        },
      ],
    },
    {
      heading: "Word the question so a card can help",
      body: "The question matters more than the card. A clear question about your own action gives the picture something to attach to. A vague question, or one about someone else's private feelings, leaves you guessing.",
      blocks: [
        {
          kind: "steps",
          items: [
            { title: "Make it about you", text: "Instead of asking whether someone misses you, ask whether it is a good idea for you to reach out this week." },
            { title: "Give it a time frame", text: "\"This month\" or \"before the deadline\" keeps the answer tied to a decision you can actually make." },
            { title: "Ask one thing", text: "\"Should I take the job and move?\" is two questions. Split it and draw for each." },
            { title: "Write it down before you draw", text: "It keeps you from bending the question afterward to fit the card." },
          ],
        },
      ],
    },
    {
      heading: "How each major arcana card leans",
      body: "The table gives one reading of each major arcana card as a yes-or-no leaning, with the detail in the picture it comes from. Use it as a starting point. Your question and what you notice in the card come first.",
      blocks: [
        {
          kind: "table",
          caption: "Major arcana as yes, not yet or no for now",
          head: ["Card", "Leans", "From the picture"],
          rows: YES_NO_ROWS.map(([n, lean, why]) => [cardLabel(n), lean, why]),
        },
        {
          kind: "p",
          text: "Notice how few of these are a bare yes or no. The Sun comes closest to an open yes; The Tower and The Devil lean toward stopping to look at something first. Most cards add a condition, and the condition is the useful part: start small, ask someone, keep it fair, go slowly.",
        },
      ],
    },
    {
      heading: "What about reversed cards?",
      body: "If you read reversals, a reversed card usually softens or delays the upright leaning rather than flipping it. An upright yes becomes \"yes, but something is in the way\"; an upright not yet becomes \"the waiting is nearly over\" or \"the waiting has gone on too long\".",
      blocks: [
        {
          kind: "p",
          text: "Turning every reversal into a no throws away information. A reversed Sun still shows a bright scene, and Waite himself gave its reversed meaning as the same in a lesser sense. Our guide to reversed cards goes through the different ways a reversal can be read.",
        },
      ],
    },
    {
      heading: "Questions one card should not answer",
      body: "Some questions are too important, or too private to someone else, for a single card. A careful reader sets them aside, because any leaning could be taken as fact.",
      blocks: [
        {
          kind: "list",
          items: [
            "Health, pregnancy, accidents or how long someone lives: talk to a medical professional.",
            "Money decisions such as investments, loans or large purchases: talk to a qualified adviser.",
            "Legal matters: a lawyer, not a card.",
            "Whether another person loves you, is lying, or is going to come back: a card cannot see inside someone else, and the honest move is to ask them or to look at what they do.",
          ],
        },
      ],
    },
    {
      heading: "A worked example",
      body: "A fictional reader asks: \"Is it a good idea to ask my manager for a different project this month?\" They draw Strength, upright.",
      blocks: [
        {
          kind: "p",
          text: "The picture shows a woman holding a lion's jaws with both hands, calm, her head bowed toward it. The lion lifts its head into her hands. Read as a leaning, that is a yes with a condition: ask, but ask gently and steadily, without pushing. A practical next step would be to name one reason the change helps the team as well as you, and to bring it up in a regular meeting rather than in a tense moment.",
        },
        {
          kind: "p",
          text: `If the same reader had drawn The Hermit, the leaning would be not yet: the picture is of someone lighting the next step alone, so the first move might be to work out what kind of project they actually want. You can try this yourself with the free [one card for right now](${EN}/now) draw, which reads one line from the card's picture for the question you have in mind.`,
        },
      ],
    },
  ],
};

// ---- 4. How to read a tarot card ----

const HOW_TO_READ: GuideArticle = {
  slug: "how-to-read-a-tarot-card",
  title: "How to Read a Tarot Card: Four Steps for Beginners",
  category: "tarot",
  description: "Four steps to read any tarot card without memorizing a book: look at the picture, name the question, link one detail to your life, pick one small step.",
  published: DATE,
  updated: DATE,
  summary:
    "You can read a tarot card in four steps: look at what is actually drawn, name your question and the card's position, connect one detail of the picture to your situation, and turn it into one small step you can take. Memorized keywords help later, but the picture is where every meaning starts, and it is in front of you every time.",
  keyPoints: [
    "Describe the picture out loud before you reach for a meaning.",
    "Connect a single detail to your question.",
    "Finish with a small, concrete step.",
  ],
  madeHow: {
    short: "Drafted with AI tools; picture notes follow the app's card knowledge base, scanned for known misdescriptions",
    long: "This article was drafted with AI tools. Picture details follow Starlog's card knowledge base, written from the 1909 Rider-Waite-Smith scans, and the quotation is from Waite's The Pictorial Key to the Tarot (1910), which is free on Wikisource for readers to compare. An automated test scans the article for the misdescriptions recorded for the cards it names.",
  },
  related: ["yes-or-no-tarot-one-card", "reversed-tarot-cards", "the-tower-tarot-card-meaning", "tarot-birth-card-meanings"],
  sections: [
    {
      heading: "Start with the picture, not the book",
      body: "Most beginners open a deck, draw a card and immediately look up its meaning. That works, but it skips the part that makes a reading yours. Before any keyword, spend a minute describing the card as if to someone who cannot see it.",
      blocks: [
        {
          kind: "p",
          text: "Who is in the picture? What are they holding, and which way are they facing? Is it day or dark, open land or a closed room? Arthur Edward Waite, who designed the 1909 deck with the artist Pamela Colman Smith, wrote his descriptions this way. Of The Magician he noted: \"In the Magician's right hand is a wand raised towards heaven, while the left hand is pointing to the earth.\" ([The Pictorial Key to the Tarot](" + WIKISOURCE + "), 1910). The meaning he went on to give grows out of that plain observation.",
        },
        {
          kind: "callout",
          tone: "tip",
          title: "Say it out loud",
          text: "Describing the picture in a full sentence slows you down enough to notice details you would otherwise skip, like the loose chains on The Devil or the bowed head of the woman in Strength.",
        },
      ],
    },
    {
      heading: "The four steps",
      body: "These steps work for a single card and for every card in a larger spread. Practice them on one card a day and they quickly become habit.",
      blocks: [
        {
          kind: "steps",
          items: [
            { title: "1. Look", text: "Describe what is drawn: figures, objects, direction, setting, color. Stick to what you can point at." },
            { title: "2. Name the question and the position", text: "Say your question again, and the role of this card in the spread, such as \"the situation now\" or \"what helps\". A card in a \"what to let go of\" position reads differently from the same card in \"what to keep\"." },
            { title: "3. Connect one detail", text: "Pick the one detail that catches you and ask how it resembles your situation. One clear link beats a list of every symbol on the card." },
            { title: "4. Choose one small step", text: "Turn the link into something you can do this week: a message to send, a question to ask, a thing to stop. If nothing comes, the step can be to wait and watch." },
          ],
        },
      ],
    },
    {
      heading: "A worked example with The Hermit",
      body: "A fictional reader asks, \"How should I approach choosing a new course of study?\" and draws The Hermit for \"the situation now\".",
      blocks: [
        {
          kind: "p",
          text: "Look: an old man in a gray hooded cloak stands alone on a snowy peak. He holds a lantern up at head height, and inside it is a star shape. His eyes are turned down, toward the ground just ahead. He leans on a staff.",
        },
        {
          kind: "p",
          text: "Name the position: this is the situation now, so the card describes where the reader stands rather than what to do. Connect one detail: the lantern lights only a short way ahead. The reader has been trying to plan four years of study at once and feels stuck. The picture suggests a smaller circle of light: decide only the next step. Choose one small step: spend an hour this week reading the course outlines of two programs, alone and without asking anyone's opinion yet.",
        },
        {
          kind: "p",
          text: "Notice that nothing in this reading predicts which course is right. The card helped the reader see how they were approaching the decision, and that is the kind of help a single card does well.",
        },
      ],
    },
    {
      heading: "Keywords, upright and reversed",
      body: "Keywords are shortcuts that people built from the pictures. They are useful once you know the images, and a good keyword list always points back to something drawn. The Star is linked with hope and recovery because the woman pours water back into the pool and onto the land.",
      blocks: [
        {
          kind: "p",
          text: "If you read reversed cards, the same four steps apply. Look at the picture the right way up, then ask how its energy might be turned inward, held back, fading or overdone. Our guide to reversed cards covers these ways of reading a reversal in more detail, and you can decide whether to use reversals at all.",
        },
      ],
    },
    {
      heading: "Mistakes that make readings harder",
      body: "A few habits make tarot feel confusing or frightening when it does not need to be.",
      blocks: [
        {
          kind: "list",
          items: [
            "Reading the card as a voice that commands you. The picture is something to hold up against your situation; you do the deciding.",
            "Taking a dramatic image literally. Death and The Tower describe change and disruption, not physical events.",
            "Adding details that are not drawn. Many online descriptions mention things the 1909 cards do not show, so check the card itself.",
            "Asking the same question again until you like the answer. Write down the first card and sit with it for a day.",
          ],
        },
      ],
    },
    {
      heading: "Practice with one card",
      body: `The quickest way to learn is to read one card a day with a real question. The free [one card for right now](${EN}/now) draw gives you a card and one line read from its picture, so you can compare your own four steps with another reading of the same card.`,
      blocks: [
        {
          kind: "p",
          text: "Keep a short note each time: the question, the card, the detail you picked and the step you chose. After a few weeks you know the pictures well, and the meanings in any book start to make sense as descriptions of what you have already seen.",
        },
      ],
    },
  ],
};

// ---- 5. Reversed cards ----

/** content/kb/i18n/en reversedGloss, as the knowledge base words them: card number, mode, gloss. */
export const REVERSED_ROWS: ReadonlyArray<readonly [number, string, string]> = [
  [8, "waning", "The strength and confidence that carried you through drop, and you doubt yourself."],
  [8, "internalized", "Instead of working with your feelings, you push them down inside."],
  [8, "excess", "The effort to endure and rule yourself goes too far, and you drive yourself hard."],
  [9, "excess", "Being alone goes too far, and you close off."],
  [9, "waning", "The time you spent withdrawn is coming to an end."],
  [9, "blocked", "The thinking is done, but you cannot come out."],
  [13, "blocked", "Holding on to what should end, and unable to cross over."],
  [13, "waning", "The ending is moving slowly, little by little."],
  [13, "internalized", "The outside stays the same, but the sorting out happens inside first."],
  [17, "waning", "Hope and energy fade, and it is hard to believe in yourself."],
  [17, "blocked", "The flow of recovery is blocked for a while and feels slow."],
  [17, "excess", "You pour everything out for others until your own pond dries up."],
];

const MODE_EN: Readonly<Record<string, string>> = { internalized: "Turned inward", blocked: "Held back", waning: "Fading", excess: "Overdone" };

const REVERSED: GuideArticle = {
  slug: "reversed-tarot-cards",
  title: "Reversed Tarot Cards: Do They Mean Something Bad?",
  category: "tarot",
  description: "A reversed tarot card is not a bad omen. Four ways to read a reversal, what Waite wrote about reversed meanings, and examples from Strength to The Star.",
  published: DATE,
  updated: DATE,
  summary:
    "A reversed tarot card does not mean something bad. It usually shows the same energy as the upright card, but turned inward, held back, fading, or overdone. Waite listed a reversed meaning for every card in 1910, and for some cards he simply called it the same in a lesser degree, so reading a reversal as the opposite of the upright card is only one habit among several.",
  keyPoints: [
    "A reversal shifts the upright meaning; it rarely flips it.",
    "Four common shifts: turned inward, held back, fading, overdone.",
    "Using reversals is optional, and either choice is a valid way to read.",
  ],
  madeHow: {
    short: "Drafted with AI tools; reversed readings match the app's card knowledge base word for word",
    long: "This article was drafted with AI tools. The reversed readings in the table are quoted from Starlog's English card knowledge base, and an automated test checks they match it word for word. Waite's words are from The Pictorial Key to the Tarot (1910), which is free on Wikisource for readers to compare.",
  },
  related: ["how-to-read-a-tarot-card", "the-tower-tarot-card-meaning", "yes-or-no-tarot-one-card"],
  sections: [
    {
      heading: "What a reversed card is",
      body: "A card is reversed when it comes out of the deck upside down from where you sit. Since the cards are shuffled, roughly any card can land either way, and many readers treat the direction as part of the message.",
      blocks: [
        {
          kind: "p",
          text: "The fear around reversals mostly comes from treating them as the opposite of the upright meaning: if The Sun is joy, a reversed Sun must be misery. In practice few experienced readers work that way. A reversed card still shows the same picture. It is the same person, the same lantern, the same lion, only seen from an angle that asks what is getting in the way.",
        },
      ],
    },
    {
      heading: "What Waite wrote about reversals",
      body: "Arthur Edward Waite's The Pictorial Key to the Tarot (1910), the companion book to the Rider-Waite-Smith deck, gives a reversed meaning for every card. Several of them are not opposites at all.",
      blocks: [
        {
          kind: "p",
          text: "For The Sun reversed he wrote simply: \"The same in a lesser sense.\" For The Tower reversed: \"According to one account, the same in a lesser degree\". For The Hermit reversed he listed concealment, disguise and fear, which reads more like the upright card's solitude pushed too far than like its opposite. You can read his lists in full on [Wikisource](" + WIKISOURCE + ").",
        },
        {
          kind: "p",
          text: "Waite's own meanings come from an older fortune-telling tradition and include words that sound harsh today. Modern readers tend to keep his idea that a reversal changes the strength or direction of a card, and leave the gloomier word lists aside.",
        },
      ],
    },
    {
      heading: "Four ways to read a reversal",
      body: "Starlog's card knowledge base describes reversals in four ways. Each card uses the three that fit its picture best, and you can test them against your question one at a time.",
      blocks: [
        {
          kind: "steps",
          items: [
            { title: "Turned inward", text: "The energy is there but stays inside. A reversed Death can mean the outside looks unchanged while the real ending happens privately." },
            { title: "Held back", text: "Something blocks the energy from moving. The change is ready, but you are not letting it through yet." },
            { title: "Fading", text: "The energy of the card is winding down, for better or worse. A difficult phase may be ending, or a strength may be running low." },
            { title: "Overdone", text: "Too much of a good thing. Solitude becomes isolation, patience becomes driving yourself too hard." },
          ],
        },
      ],
    },
    {
      heading: "Four cards, three reversals each",
      body: "Here is how those four ways apply to four well-known cards, in the knowledge base's own words. Reading the three side by side shows how much room a reversal leaves; your question tells you which one fits.",
      blocks: [
        {
          kind: "table",
          caption: "Reversed readings from Starlog's card knowledge base",
          head: ["Card", "Way", "Reversed reading"],
          rows: REVERSED_ROWS.map(([n, mode, gloss]) => [cardLabel(n), MODE_EN[mode] ?? mode, gloss]),
        },
        {
          kind: "p",
          text: "None of these readings is a disaster. A reversed Star is about hope running low or being given away too freely, which is something you can notice and look after. A reversed Death that is held back is a prompt to ask what you are clinging to, and it carries no warning about anyone's life.",
        },
      ],
    },
    {
      heading: "Should you use reversals at all?",
      body: "Some readers never read reversals. They turn every card upright and read its meaning from the picture and its position in the spread. Others find that reversals add useful nuance. Both are long-standing ways to read.",
      blocks: [
        {
          kind: "p",
          text: "If you are just starting, reading only upright cards lets you learn the 78 pictures first. Once you know them, adding reversals gives each card a wider range. Whichever you choose, decide before you shuffle and stick with it for the whole reading, so you are not tempted to turn a card you dislike the right way up.",
        },
      ],
    },
    {
      heading: "Try a reading with reversals",
      body: `Starlog draws cards upright or reversed and reads both from the picture. You can see how a reversal is handled in the free [one card for right now](${EN}/now) draw: think of one question, pick a card, and read the line that comes back.`,
      blocks: [
        {
          kind: "p",
          text: "If you draw a reversed card, try the four ways above in turn and keep the one that matches what is really going on. That habit of choosing among readings, rather than accepting the darkest one, is most of what it takes to read reversals well.",
        },
      ],
    },
  ],
};

// ---- 6. The Tower ----

const TOWER: GuideArticle = {
  slug: "the-tower-tarot-card-meaning",
  title: "The Tower Tarot Card Meaning: What the Picture Shows",
  category: "tarot",
  cardId: "major-16-tower",
  description: "Lightning, a crown knocked off, two figures falling: what the 1909 Tower card shows, what Waite wrote, and how to read it upright and reversed.",
  published: DATE,
  updated: DATE,
  summary:
    "The Tower shows lightning striking the top of a gray tower on a rocky peak, knocking off its gold crown while flames burst from the windows and two people fall. It is read as a sudden shake-up that exposes something built on a weak or false footing, not as a forecast of an accident or disaster. Waite read the tower as a house of falsehood, and many readers see what follows as a clearing.",
  keyPoints: [
    "The tower is still standing in the 1909 picture; its crown and top are what the lightning hits.",
    "Waite tied the card to a house built on falsehood.",
    "The next card, The Star, shows a quiet refilling after the shock.",
  ],
  madeHow: {
    short: "Drafted with AI tools; picture details follow the app's card knowledge base, scanned for known misdescriptions",
    long: "This article was drafted with AI tools. Every picture detail follows Starlog's card knowledge base, written from the 1909 Rider-Waite-Smith scan, and an automated test scans the page for the misdescriptions recorded for The Tower. Waite is quoted from The Pictorial Key to the Tarot (1910), Part II and Part III. The book is free on Wikisource for readers to compare.",
  },
  related: ["reversed-tarot-cards", "how-to-read-a-tarot-card", "yes-or-no-tarot-one-card", "tarot-birth-card-meanings"],
  sections: [
    {
      heading: "Does the Tower predict a disaster?",
      body: "No. The Tower is not a card for forecasting accidents, illness or real-world catastrophes, and a careful reading never uses it that way. It describes a moment when something that was being held together by effort, habit or denial gives way, and what was hidden comes into view.",
      blocks: [
        {
          kind: "p",
          text: "That can feel uncomfortable, which is why the card has a frightening reputation. But a crack you can see is easier to deal with than one you cannot. The useful question when The Tower appears is not \"what bad thing is coming\" but \"what am I propping up that may not hold\".",
        },
      ],
    },
    {
      heading: "What the 1909 card shows",
      body: "A yellow bolt of lightning strikes down from the upper right and hits the top of the tower. The gold crown on top is knocked off and flies away. Flames burst from the top and from the windows. Two people fall headfirst through the air: the one on the left wears a red cloak, the one on the right wears a crown.",
      blocks: [
        {
          kind: "p",
          text: "Yellow, spark-like shapes scatter across the black sky on both sides, and the background is black sky and gray cloud. The gray tower stands on a pointed rocky peak, a place that is hard to reach and hard to build on. Many readers see a point in that: the higher and more precarious the structure, the harder it is shaken.",
        },
        {
          kind: "p",
          text: "It is worth noticing what the picture does not show. The tower itself is still standing; it is the crown and the top that take the strike. Descriptions that call the scene a heap of wreckage add something the card does not draw.",
        },
      ],
    },
    {
      heading: "What Waite wrote about the Tower",
      body: "Arthur Edward Waite opened his entry on the card bluntly: \"Occult explanations attached to this card are meagre and mostly disconcerting.\" He then set out the readings he did and did not accept.",
      blocks: [
        {
          kind: "p",
          text: "He agreed with Grand Orient, a pen name Waite himself had used for an earlier book on fortune-telling with cards, that the card shows the House of Life brought down when evil has prevailed in it, and above all \"the rending of a House of Doctrine\", and then narrowed it: \"I understand that the reference is, however, to a House of Falsehood.\" The two falling figures, he wrote, are \"the literal word made void and the other its false interpretation\" (The Pictorial Key to the Tarot, 1910, Part II).",
        },
        {
          kind: "p",
          text: "In his short list of fortune-telling meanings he called it a card \"of unforeseen catastrophe\", which is where the frightening reputation comes from. Modern readings mostly keep his central image instead: what falls is something built on a false footing, and its fall clears the ground. You can read the full entry on [Wikisource](" + WIKISOURCE + ").",
        },
      ],
    },
    {
      heading: "The Tower reversed",
      body: "A reversed Tower is not a softer or safer Tower. Starlog's knowledge base reads it in three ways, and the question usually shows which one applies.",
      blocks: [
        {
          kind: "list",
          items: [
            "Turned inward: it looks fine outside, but it is already collapsing inside. The shake-up is private, and the first step may be telling one person how things really are.",
            "Held back: holding out and avoiding a change that is needed. Small repairs now are usually easier than a larger upheaval later.",
            "Fading: the big shock has passed, and the aftershocks and the cleanup remain. Focus on one thing to put in order today.",
          ],
        },
        {
          kind: "p",
          text: "Waite gave the reversed meaning as \"the same in a lesser degree\" in one account, along with oppression and imprisonment. The idea of a smaller or slower version of the same shake-up fits well with the held-back and fading readings above.",
        },
      ],
    },
    {
      heading: "The Tower in love, work and money questions",
      body: "In a relationship question, an upright Tower often points to a problem or illusion that has been covered over and is coming into the open. That hurts, but it also shows what is real. If you get an unexpected reaction or piece of news, it can help to wait a day before responding.",
      blocks: [
        {
          kind: "p",
          text: "In work questions, the card often lines up with changes outside your control: a reorganization, a cancelled project, a plan that stops working. It does not mean a job loss is decided. A practical use is to list the supports that would shake together if one gave way, such as a single source of income, a contract you have not reread, or the size of your savings cushion. For any big money decision, a qualified adviser is a better guide than a card.",
        },
        {
          kind: "p",
          text: "As a self-reflection card, The Tower can mark a time when a belief or habit you relied on cracks. That is a time for steadiness more than big decisions: rest, people you trust, and one small thing at a time.",
        },
      ],
    },
    {
      heading: "After the Tower comes the Star",
      body: `The card numbered right after The Tower is XVII, The Star, and the two read well as a sequence. Where The Tower shows lightning and flames, The Star shows a kneeling woman pouring water from two jugs, one into a pool and one onto the land, under a large eight-pointed star. Disruption and then a slow refilling.`,
      blocks: [
        {
          kind: "p",
          text: `If both appear in one spread, many readers take it as a shake-up followed by recovery. If your question involves no crisis at all, do not invent one: The Tower may simply be pointing at an assumption worth checking. To try a single card with your own question, use the free [one card for right now](${EN}/now) draw, which reads one line from the picture.`,
        },
      ],
    },
  ],
};

export const TAROT_EN: readonly GuideArticle[] = [BIRTH_CARD_CALCULATOR, BIRTH_CARD_MEANINGS, YES_OR_NO, HOW_TO_READ, REVERSED, TOWER];

/** Rows in the birth card meanings and yes-or-no tables, exported for the article test (misdescription scan, app lines). */
export const MEANING_TABLE_ROWS = MEANING_ROWS;
export const YES_NO_TABLE_ROWS = YES_NO_ROWS;
export const BIRTH_CARD_EXAMPLE_TEXT = BIRTH_CARD_EXAMPLE;
