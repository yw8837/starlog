import type { GuideArticle, GuideBlock } from "../guideMeta";
import {
  DAY_MASTERS,
  DAY_STEM_2027,
  ELEMENT_EN,
  ELEMENT_ORDER,
  EXAMPLE_2_CHART,
  EXAMPLE_CHART,
  EXAMPLE_NO_TIME_ELEMENTS,
  GOAT_YEARS,
  JAN_1_2027_DAY_STEM,
  MISSING_2027,
  PAIR_CHARTS,
  PAIR_RELATIONS,
  PILLAR_EN,
  STEM_EN,
  TEN_GOD_EN,
  YEAR_2027,
  elementCells,
  ganzhiEn,
  type ElementKey,
  type PillarRow,
} from "./computed";

/**
 * English guide, batch 1, saju (articles 7-12). Written fresh for an international reader. Every chart, count and date
 * comes from ./computed.ts, pasted from the engine and recomputed by guideArticlesEn.test.ts. Every example birth is
 * fictional and says so. Terms follow content/i18n/style/en.md: plain words first, the term in brackets.
 */

/** English pages are linked as /en/<path>; app/(intl)/en/guide/EnGuideText.tsx renders them through hrefIn("en"). */
const EN = "/en";
const KASI_2027 = "https://astro.kasi.re.kr/life/post/calendarData?search_year=2027";
const DATE = "2026-12-15";

const pillarRows = (pillars: readonly PillarRow[]) =>
  pillars.map((p) => [PILLAR_EN[p.pillar], ganzhiEn(p.stem, p.branch), `${ELEMENT_EN[stemEl(p.stem)]} over ${ELEMENT_EN[branchEl(p.branch)]}`]);

const STEM_EL: Readonly<Record<string, ElementKey>> = Object.fromEntries(DAY_MASTERS.map(([stem, , el]) => [stem, el]));
const BRANCH_EL: Readonly<Record<string, ElementKey>> = { 子: "수", 丑: "토", 寅: "목", 卯: "목", 辰: "토", 巳: "화", 午: "화", 未: "토", 申: "금", 酉: "금", 戌: "토", 亥: "수" };
const stemEl = (stem: string): ElementKey => STEM_EL[stem] as ElementKey;
const branchEl = (branch: string): ElementKey => BRANCH_EL[branch] as ElementKey;

const elementChart = (caption: string, counts: Readonly<Record<ElementKey, number>>): GuideBlock => ({
  kind: "chart",
  chart: "bar",
  caption,
  unit: "characters",
  rows: ELEMENT_ORDER.map((key) => ({ label: ELEMENT_EN[key], value: counts[key] })),
});

const ex = EXAMPLE_CHART;
const exDay = ex.pillars[2] as PillarRow;
const EXAMPLE_LINE = "a fictional person born on May 15, 1990, at 12:00 noon in Seoul";
const EXAMPLE_CAPTION = "Fictional chart: born May 15, 1990, 12:00, Seoul";

// ---- 7. Four Pillars of Destiny ----

const FOUR_PILLARS: GuideArticle = {
  slug: "four-pillars-of-destiny-bazi-saju",
  title: "Four Pillars of Destiny: BaZi and Saju Explained",
  category: "saju",
  description: "BaZi in Chinese and Saju in Korean name one chart: four pillars from your birth year, month, day and hour. How each pillar is set, with an example.",
  published: DATE,
  updated: DATE,
  summary:
    "The Four Pillars, called BaZi (eight characters) in Chinese and Saju (four pillars) in Korean, turn a birth moment into four pairs of characters: one each for the year, month, day and hour. Each pair is a Heavenly Stem over an Earthly Branch, and each character carries one of the five elements. The chart is a framework for reflection, and Starlog builds it with fixed, published calculation rules.",
  keyPoints: [
    "Four pillars, eight characters: a stem on top and a branch below in each.",
    "The year turns at the Start of Spring and the month at the solar terms, not on January 1.",
    "Without a birth time the chart has three pillars, six characters.",
  ],
  madeHow: {
    short: "Drafted with AI tools; the fictional chart recomputed with the app's chart engine",
    long: "This article was drafted with AI tools. The fictional chart for May 15, 1990 was built with Starlog's chart engine, and an automated test recomputes its pillars, element counts and correction time and fails if the article ever differs.",
  },
  related: ["how-to-read-a-bazi-chart", "day-master-bazi", "five-elements-in-bazi", "chinese-zodiac-2027-fire-goat"],
  sections: [
    {
      heading: "What BaZi and Saju mean",
      body: "BaZi (八字) is Chinese for \"eight characters\", and Saju (四柱) is Korean for \"four pillars\". They name the same thing from two angles: a birth moment written as four pillars, each pillar made of two characters. The English name, Four Pillars of Destiny, is a translation that stuck; Starlog reads the chart as a description of tendencies rather than a fixed plan.",
      blocks: [
        {
          kind: "p",
          text: "The characters come from two old counting systems. There are ten Heavenly Stems, which alternate yin and yang through the five elements: Yang Wood, Yin Wood, Yang Fire, and so on to Yin Water. There are twelve Earthly Branches, the same twelve that give the Chinese zodiac its animals, from the Rat to the Pig. Pairing them in order produces a cycle of sixty combinations, and that cycle is used to count years, months, days and two-hour periods alike.",
        },
        {
          kind: "p",
          text: "Korea, China and other places that use the system share the same tables. Where they differ is in a handful of conventions, such as whether to correct the clock for the birthplace's longitude, and how to treat the hour just before midnight. A good chart calculator tells you which conventions it uses.",
        },
      ],
    },
    {
      heading: "How each pillar is set",
      body: "Each pillar has its own starting line, and none of them is midnight on January 1.",
      blocks: [
        {
          kind: "table",
          caption: "When each pillar changes",
          head: ["Pillar", "Changes at", "Note"],
          rows: [
            ["Year", "The Start of Spring (立春, Lichun), around February 4", "A birth in January belongs to the previous year's pillar."],
            ["Month", "Each of the twelve solar terms that open a month", "The month pillar changes at an exact minute, not on a calendar date."],
            ["Day", "Midnight, counted in an unbroken sixty-day cycle", "Starlog reads the day on the birthplace's solar clock."],
            ["Hour", "Every two hours, starting 23:00", "The hour stem follows from the day stem."],
          ],
        },
        {
          kind: "p",
          text: "Starlog corrects the birth time by the longitude of the birthplace before reading the day and hour pillars. Korea Standard Time is set for longitude 135 degrees east, but Seoul sits near 127 degrees, so in Seoul the sun is highest about half an hour after the clock says noon. The year and month pillars are compared with the exact instant of the solar terms, so they need no such correction.",
        },
      ],
    },
    {
      heading: "A fictional chart, step by step",
      body: `Take ${EXAMPLE_LINE}. Here is how each pillar falls into place.`,
      blocks: [
        { kind: "table", caption: EXAMPLE_CAPTION, head: ["Pillar", "Characters", "Elements (stem over branch)"], rows: pillarRows(ex.pillars) },
        {
          kind: "steps",
          items: [
            { title: "Year: 庚午", text: "The Start of Spring of 1990 had passed in early February, so the year pillar is 庚午, Yang Metal over Horse." },
            { title: "Month: 辛巳", text: `The month began at the Start of Summer (立夏), which arrived on May 6, 1990 at ${ex.monthStartTermKST.slice(11)} Korea time, so May 15 falls in the 辛巳 month, Yin Metal over Snake.` },
            { title: "Day: 庚辰", text: "Counting the sixty-day cycle gives 庚辰, Yang Metal over Dragon. The top character, 庚, is the Day Master." },
            { title: "Hour: 壬午", text: `Corrected for Seoul's longitude, noon becomes ${ex.correctedLocalTime}, inside the Horse hour (11:00 to 13:00). On a 庚 day the Horse hour carries the stem 壬, giving 壬午, Yang Water over Horse.` },
          ],
        },
        {
          kind: "p",
          text: "Counting the eight characters by element gives Fire 3, Metal 3, Earth 1, Water 1 and Wood 0. That count, and how the other characters relate to the Day Master, is where reading begins.",
        },
      ],
    },
    {
      heading: "What each pillar is read for",
      body: "Traditional practice gives each pillar a domain. These are frames for interpretation: they say which part of life a character is talking about and leave open what happens there.",
      blocks: [
        {
          kind: "table",
          caption: "Traditional domains of the four pillars",
          head: ["Pillar", "Often read for"],
          rows: [
            ["Year", "Roots: family background, the generation before you, early surroundings"],
            ["Month", "The season you were born in, parents and siblings, your first social world"],
            ["Day", "You (the top character) and your closest relationship (the bottom character)"],
            ["Hour", "Later years, what your work produces, the people who come after you"],
          ],
        },
        { kind: "callout", tone: "note", title: "A frame, not a verdict", text: "No pillar decides your family life or your future. A character reads differently depending on where it sits, and that is all the domains are for." },
      ],
    },
    {
      heading: "Unknown birth time and the hour before midnight",
      body: "If you do not know your birth time, the chart has three pillars and six characters. Starlog leaves the hour pillar empty rather than guessing noon, and readings skip what the hour pillar would cover.",
      blocks: [
        {
          kind: "p",
          text: "The hour from 23:00 to midnight is handled differently by different schools. Some start the new day at 23:00. Starlog keeps the day pillar on the calendar day until midnight on the corrected clock and gives the late hour the next day's stem, and it tells you when a birth sits close enough to a boundary that another convention would give a different pillar.",
        },
        {
          kind: "p",
          text: "The same care applies to births close to a solar term. If you were born within a couple of minutes of the instant a month or year turned, sources can disagree on the pillar, and the app flags it.",
        },
      ],
    },
    {
      heading: "See your own four pillars",
      body: `The free [Four Pillars chart](${EN}/saju/new) builds your eight characters from your birth date, time and place, using the rules described here. It shows each pillar, your Day Master and your element counts.`,
      blocks: [
        {
          kind: "p",
          text: "Treat the chart as a vocabulary for thinking about yourself. It gives no instructions. The most useful readings start from the chart and come back to your actual situation and choices.",
        },
      ],
    },
  ],
};

// ---- 8. Day Master ----

const DM_IMAGE: Readonly<Record<string, readonly [string, string]>> = {
  甲: ["A tall tree", "Grows straight up and likes room to stand on its own."],
  乙: ["Grass, vines and flowers", "Bends, spreads and finds a way around obstacles."],
  丙: ["The sun", "Open and warm, shining on everything at once."],
  丁: ["A candle or lamp", "A focused light that warms what is close."],
  戊: ["A mountain", "Steady and slow to move, a place others lean on."],
  己: ["Garden soil", "Takes things in and helps them grow."],
  庚: ["Raw metal, an axe", "Direct and firm, shaped by pressure."],
  辛: ["A jewel, a fine blade", "Refined and precise, with a strong sense of what is right."],
  壬: ["The sea, a great river", "Wide-ranging and always moving."],
  癸: ["Rain, dew, mist", "Quiet and pervasive, reaching into small places."],
};

const DAY_MASTER: GuideArticle = {
  slug: "day-master-bazi",
  title: "Day Master in BaZi: The 10 Types and How to Find Yours",
  category: "saju",
  description: "Your Day Master is the top character of your day pillar, one of ten stems from Yang Wood to Yin Water. What each means and how to find yours.",
  published: DATE,
  updated: DATE,
  summary:
    "The Day Master is the Heavenly Stem of your day pillar, and BaZi reads the rest of the chart in relation to it. There are ten, from Yang Wood to Yin Water, each with a traditional image such as a tall tree, a candle or the sea. You find yours from your birth date, and over a whole year each of the ten turns up on 36 or 37 days.",
  keyPoints: [
    "The Day Master is the top character of the day pillar.",
    "Ten types: five elements, each in a yang and a yin form.",
    "The same Day Master reads differently depending on the season of birth.",
  ],
  madeHow: {
    short: "Drafted with AI tools; Day Master counts recomputed with the app's chart engine",
    long: "This article was drafted with AI tools. The ten stems and their elements come from the app's chart engine, and the count of Day Masters over the 365 days of 2027 and the fictional example were computed with it; an automated test recomputes them and fails if the article differs.",
  },
  related: ["four-pillars-of-destiny-bazi-saju", "how-to-read-a-bazi-chart", "five-elements-in-bazi", "bazi-compatibility"],
  sections: [
    {
      heading: "What the Day Master is",
      body: "In a BaZi chart, the top character of the day pillar stands for you. Practitioners call it the Day Master, or the Day Stem, and every other character in the chart is read by how it relates to it: whether it supports you, matches you, takes your energy, or presses on you.",
      blocks: [
        {
          kind: "p",
          text: "Those relationships have names, the Ten Gods, such as Peer strength (Companion, 比肩) for a character of your own element and polarity, or Rules to keep and a role to fill (Direct Officer, 正官) for one that controls your element with the opposite polarity. None of them is good or bad on its own. They describe the kinds of situations and people a chart talks about.",
        },
      ],
    },
    {
      heading: "The ten Day Masters",
      body: "The ten stems run through the five elements in order, each element first in its yang form and then in its yin form. Yang stems are usually pictured as large or outward, yin stems as smaller or more inward. The images below are traditional ones, used to make the stems easier to remember.",
      blocks: [
        {
          kind: "table",
          caption: "The ten Day Masters",
          head: ["Stem", "Name", "Traditional image", "Often described as"],
          rows: DAY_MASTERS.map(([stem, name]) => [stem, name, DM_IMAGE[stem]?.[0] ?? "", DM_IMAGE[stem]?.[1] ?? ""]),
        },
        {
          kind: "p",
          text: "These descriptions are starting points. Two people with the same Day Master can be very different, because the other seven characters, and the season of birth, change how that stem is read.",
        },
        {
          kind: "p",
          text: "The yang and yin pairs are worth reading side by side. Yang Wood and Yin Wood are both growth, but one grows by standing tall and the other by spreading and climbing. Yang Water and Yin Water are both movement, one as a broad current and one as moisture that seeps everywhere. When a description of your own stem feels off, reading its pair often shows which part of the element you recognize.",
        },
      ],
    },
    {
      heading: "How to find your Day Master",
      body: "You need your birth date and, ideally, your birth time and place. The day pillar runs in an unbroken sixty-day cycle, so it cannot be worked out from the date's digits; a perpetual calendar or a chart calculator looks it up.",
      blocks: [
        {
          kind: "p",
          text: `For ${EXAMPLE_LINE}, the day pillar is ${ganzhiEn(exDay.stem, exDay.branch)}, so the Day Master is 庚, ${STEM_EN[ex.dayMaster]}. In the traditional image, that is raw metal or an axe.`,
        },
        {
          kind: "p",
          text: "The time matters near midnight. Starlog reads the day on the birthplace's solar clock, which in Seoul runs about half an hour behind Korea Standard Time, so a birth a few minutes after midnight can belong to the day before. The app points this out when it happens.",
        },
      ],
    },
    {
      heading: "Every Day Master turns up about equally often",
      body: "Because the day stems simply repeat every ten days, no Day Master is rare. To show it, we computed the Day Master for a noon birth in Seoul on each of the 365 days of 2027.",
      blocks: [
        {
          kind: "chart",
          chart: "bar",
          caption: "Day Masters of the 365 noon charts of 2027 (Seoul)",
          unit: "days",
          rows: DAY_STEM_2027.map(([stem, n]) => ({ label: `${stem} ${STEM_EN[stem]}`, value: n })),
        },
        {
          kind: "table",
          caption: "Days in 2027 for each Day Master",
          head: ["Day Master", "Days"],
          rows: DAY_STEM_2027.map(([stem, n]) => [`${stem} ${STEM_EN[stem]}`, String(n)]),
        },
        {
          kind: "p",
          text: `365 days is 36 full rounds of ten plus five days left over. January 1, 2027 is a ${JAN_1_2027_DAY_STEM} day, so the five stems from ${JAN_1_2027_DAY_STEM} onward (庚, 辛, 壬, 癸 and 甲) get the extra day and land on 37.`,
        },
      ],
    },
    {
      heading: "Season changes the picture",
      body: "The month branch shows the season you were born in, and BaZi reads it as the strongest single position in the chart. A Yang Wood Day Master born in spring is a tree in its growing season; the same stem born in late autumn is a tree after the leaves have dropped.",
      blocks: [
        {
          kind: "p",
          text: "In the fictional example, Yang Metal is born in the Snake month, at the start of summer, when Fire is strong. Fire controls Metal in the five-element cycle, so readers would look at how the chart's three Fire characters and three Metal characters meet. That is a question of balance; it passes no judgment on the person.",
        },
      ],
    },
    {
      heading: "Find your own Day Master",
      body: `The free [Four Pillars chart](${EN}/saju/new) shows your Day Master along with the full eight characters and their elements. If you know your birth time and place, enter them so the day boundary is read correctly.`,
      blocks: [
        {
          kind: "p",
          text: "Once you know your Day Master, read the image as an invitation: where does the description fit you, and where does it not? The places where it does not fit are often where the rest of your chart has something to say.",
        },
      ],
    },
  ],
};

// ---- 9. How to read a BaZi chart ----

const godRows = (pillars: readonly PillarRow[]) => pillars.map((p) => [PILLAR_EN[p.pillar], `${p.stem} ${TEN_GOD_EN[p.stemGod]}`, `${p.branch} ${TEN_GOD_EN[p.branchGod]}`]);

const READ_A_CHART: GuideArticle = {
  slug: "how-to-read-a-bazi-chart",
  title: "How to Read a BaZi Chart: A Worked Example",
  category: "saju",
  description: "A step-by-step reading of one fictional BaZi chart: find the Day Master, read the season, count the elements, name the Ten Gods, check the relations.",
  published: DATE,
  updated: DATE,
  summary:
    "To read a BaZi chart, start with the Day Master, then the month branch that shows the season, then count the five elements across the eight characters, then name each character's Ten God, and finally check how the characters relate to each other. This guide walks one fictional chart, born May 15, 1990 at noon in Seoul, through all five steps.",
  keyPoints: [
    "Read in order: Day Master, season, elements, Ten Gods, relations.",
    "In the fictional example, Yang Metal meets three Fire characters and no Wood.",
    "Each step describes the chart; none of them predicts events.",
  ],
  madeHow: {
    short: "Drafted with AI tools; the fictional chart, its Ten Gods and relations recomputed with the app's chart engine",
    long: "This article was drafted with AI tools. The fictional chart for May 15, 1990, its element counts, Ten Gods and the relation inside it were computed with Starlog's chart engine, and an automated test recomputes all of them and fails if the article ever differs.",
  },
  related: ["four-pillars-of-destiny-bazi-saju", "day-master-bazi", "five-elements-in-bazi", "bazi-compatibility"],
  sections: [
    {
      heading: "The chart we are reading",
      body: `The example is ${EXAMPLE_LINE}. Corrected for Seoul's longitude, the birth time becomes ${ex.correctedLocalTime}, which sets the hour pillar.`,
      blocks: [
        { kind: "table", caption: EXAMPLE_CAPTION, head: ["Pillar", "Characters", "Elements (stem over branch)"], rows: pillarRows(ex.pillars) },
        {
          kind: "p",
          text: "Korean charts are often printed with the year on the right and the hour on the left, following the old right-to-left writing; Chinese and English charts vary. The order does not change the reading, only where your eye starts.",
        },
      ],
    },
    {
      heading: "Steps 1 and 2: the Day Master and the season",
      body: `The Day Master is the top character of the day pillar: 庚, ${STEM_EN[ex.dayMaster]}. Everything else in the chart is read in relation to it. Its traditional image is raw metal, the ore or the axe before it is refined.`,
      blocks: [
        {
          kind: "p",
          text: "Next, look at the month branch, 巳 (Snake). It marks the start of summer, the month that opens at the Start of Summer solar term, and it is a Fire branch. BaZi treats the month branch as the most influential single position, because it shows the climate the Day Master was born into. So the first picture of this chart is metal in early summer heat.",
        },
      ],
    },
    {
      heading: "Step 3: count the five elements",
      body: "Each of the eight characters carries one element. Counting them gives a quick sense of what is plentiful and what is absent.",
      blocks: [
        elementChart("Elements in the fictional chart (8 characters)", ex.elements),
        { kind: "table", caption: "Element count, fictional chart", head: ["Count", "Wood", "Fire", "Earth", "Metal", "Water"], rows: [["Characters", ...elementCells(ex.elements)]] },
        {
          kind: "p",
          text: "Fire and Metal have three characters each, Earth and Water one each, and Wood none. In the five-element cycles, Fire controls Metal and Earth feeds it. A reader would notice that the Day Master's own element is well represented but sits alongside an equal amount of the element that controls it, with only one Earth character linking the two. No Wood is a feature to notice and nothing to worry about; the count leaves out the hidden stems inside branches, which some readers add in.",
        },
        {
          kind: "p",
          text: "Hidden stems are the extra stems each branch is said to hold. 辰 (Dragon), the day branch here, holds Earth as its main stem along with smaller amounts of Wood and Water, so a reader who counts hidden stems finds a trace of Wood after all. Starlog's simple count sticks to the eight visible characters, because schools weigh hidden stems differently and a plain count is easy to check by hand. When you compare charts or read about yours elsewhere, check which count a source is using before comparing numbers.",
        },
      ],
    },
    {
      heading: "Step 4: name the Ten Gods",
      body: "Each character's relationship to the Day Master has a name. The table gives the plain-language meaning first and the traditional term in brackets.",
      blocks: [
        { kind: "table", caption: "Ten Gods in the fictional chart", head: ["Pillar", "Stem", "Branch"], rows: godRows(ex.pillars) },
        {
          kind: "p",
          text: "Two branches, both 午 (Horse), are Rules to keep and a role to fill, one at each end of the chart. The month pillar pairs Sharing through rivalry with Pressure and duty from outside. The day branch, the position closest to the Day Master, holds Learning you dig into alone. The hour stem, 壬, is Putting your talents to use. Reading these together sketches a chart with a lot of structure and responsibility around it, and one clear outlet for expression.",
        },
      ],
    },
    {
      heading: "Step 5: check how the characters relate",
      body: "Finally, look for named relations between characters within the chart: combinations, clashes, harms and punishments. Starlog's engine finds one here.",
      blocks: [
        {
          kind: "table",
          caption: "Named relations inside the fictional chart",
          head: ["Relation", "Characters"],
          rows: ex.relations.map(([, a, b]) => ["Self-punishment (自刑)", `${a} and ${b}`]),
        },
        {
          kind: "p",
          text: "The two 午 branches, in the year and hour pillars, form what classical texts call self-punishment, one of four branches (辰, 午, 酉, 亥) that are read this way when they repeat in one chart. Schools disagree on how much weight it carries, and it is read as a pattern of friction to be aware of rather than as harm. The engine finds no other named relation among the eight characters.",
        },
      ],
    },
    {
      heading: "Putting the steps together",
      body: `A short reading of this fictional chart might say: a firm, direct Day Master in a warm season, surrounded by structure and expectations, with one channel for its own talents and no Wood to spend energy on. From there, a reader would look at the 10-year Luck Pillars and the current year as further layers. You can build your own chart, with the same five steps laid out, in the free [Four Pillars chart](${EN}/saju/new).`,
      blocks: [
        {
          kind: "p",
          text: "Notice that every step describes; none of them forecasts. A chart reading is most useful when you bring it back to your own situation and ask which parts ring true, which do not, and what you want to do about either.",
        },
      ],
    },
  ],
};

// ---- 10. Five elements ----

const FIVE_ELEMENTS: GuideArticle = {
  slug: "five-elements-in-bazi",
  title: "Five Elements in a BaZi Chart: Reading the Balance",
  category: "saju",
  description: "Wood, Fire, Earth, Metal and Water in a BaZi chart: the two cycles, how to count them, and how often a 2027 chart is missing one. Without scoring anyone.",
  published: DATE,
  updated: DATE,
  summary:
    "Every character in a BaZi chart carries one of five elements: Wood, Fire, Earth, Metal or Water. Counting them across the eight characters shows which are plentiful and which are absent, and the generating and controlling cycles show how they act on each other. Missing an element is common: 273 of the 365 noon charts of 2027 lack at least one.",
  keyPoints: [
    "Generating cycle: Wood, Fire, Earth, Metal, Water, then Wood again.",
    "Controlling cycle: each element checks the one two steps ahead.",
    "A missing element is a feature of the chart, not a flaw in the person.",
  ],
  madeHow: {
    short: "Drafted with AI tools; element counts and the 2027 survey recomputed with the app's chart engine",
    long: "This article was drafted with AI tools. The element counts of the two fictional charts and the survey of all 365 noon charts of 2027 were computed with Starlog's chart engine, and an automated test recomputes them and fails if the article ever differs.",
  },
  related: ["how-to-read-a-bazi-chart", "day-master-bazi", "four-pillars-of-destiny-bazi-saju", "bazi-compatibility"],
  sections: [
    {
      heading: "The five elements and their two cycles",
      body: "The five elements are better thought of as phases than as substances: ways energy grows, peaks, settles, contracts and rests. In BaZi each Heavenly Stem and Earthly Branch belongs to one of them, and the chart is read through two cycles.",
      blocks: [
        {
          kind: "table",
          caption: "How the elements act on each other",
          head: ["Element", "Feeds (generating)", "Checks (controlling)"],
          rows: [
            ["Wood (木)", "Fire", "Earth"],
            ["Fire (火)", "Earth", "Metal"],
            ["Earth (土)", "Metal", "Water"],
            ["Metal (金)", "Water", "Wood"],
            ["Water (水)", "Wood", "Fire"],
          ],
        },
        {
          kind: "p",
          text: "Wood feeds Fire as fuel does, Fire leaves ash that becomes Earth, Earth holds Metal ore, Metal gathers condensation, and Water feeds Wood. In the other direction, roots break up Earth, Earth dams Water, Water puts out Fire, Fire melts Metal, and Metal cuts Wood. Neither cycle is good or bad: feeding can become too much, and checking can be exactly what keeps something in shape.",
        },
        {
          kind: "p",
          text: "The two cycles are also how the Ten Gods are built. An element that feeds your Day Master gives the two Resource gods (Direct Resource and Indirect Resource). Your own element gives Companion and Rob Wealth. The element you feed gives Eating God and Hurting Officer, the one you check gives the two Wealth gods, and the one that checks you gives Direct Officer and Seven Killings. So a count of elements is the first rough sketch of which Ten Gods dominate a chart, before yin and yang sort each pair into its two forms. In the fictional chart shown below, three Fire characters against a Metal Day Master mean the officer pair is well represented, which matches what the Ten Gods table in a full reading shows.",
        },
      ],
    },
    {
      heading: "Counting the elements in a chart",
      body: "The simplest balance check counts the visible characters: four stems and four branches, eight in all when the birth time is known. Starlog's count uses these eight and leaves the hidden stems inside each branch for the detailed reading.",
      blocks: [
        elementChart("Elements in the fictional chart for May 15, 1990, 12:00 (8 characters)", ex.elements),
        {
          kind: "p",
          text: `For ${EXAMPLE_LINE}, the count is Wood 0, Fire 3, Earth 1, Metal 3 and Water 1. Fire and Metal dominate, and Wood is absent. Since the Day Master is Metal, a reader would note that the element that controls it, Fire, is as strong as the Day Master's own element.`,
        },
      ],
    },
    {
      heading: "When the birth time is unknown",
      body: "Without a birth time, the hour pillar drops out and the count covers six characters. That can change the picture noticeably.",
      blocks: [
        {
          kind: "table",
          caption: "The fictional May 15, 1990 chart, with and without the birth hour",
          head: ["Chart", "Wood", "Fire", "Earth", "Metal", "Water"],
          rows: [
            ["With hour (8 characters)", ...elementCells(ex.elements)],
            ["Without hour (6 characters)", ...elementCells(EXAMPLE_NO_TIME_ELEMENTS)],
          ],
        },
        {
          kind: "p",
          text: "Losing the 壬午 hour pillar removes one Fire and the only Water. The six-character chart now has two elements missing instead of one. If you do not know your birth time, read the count as a partial view, and keep in mind that two characters are unknown.",
        },
      ],
    },
    {
      heading: "A second fictional chart: an even spread",
      body: "For contrast, take a fictional person born on August 20, 1995, at 12:00 noon in Seoul. Their chart is 乙亥, 甲申, 癸未 and 戊午, with a Yin Water Day Master.",
      blocks: [
        elementChart("Elements in the fictional chart for August 20, 1995, 12:00 (8 characters)", EXAMPLE_2_CHART.elements),
        {
          kind: "p",
          text: `Here every element appears: Wood 2, Fire 1, Earth 2, Metal 1, Water 2. An even spread like this is the less common case (of the ${MISSING_2027.days} noon charts of 2027 counted below, ${MISSING_2027.days - MISSING_2027.any} have all five elements), but it is not better. A chart with strong concentrations has clear themes; an even chart has many smaller ones.`,
        },
        {
          kind: "p",
          text: "Season still matters. This Yin Water Day Master is born in the Monkey month, early autumn, a Metal branch, and Metal feeds Water. A reader would weigh that month branch more heavily than the others, so the even count and the seasonal support together make a different picture from the count alone.",
        },
      ],
    },
    {
      heading: "How often is an element missing? Every noon chart of 2027",
      body: `To see how ordinary a missing element is, we computed the chart for a noon birth in Seoul on every day of 2027. Of those ${MISSING_2027.days} charts, ${MISSING_2027.any} lack at least one element.`,
      blocks: [
        {
          kind: "chart",
          chart: "bar",
          caption: "Noon charts of 2027 missing each element (Seoul, 365 days)",
          unit: "days",
          rows: ELEMENT_ORDER.map((key) => ({ label: ELEMENT_EN[key], value: MISSING_2027.by[key] })),
        },
        {
          kind: "table",
          caption: "Days in 2027 on which a noon chart has none of an element",
          head: ["Element", "Days missing"],
          rows: ELEMENT_ORDER.map((key) => [ELEMENT_EN[key], String(MISSING_2027.by[key])]),
        },
        {
          kind: "p",
          text: `Wood is missing on ${MISSING_2027.by["목"]} days and Water on ${MISSING_2027.by["수"]}, but Fire is never missing. That is because both year pillars that touch 2027, 丙午 before the Start of Spring and 丁未 after it, carry Fire, so every chart born that year has at least one Fire character. The pattern says more about the calendar than about anyone born in it.`,
        },
      ],
    },
    {
      heading: "Reading balance without scoring it",
      body: "A count is a starting point. Classical readers go further, weighing the season, the hidden stems and the relations between characters, and they disagree on the details. What they share is that balance describes a chart; it does not rank people.",
      blocks: [
        {
          kind: "p",
          text: "Some readers go on to name the element a chart most needs, often called the useful element, and schools reach different answers for the same chart. Treat any such claim as one reading among several. Five-element counts in this guide say nothing about health, money or relationships. If you want to see the visible characters of your own chart counted, the free [Four Pillars chart](" + EN + "/saju/new) lays out all eight from your birth date and counts them the same way this guide does, hidden stems left out.",
        },
      ],
    },
  ],
};

// ---- 11. Chinese zodiac 2027 ----

const md = (kst: string) => {
  const [date = "", time = ""] = kst.split(" ");
  const [y, m, d] = date.split("-").map(Number);
  const month = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][(m ?? 1) - 1];
  return `${month} ${d}, ${y}, ${time}`;
};
const lunarDay = Number(YEAR_2027.lunarNewYear.slice(8));

const ZODIAC_2027: GuideArticle = {
  slug: "chinese-zodiac-2027-fire-goat",
  title: "Chinese Zodiac 2027: Fire Goat Year Dates and Meaning",
  category: "saju",
  description: "2027 is a Fire Goat (丁未) year. It starts at the Start of Spring, February 4 at 10:46 Korea time, or at Lunar New Year, February 7. Which counts, and why.",
  published: DATE,
  updated: DATE,
  summary: `2027 is the year of the Fire Goat, 丁未: Yin Fire over the Goat branch. In Four Pillars (BaZi, Saju) the Goat year begins at the Start of Spring, ${md(YEAR_2027.lichunKST)} Korea time (01:46 UTC). By the lunar calendar it begins at Lunar New Year, February ${lunarDay}, 2027 in Korea. A baby born between those two moments is a Goat in a saju chart and still a Horse by the lunar calendar.`,
  keyPoints: [
    "2027 is 丁未, Yin Fire and the Goat, last seen in 1967.",
    "BaZi starts the year at the Start of Spring, February 4, 2027, 10:46 Korea time.",
    "Lunar New Year in Korea falls on February 7, 2027.",
  ],
  madeHow: {
    short: "Drafted with AI tools; dates recomputed with the app's chart engine and checked against KASI's 2027 calendar data",
    long: "This article was drafted with AI tools. The Start of Spring instants, the year pillars and the Lunar New Year date were computed with Starlog's chart engine, and an automated test recomputes them. The 2027 Start of Spring time and the Lunar New Year date were also checked against the Korea Astronomy and Space Science Institute's 2027 calendar data on December 15, 2026.",
  },
  related: ["four-pillars-of-destiny-bazi-saju", "five-elements-in-bazi", "day-master-bazi", "bazi-compatibility"],
  sections: [
    {
      heading: "2027 is the year of the Fire Goat",
      body: "Each year in the sixty-year cycle is a pair of characters. 2027 is 丁未: the stem 丁, Yin Fire, over the branch 未, the Goat. The animal comes from the branch, and the element usually attached to it in \"Fire Goat\" comes from the stem.",
      blocks: [
        {
          kind: "p",
          text: "The Goat branch itself belongs to Earth. It is the branch of the late-summer month, and inside it sit three hidden stems: Yin Earth as its main stem, with Yin Fire and Yin Wood alongside. So 丁未 is a pairing of Fire over Earth, and in the generating cycle Fire feeds Earth. The traditional image is a lamp burning over warm, dry ground.",
        },
      ],
    },
    {
      heading: "When does the Goat year start? Two answers",
      body: `It depends on which calendar you follow. Four Pillars astrology, BaZi in Chinese and Saju in Korean, changes the year at the Start of Spring (立春, Lichun), a solar term. In 2027 that falls on ${md(YEAR_2027.lichunKST)} Korea Standard Time, which is ${md(YEAR_2027.lichunUTC)} in UTC. In New York (UTC-5) that is 8:46 p.m. on February 3.`,
      blocks: [
        {
          kind: "p",
          text: `The lunar calendar, which sets the date of Lunar New Year, starts its year at the new moon. In Korea, Lunar New Year 2027 (Seollal) falls on February ${lunarDay}, according to the Korea Astronomy and Space Science Institute. In China and some other countries the date can fall a day earlier, because the new moon that opens the lunar year is reckoned in a different time zone. Popular zodiac charts often follow the Lunar New Year, so the two systems disagree for a few days.`,
        },
        {
          kind: "table",
          caption: "Year pillar of fictional births in early 2027 (Seoul)",
          head: ["Fictional birth", "Year pillar (Four Pillars)", "Lunar calendar animal"],
          rows: [
            ["Born January 20, 2027, 12:00", ganzhiEn(YEAR_2027.january.slice(0, 1), YEAR_2027.january.slice(1)), "Horse"],
            ["Born February 4, 2027, 10:00", ganzhiEn(YEAR_2027.before.slice(0, 1), YEAR_2027.before.slice(1)), "Horse"],
            ["Born February 4, 2027, 11:30", ganzhiEn(YEAR_2027.after.slice(0, 1), YEAR_2027.after.slice(1)), "Horse (until Lunar New Year)"],
          ],
        },
        {
          kind: "p",
          text: "A fictional baby born on February 4, 2027 at 10:00 in Seoul still has the Horse year, 丙午, in a saju chart, and one born at 11:30 the same morning has the Goat year, 丁未. By the lunar calendar both are Horses until February 7. Neither answer is wrong; they are two different calendars.",
        },
      ],
    },
    {
      heading: "Goat years since 1967",
      body: "The Goat comes round every twelve years, each time with a different stem. The Fire Goat, 丁未, returns only every sixty years, so the last one was 1967. The table shows each Goat year's pillar and the instant its Start of Spring arrived, in Korea time.",
      blocks: [
        {
          kind: "table",
          caption: "Goat years and the Start of Spring that opened them (Korea Standard Time)",
          head: ["Year", "Year pillar", "Start of Spring"],
          rows: GOAT_YEARS.map(([year, gz, kst]) => [String(year), ganzhiEn(gz.slice(0, 1), gz.slice(1)), md(kst)]),
        },
        {
          kind: "p",
          text: "Notice how the Start of Spring creeps a couple of hours earlier each cycle in these years, and always lands on February 4 in Korea. If you were born on February 3, 4 or 5 in any year, check the exact time before deciding your animal sign.",
        },
      ],
    },
    {
      heading: "What the Fire Goat is said to mean",
      body: "Folk descriptions of the Goat often mention gentleness, a taste for beauty and comfort, and a preference for cooperation over confrontation. Yin Fire is the image of a candle or lamp: a small, steady light that warms what is close to it.",
      blocks: [
        {
          kind: "p",
          text: "These are images. They do not assess anyone's character. A zodiac animal comes from one character, the year branch, out of the eight in a full chart, and it is the same for everyone born in a twelve-month span. That is why BaZi readers look at the Day Master and the whole chart before saying anything personal.",
        },
      ],
    },
    {
      heading: "Reading 2027 against your own chart",
      body: "In Four Pillars practice, a year is read by setting its two characters, 丁 and 未, next to your chart. If your chart has little Fire or Earth, the year adds what is scarce; if it already has plenty, the year adds more of the same. How the year's characters relate to your Day Master, and whether 未 combines or clashes with one of your branches, are the next things a reader checks.",
      blocks: [
        {
          kind: "p",
          text: `None of that is a forecast of events. It is a way to ask which parts of your chart the year touches. You can see your own eight characters in the free [Four Pillars chart](${EN}/saju/new) and compare them with 丁 (Yin Fire) and 未 (Goat, Earth).`,
        },
      ],
    },
    {
      heading: "Sources for the dates",
      body: `The 2027 Start of Spring time and the Lunar New Year date are from the Korea Astronomy and Space Science Institute's [2027 calendar data](${KASI_2027}), read on December 15, 2026, which lists lunar month 1, day 1 as February 7, 2027 and the Start of Spring as February 4 at 10:46.`,
      blocks: [
        {
          kind: "p",
          text: "That page notes that it is not the official announcement; the official figures are published each year in the government's calendar notice (月曆要項). Starlog's chart engine gives the same minute for the 2027 Start of Spring and the same Lunar New Year date, and the earlier Start of Spring times in the table above come from the engine.",
        },
      ],
    },
  ],
};

// ---- 12. BaZi compatibility ----

const pa = PAIR_CHARTS.a;
const pb = PAIR_CHARTS.b;
const pairPillarRows = pa.pillars.map((p, i) => {
  const q = pb.pillars[i] as PillarRow;
  return [PILLAR_EN[p.pillar], ganzhiEn(p.stem, p.branch), ganzhiEn(q.stem, q.branch)];
});
const relationCount = (name: string) => PAIR_RELATIONS.filter(([type]) => type === name).length;

const COMPATIBILITY: GuideArticle = {
  slug: "bazi-compatibility",
  title: "BaZi Compatibility: What Two Charts Can Show You",
  category: "saju",
  description: "BaZi compatibility compares two charts: Day Masters, elements and the links between characters. A fictional pair worked through, with no score.",
  published: DATE,
  updated: DATE,
  summary:
    "BaZi compatibility sets two charts side by side and looks at how the Day Masters relate, which elements each person brings, and which characters combine or clash across the two charts. It shows where two people's patterns meet and where they pull apart. It does not give a score or a verdict, and Starlog does not turn it into one.",
  keyPoints: [
    "Compare Day Masters first, then elements, then cross-chart relations.",
    `The fictional pair here has ${PAIR_RELATIONS.length} named relations, from combinations to clashes.`,
    "No score: a clash is something to talk about, not a reason to part.",
  ],
  madeHow: {
    short: "Drafted with AI tools; both fictional charts and every cross-chart relation recomputed with the app's chart engine",
    long: `This article was drafted with AI tools. The two fictional charts, their element counts and all ${PAIR_RELATIONS.length} relations between them were computed with Starlog's chart engine, and an automated test recomputes them and fails if the article ever differs.`,
  },
  related: ["day-master-bazi", "how-to-read-a-bazi-chart", "five-elements-in-bazi", "four-pillars-of-destiny-bazi-saju"],
  sections: [
    {
      heading: "What compatibility looks at",
      body: "A BaZi compatibility reading puts two full charts next to each other. It does not compare zodiac animals alone, which share one character out of eight with everyone born in the same year.",
      blocks: [
        {
          kind: "steps",
          items: [
            { title: "Day Masters", text: "How the two people's day stems relate in the five-element cycles, and whether they form a named pair." },
            { title: "Elements", text: "What each chart has plenty of and what it lacks, and whether one person's surplus meets the other's gap." },
            { title: "Cross-chart relations", text: "Combinations, clashes, harms, breaks and punishments between a character in one chart and a character in the other." },
          ],
        },
        {
          kind: "p",
          text: "Each of these is a description. Two people with many clashes can get along well, and two with many combinations can still disagree. The value is in having words for the places where patterns meet.",
        },
      ],
    },
    {
      heading: "A fictional pair",
      body: "Person A is a fictional person born on October 3, 1999, at 20:30 in Seoul. Person B is a fictional person born on June 11, 1993, at 07:20 in Seoul. Here are both charts.",
      blocks: [
        { kind: "table", caption: "Fictional pair: A born October 3, 1999, 20:30; B born June 11, 1993, 07:20 (Seoul)", head: ["Pillar", "Person A", "Person B"], rows: pairPillarRows },
        {
          kind: "p",
          text: "A's Day Master is 戊, Yang Earth, the mountain. B's is 癸, Yin Water, rain or dew. A's year branch is 卯 (Rabbit) and B's is 酉 (Rooster).",
        },
      ],
    },
    {
      heading: "Day Masters: Yang Earth and Yin Water",
      body: "戊 and 癸 form one of the five stem combinations (天干合), a pair traditionally read as drawn to each other. In the controlling cycle Earth checks Water, so A's element shapes and contains B's.",
      blocks: [
        {
          kind: "p",
          text: "Seen through the Ten Gods, 癸 is Steady saving and housekeeping (Direct Wealth, 正財) to A, and 戊 is Rules to keep and a role to fill (Direct Officer, 正官) to B. One reading of that is that A finds something to look after in B, and B finds a steady frame in A. Another is that the frame can feel tight. Which one fits depends on the two people themselves.",
        },
      ],
    },
    {
      heading: "Every link between the two charts",
      body: `Comparing every character in A's chart with every character in B's, Starlog's engine finds ${PAIR_RELATIONS.length} named relations. They include ${relationCount("Stem combination (天干合)")} stem combinations, ${relationCount("Clash (沖)")} clashes and ${relationCount("Same character")} shared characters.`,
      blocks: [
        { kind: "table", caption: "Named relations between the fictional charts (A's character first)", head: ["Relation", "Person A", "Person B"], rows: PAIR_RELATIONS.map((row) => [...row]) },
        {
          kind: "p",
          text: "The day branches, 子 for A and 亥 for B, have no named relation; both are winter Water branches, close in nature but neither combined nor clashing. The year branches 卯 and 酉 clash, which is what a zodiac-animal chart would show, but in the full picture that is one link among many. The 戌 of A's hour pillar combines with the 卯 of B's hour pillar, and A's 戊 day stem combines with two 癸 stems in B's chart.",
        },
      ],
    },
    {
      heading: "Elements: what each person brings",
      body: "Counting the eight characters of each chart shows where the two overlap and where one fills a gap in the other.",
      blocks: [
        {
          kind: "table",
          caption: "Element counts of the fictional pair",
          head: ["Person", "Wood", "Fire", "Earth", "Metal", "Water"],
          rows: [
            ["Person A", ...elementCells(pa.elements)],
            ["Person B", ...elementCells(pb.elements)],
          ],
        },
        {
          kind: "p",
          text: "A has no Fire, and B has one. Both have three Water characters, so Water is plentiful in the pair. A has three Earth characters to B's one. A reader might say B brings a little of what A lacks, and the two share a strong Water theme, which can feel like easy understanding or like too much of the same mood.",
        },
        {
          kind: "p",
          text: "Element counts are where a two-chart reading often gets practical. If one person's chart is crowded with an element the other lacks, the two may notice that they handle the same situation in very different ways, and naming that difference can make it easier to divide tasks or simply to stop expecting the other person to react the way you would.",
        },
      ],
    },
    {
      heading: "Reading compatibility without a score",
      body: `Starlog does not reduce compatibility to a number or a verdict. A score hides the very details that are useful: which links are easy, which need care, and what each person might pay attention to. You can see each person's chart in the free [Four Pillars chart](${EN}/saju/new) and set the two side by side.`,
      blocks: [
        {
          kind: "p",
          text: "Ask the other person before entering their birth details, since a chart is personal information. And keep the reading in proportion: decisions about a relationship rest on how two people treat each other, talk and spend time together, far more than on any chart.",
        },
        { kind: "callout", tone: "caution", title: "Not a reason to stay or leave", text: "A clash between two charts is a topic for conversation and gives no reason to end a relationship, and a combination is not a promise that it lasts." },
      ],
    },
  ],
};

export const SAJU_EN: readonly GuideArticle[] = [FOUR_PILLARS, DAY_MASTER, READ_A_CHART, FIVE_ELEMENTS, ZODIAC_2027, COMPATIBILITY];
