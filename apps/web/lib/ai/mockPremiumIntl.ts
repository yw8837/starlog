import { LOVE_LEAD, WORK_LEAD, cardAt, cardIn, clause, factOf, keywordsOf, lowerFirst, sentences, termName, upperFirst } from "./mockIntl";
import type { MatchFactsEn } from "./prompts/intl/match";
import type { NewYearFactsEn } from "./prompts/intl/newyear";
import type { RelationEn } from "./prompts/intl/saju";
import { POSITION_LENS_EN, WHEN_EN, type TarotContextIntl } from "./prompts/intl/tarot";
import type {
  DeepPartAIntl, DeepPartBIntl, DeepTeaserDraftIntl, FollowUpAnswerIntl, MatchPartAIntl, MatchPartBIntl, MatchTeaserDraftIntl, NewYearPartAIntl,
  NewYearPartBIntl, NewYearPartCIntl, NewYearTeaserDraftIntl,
} from "./schemasIntl";
import { quotedInputsIntl, type IntlCard } from "./validateIntl";

/**
 * The English premium mocks (plan 2026-12-07 tasks 6.5 to 6.7): what the mock provider returns for the English 2027 reading, the
 * compatibility reading and the ten-card deep tarot. Written as a reader would want them, from the request's own computed facts,
 * and passing every English check, soft ones included (newyearIntl.test.ts). No model wrote them.
 */

// ---- the Ten Gods in plain words, by their English term (the label's bracket: "Peer strength (Companion, 比肩)") ----

/** What a pillar's Ten God puts in focus; never the label's own plain words, so a theme names the Ten God by its label alone. */
const FOCUS: Record<string, string> = {
  Companion: "your own footing and the room to do things your way",
  "Rob Wealth": "keeping pace with the people beside you, and what it costs",
  "Eating God": "the steady use of what you are good at",
  "Hurting Officer": "saying what you see, even where it bends a rule",
  "Indirect Wealth": "openings at the edges of your plans",
  "Direct Wealth": "order and upkeep, the quiet work of keeping things right",
  "Seven Killings": "demands that come from outside, and how you carry them",
  "Direct Officer": "your word and your role, and the rules around them",
  "Indirect Resource": "time alone with a question until it makes sense",
  "Direct Resource": "support you can lean on, and learning that stays",
};
const focusOf = (label: string) => FOCUS[termName(label)] ?? "your own pace";

/** The theme to watch, in a few words. */
const THEME: Record<string, string> = {
  Companion: "how much room you claim for yourself",
  "Rob Wealth": "how you share effort and credit",
  "Eating God": "how freely you use what you do well",
  "Hurting Officer": "how and when you speak up",
  "Indirect Wealth": "which openings you follow",
  "Direct Wealth": "how you keep order",
  "Seven Killings": "how you carry outside demands",
  "Direct Officer": "how you hold to your word",
  "Indirect Resource": "how you use time alone",
  "Direct Resource": "how you take in support",
};
const themeOf = (label: string) => THEME[termName(label)] ?? "how you keep your own pace";

/** What the pillar asks of the reader. */
const ASK: Record<string, string> = {
  Companion: "stand on your own feet without shutting others out",
  "Rob Wealth": "keep pace with the people around you without losing your own pace",
  "Eating God": "make and share what you are good at",
  "Hurting Officer": "say what you see, and choose when to say it",
  "Indirect Wealth": "follow openings at the edges of your plans, a few at a time",
  "Direct Wealth": "keep things in order and look after what you have",
  "Seven Killings": "rise to pressure and prove yourself, on terms you set",
  "Direct Officer": "keep your word and fill your role without taking on every role",
  "Indirect Resource": "dig into things alone until they make sense",
  "Direct Resource": "learn steadily and lean on the support around you",
};
const askOf = (label: string) => ASK[termName(label)] ?? "keep your own pace";

/** The year's title, by its stem's Ten God (2 to 11 words with "A year for"). */
const TITLE: Record<string, string> = {
  Companion: "standing on your own feet",
  "Rob Wealth": "keeping pace on your own terms",
  "Eating God": "making and sharing what you do well",
  "Hurting Officer": "saying what you see",
  "Indirect Wealth": "following the right openings",
  "Direct Wealth": "keeping things in order",
  "Seven Killings": "meeting pressure on your own terms",
  "Direct Officer": "keeping your word without overreaching",
  "Indirect Resource": "learning on your own",
  "Direct Resource": "taking in support",
};

/** A step's last sentence: why it fits the month. */
const SHORT_FOCUS: Record<string, string> = {
  Companion: "your own footing",
  "Rob Wealth": "keeping pace with others",
  "Eating God": "what you are good at",
  "Hurting Officer": "saying what you see",
  "Indirect Wealth": "openings at the edges",
  "Direct Wealth": "order and upkeep",
  "Seven Killings": "outside demands",
  "Direct Officer": "your word and your role",
  "Indirect Resource": "time alone with a question",
  "Direct Resource": "steady support",
};

// ---- the relations, in plain words ----

const realRelations = (relations: readonly RelationEn[]) => relations.filter((r) => r.type !== "Same glyph" && r.type !== "Same pillar");
/** Clash, Break, Harm and Punishment face off; "Six Harmony" is a pair that pulls together, so the words are matched whole. */
const facesOff = (type: string) => /\b(?:Clash|Break|Harm)\b|punishment/i.test(type);
const relationMeaning = (type: string) =>
  /punishment/i.test(type)
    ? "an old habit presses on itself, and the same slip is easy to make twice"
    : facesOff(type)
      ? "two parts of your life ask for different things at once, and the friction is worth noticing"
      : "two parts of you lean the same way, which makes it easy to say yes to too much";

/** How a month's or the year's pillar meets the chart, with what that means in a week. */
/** "Half Combination (半合), Fire (火)" as "Half Combination (半合) toward Fire (火)". */
const relationName = (type: string) => type.replace(/\), /, ") toward ");

function meetsChart(relations: readonly RelationEn[], subject: string): string {
  const r = realRelations(relations)[0];
  if (r) return `Against your chart, ${subject} makes a ${relationName(r.type)}${r.note ? `, ${r.note}` : ""}, so ${relationMeaning(r.type)}.`;
  if (relations.length) return `Against your chart, ${subject} repeats a glyph you already hold, so it lands on familiar ground and makes old habits easier to see.`;
  return `Against your chart, ${subject} makes no pair that binds or faces off, so its tone comes from its own two forces.`;
}

// ---- the months ----


/** A scene from an ordinary week to check each month's theme against. */
const SCENES = [
  "Check it against an ordinary weekday evening: whether you stop when the work is done, or only when you are too tired to go on.",
  "Check it against the plans you made in a burst of resolve, and which of them still feel like yours rather than a list written for someone else.",
  "Look for it in a crowded room, at a meeting or around a family table, and in whether you speak first or wait to see where the others stand.",
  "Look for it in the work you do when no one is watching, and in whether it gets the same care as the work others can see.",
  "Test it on the moment someone asks you for a favor, and on how long you take before you say yes.",
  "Test it on your evenings, and on whether they end in rest or in one more task picked up because it was close at hand.",
  "You can see it in the way you spend on small comforts, and in whether they are chosen or simply what is nearest when the day is long.",
  "You can see it in a disagreement you have put off, and in whether the delay is patience or only a way to avoid the first sentence.",
  "Notice it in your sleep, and in whether the hour you go to bed is set by you or by whatever is still on the screen.",
  "Notice it with the people who ask the most of you, and in whether you give out of care or out of habit.",
  "Watch for it in a task you started with energy and left half done, and in what it would take to finish it or let it go.",
  "Watch for it in the habits you have kept up across the months, and in which of them you want to carry on and which you are ready to set down.",
] as const;

/** One thing to try a month, each opening on its own verb. */
const STEPS = [
  "Pick one evening a week when work stops at a set hour, and keep to it even when the day runs long, so you can see what the stopping point does for the rest of the evening.",
  "Set aside twenty minutes once a week to look at the plans you carried over from last year, and drop one of them on purpose instead of letting it fade on its own.",
  "Before bed each evening, name to yourself one thing you did for yourself and one thing you did for someone else, and notice which of the two comes to mind first.",
  "Block out one morning for the task you keep pushing back, with the phone in another room and the door closed, and stop when the block ends whether or not it is finished.",
  "Ask one person you trust for an honest view of how you handle pressure, listen to the whole answer before you explain yourself, and keep the one point that stings the most in mind for a week.",
  "Walk for half an hour after a long day, without headphones or a podcast, and let the day settle on its own before you make any plans for the one after it.",
  "Clear one shelf or one folder that has been waiting for months, keep only what you still use, and notice how much lighter it feels to start the next task from a tidy place.",
  "Name the one commitment you would keep if you could keep only one, put it where you see it each morning, and let a smaller one go without apologizing for it to anyone.",
  "Cook one proper meal at home each week and eat it slowly, with no screen on the table and no work talk, as a fixed point you can count on in a busy stretch.",
  "Read back through what you agreed to over the past few weeks, mark one place where you said yes before you had thought it through, and decide what you would say to it now.",
  "Keep a short list of what drained you and what gave you energy, one line each evening, and compare the two lists at the end of the month to see which is longer.",
  "Choose one thing you finished in the past months and one you are carrying forward, put each into a single sentence on a quiet evening, and tell one person you trust what the two sentences are.",
] as const;

function monthTheme(n: NewYearFactsEn, i: number): string {
  const m = n.year.months[i]!;
  const forces = m.stemTenGod === m.branchTenGod ? `both its stem and its branch are ${m.stemTenGod}` : `its stem is ${m.stemTenGod} and its branch is ${m.branchTenGod}`;
  const focus = termName(m.stemTenGod) === termName(m.branchTenGod) ? `${focusOf(m.stemTenGod)}, on the surface and underneath` : `${focusOf(m.stemTenGod)}; underneath sits ${focusOf(m.branchTenGod)}`;
  return sentences(
    `The ${m.name} month opens at ${m.opensAt}, and to your Day Master ${forces}.`,
    i === 0 && `Until the Start of Spring (立春), the year's pillar is still the ${n.year.january.name} year of 2026.`,
    i === 1 && `It is the first month under the ${m.yearPillar} year, which begins at the Start of Spring (立春).`,
    meetsChart(m.relationsToNatal, "the month"),
    `What it puts in focus is ${focus}.`,
    SCENES[i],
    `The theme to watch is ${themeOf(m.stemTenGod)}, and whether you choose it or slide into it.`,
  );
}

const monthStep = (n: NewYearFactsEn, i: number) =>
  sentences(STEPS[i]!, `It suits a month that puts ${SHORT_FOCUS[termName(n.year.months[i]!.stemTenGod)] ?? "your own pace"} in focus.`);

const monthsOf = (n: NewYearFactsEn, from: number) => Array.from({ length: 6 }, (_, k) => ({ theme: monthTheme(n, from + k), step: monthStep(n, from + k) }));

// ---- the year ----

const titleOf = (n: NewYearFactsEn) => `A year for ${TITLE[termName(n.saju.prompt.annual.stemTenGod)] ?? "keeping your own pace"}`;
const leadsOf = (n: NewYearFactsEn) => ({
  love: n.saju.profile.loveStatus ? LOVE_LEAD[n.saju.profile.loveStatus] : undefined,
  work: n.saju.profile.workStatus ? WORK_LEAD[n.saju.profile.workStatus] : undefined,
  concern: n.saju.profile.concern,
});

export function mockNewYearTeaserIntl(n: NewYearFactsEn): NewYearTeaserDraftIntl {
  const f = n.saju.prompt;
  const a = f.annual;
  const cur = f.luck?.current;
  const jan = n.year.months[0]!;
  const { love, work, concern } = leadsOf(n);
  return {
    title: titleOf(n),
    summary: sentences(
      `In 2027 the year's pillar is the ${a.name}: to your Day Master, ${f.dayMaster.name}, its stem is ${a.stemTenGod} and its branch is ${a.branchTenGod}.`,
      meetsChart(a.relationsToNatal, "this pillar"),
      n.year.luckChange ?? (cur && `The year sits inside your 10-year Luck Pillar ${cur.name}, which runs to ${cur.to}.`),
      `Taken together, the year asks you to ${askOf(a.stemTenGod)}, and the theme to watch is ${themeOf(a.stemTenGod)}.`,
      concern
        ? `You wrote "${concern}", and the full reading answers that first, through the year's pillar rather than around it.`
        : work
          ? `${work}, the full reading looks at where your effort goes furthest and where it leaks away.`
          : love && `${love}, the full reading looks at which people let you keep your own pace.`,
      !n.check.facts.timeKnown && "Your birth time is unknown, so the reading uses six characters, without the hour pillar.",
      `For a first step, in the ${jan.name} month, before the Start of Spring (立春), notice which requests you agree to before you have looked at your week, and keep count for seven days.`,
      "The full reading goes through each month as a theme to watch and one thing to try, along with work, money, the people close to you and your daily rhythm.",
    ),
  };
}

export function mockNewYearPartAIntl(n: NewYearFactsEn): NewYearPartAIntl {
  const f = n.saju.prompt;
  const a = f.annual;
  const cur = f.luck?.current;
  const { love, work, concern } = leadsOf(n);
  const married = n.check.facts.marriage && n.saju.profile.loveStatus === "Married";
  const luckRel = realRelations(a.luckRelation)[0];

  const overview = sentences(
    `The 2027 pillar is the ${a.name}, and to your Day Master, ${f.dayMaster.name}, its stem is ${a.stemTenGod} and its branch is ${a.branchTenGod}.`,
    concern &&
      `You wrote "${concern}", so that comes first: this pillar asks you to ${askOf(a.stemTenGod)}, and with that concern the work of the year is choosing which demands deserve the effort, rather than meeting all of them.`,
    meetsChart(a.relationsToNatal, "this pillar"),
    luckRel &&
      `With the 10-year Luck Pillar you are in, it makes a ${relationName(luckRel.type)}, so the year and the ten-year stretch ${facesOff(luckRel.type) ? "pull in different directions, and choosing between them is part of the work" : "lean the same way, and their shared pull is easy to overdo"}.`,
    `Taken together, the theme of the year is ${themeOf(a.stemTenGod)}, with ${themeOf(a.branchTenGod)} running underneath.`,
    `The ${a.name} year follows the ${n.year.january.name} year of 2026, so the first weeks of 2027 still carry the old year's habits while the new pillar starts to set its own.`,
    "In practice that tends to show in ordinary weeks rather than in single big moments: in what you agree to, what you put off and what you protect.",
    "A useful picture is a week with one more request than you planned for, and the year's question is what you drop to make room for it.",
    "The answer is rarely dramatic; it is usually an evening you keep, a reply you send a day later, or a task you hand back.",
    work && `${work}, it shows in how you handle the request that lands at the end of a long day.`,
    married
      ? "Being married, it shows at home, in which chores and decisions you take on without asking whether they are yours."
      : love && `${love}, it shows in how much of your free time you give away before you keep any for yourself.`,
    "None of this is a verdict on the year; it names a pattern and leaves the answer to you.",
    "You can try a different answer to an old habit one week at a time, and a year is long enough to see which answer holds.",
    "What would you keep doing in 2027 if no one were checking?",
  );

  const luckMeet = luckRel
    ? `The ${a.name} year makes a ${relationName(luckRel.type)} with it, so the year and the ten years ${facesOff(luckRel.type) ? "pull in different directions, and part of the work is choosing which to follow" : "lean the same way, and their shared pull is easy to overdo"}.`
    : `The ${a.name} year makes no pair that binds or faces off with it, so the year adds its own weight on top of the ten-year stretch rather than pulling against it.`;
  const luck = cur
    ? sentences(
        n.year.luckChange,
        `${n.year.luckChange ? "Most of 2027" : "2027"} sits inside the 10-year Luck Pillar ${cur.name}, which runs from ${cur.from} to ${cur.to}.`,
        `Its stem brings ${cur.stemTenGod} and its branch ${cur.branchTenGod}, so these ten years ask you to ${askOf(cur.stemTenGod)}.`,
        `${cur.halves}.`,
        luckMeet,
        "The 10-year Luck Pillar sets the slower background and the year sets the nearer weather, so the two are worth reading together rather than one at a time.",
        n.year.luckChange && "The earlier pillar asked for a different kind of effort, and the first months of 2027 are a fair place to notice which old habits no longer fit the new ten years.",
        !n.check.facts.timeKnown && "Your birth time is unknown, so the start of each 10-year Luck Pillar can sit some months earlier or later than given here.",
        "In daily terms, watch the moments when the year and the ten-year stretch ask for the same thing, since those are the easiest places to overdo it.",
        "Keep a short note of those moments, one line each, and read them back after a few months.",
      )
    : sentences(
        "Your 10-year Luck Pillars are listed in the chart, and this reading stays with the year's own pillar.",
        `The ${a.name} year asks you to ${askOf(a.stemTenGod)}, and the steadiest way to use it is one habit at a time.`,
      );

  const areaWork = sentences(
    `At work, the ${a.name} year puts one thing at the center: ${focusOf(a.stemTenGod)}.`,
    "That shapes how a normal week feels more than any single project does.",
    work
      ? `${work}, the scene to watch is the point in a busy week when one more request lands and you take it on before you check what it pushes aside.`
      : "The scene to watch is the point in a busy week when one more request lands and you take it on before you check what it pushes aside.",
    "When the pace is yours to set, you tend to do your best work in short, clear blocks; when someone else sets it, the same effort tends to wear you down faster.",
    `The theme for the year at work is ${themeOf(a.stemTenGod)}, and it shows less in big decisions than in the small yes you give without thinking.`,
    "This reading does not say how a project turns out; it points at where your effort is easiest to overspend.",
    "Try this once a week: before you agree to a fresh piece of work, write down what it pushes aside, and read that line before you answer.",
    "Kept up, those lines make a plain record of where your time actually goes, and the record is easier to trust than a feeling at the end of a tiring week.",
  );

  const areaMoney = sentences(
    "Money in 2027 is a matter of flow and habit rather than sums: what comes in through your own effort, what leaves through small comforts, and what you keep without noticing.",
    `The year's pull is toward ${themeOf(a.stemTenGod)}, and money tends to follow that pull, going where your attention and your obligations already are.`,
    work
      ? `${work}, the scene to check is the end of a month, when you look at what went out and see how much of it was chosen and how much simply slipped through.`
      : "The scene to check is the end of a month, when you look at what went out and see how much of it was chosen and how much simply slipped through.",
    "The theme to watch is the gap between what you plan to keep and what you actually keep, not the size of either.",
    "Try this: on one quiet evening a month, list the costs you chose and the ones that crept in, and pick a single habit to keep an eye on.",
    "This is a habit to look at, not a sum to reach, and it works the same whatever your income is.",
    "A reading cannot say what you earn in 2027; it can only point at where your money habits and the year's theme meet.",
  );

  const areaRelations = sentences(
    `With the people close to you, the ${a.name} year makes ${themeOf(a.branchTenGod)} easier to see, mostly in small moments rather than big conversations.`,
    "You tend to show care by doing things rather than saying them, so a quiet stretch from you can read as distance when it is only focus.",
    married
      ? "Being married, the same pattern shows at home, and the marriage is the easiest place to say plainly what you need instead of waiting for it to be noticed."
      : love
        ? `${love}, notice which people let you keep your own pace and which ones you keep pace for, often without being asked.`
        : "Notice which people let you keep your own pace and which ones you keep pace for, often without being asked.",
    !married && n.check.facts.marriage && "If marriage comes up between you this year, talking through ordinary days, who needs quiet when and how chores are shared, says more than the bigger plans.",
    "The theme to watch is how much of your free time goes to others before any of it goes to you, and whether that balance is one you chose.",
    "Try this: once a month, tell one close person in a single plain sentence what pace you need from them, and ask what pace they need from you.",
    "It is a small exchange, but it saves a lot of guessing on both sides, and it keeps a busy week from being read as a cold one.",
    "Close people tend to meet the version of you that is already tired, so it is worth saving some of the warmer version for them.",
  );

  const areaHealth = sentences(
    "For your body and daily rhythm, the year is about sleep and meals, and about moving and resting, and about noticing when one of them quietly gives way to the others.",
    `With ${themeOf(a.stemTenGod)} in focus, the first thing to slip is usually the hour you go to bed, because the day's demands spill into the evening.`,
    work
      ? `${work}, check it against the end of a long day: whether you stop when the work is done or only when you are worn out.`
      : "Check it against the end of a long day: whether you stop when the work is done or only when you are worn out.",
    "The theme to watch is rhythm rather than effort, since a steady pattern of rest tends to carry you further than a burst of discipline.",
    "Try this: pick a fixed hour to put the screen away on most evenings, and take a short walk after the longest day of each week.",
    "If a week runs long, keep the walk and drop something else, because the walk is the part that holds the rest in place.",
    "This reading looks at habits only, so anything about your body that worries you is a question for a doctor rather than for the chart.",
  );

  return {
    title: titleOf(n),
    overview: { body: overview },
    luck: { body: luck },
    areas: { work: { body: areaWork }, money: { body: areaMoney }, relations: { body: areaRelations }, health: { body: areaHealth } },
  };
}

export function mockNewYearPartBIntl(n: NewYearFactsEn): NewYearPartBIntl {
  return { firstHalf: monthsOf(n, 0) };
}

export function mockNewYearPartCIntl(n: NewYearFactsEn): NewYearPartCIntl {
  const a = n.saju.prompt.annual;
  const months = n.year.months;
  const { concern } = leadsOf(n);
  const feb = months[1]!;
  const dec = months[11]!;
  const jan = months[0]!;

  // the year's thread across the months, with no month singled out (review M9)
  const closing = sentences(
    "Read as one line, the twelve months make a single thread, each month a step along it.",
    `The thread starts in the ${jan.name} month, still under the ${n.year.january.name} year, runs under the ${a.name} year from the ${feb.name} month on, and ends with the ${dec.name} month.`,
    `Along the way the year keeps coming back to ${themeOf(a.stemTenGod)}, so each month adds a little to the same question instead of opening a new one.`,
    "What one month starts, the next tends to test, and a step kept for a few months usually says more than any single month does.",
    "None of the twelve is better or worse than another; each asks a different question, and the year is the sum of how you answer them.",
    "Read the twelve together once, at the start, and then one at a time as each month opens, because the step matters more than the reading.",
    concern && `You wrote "${concern}", and across the twelve months the steadiest answer to it is the same small step repeated, not one big resolution.`,
    "If you keep only one habit from this reading, keep the one that protects your evenings, since that is where the year's demands show first.",
  );

  return {
    secondHalf: monthsOf(n, 6),
    closing: { body: closing },
    observation: {
      body: sentences(
        `In the ${jan.name} month, before the Start of Spring (立春), notice whether the end of your working day is set by the clock or by how tired you are, and note which it was on three evenings.`,
        "That small sign shows, early on, which way the year's habits are leaning.",
      ),
    },
    followUps: ["How do I meet the year's demands without overworking?", "How do the months build on each other?"],
  };
}

// ---- compatibility (task 6.6): the two charts, then four themes for the year ----

/** The ground each relationship shares day to day: where its scenes and its standing arrangement are set. */
const MATCH_SCENES: Record<MatchFactsEn["relation"], { shared: string; scene: string; close: string; standing: string }> = {
  lover: {
    shared: "messages and time together",
    scene: "an evening out that one of you treats as settled and the other as still open",
    close: "a change made without asking, a reply that takes longer than usual, or a tired evening that turns short",
    standing: "a fixed evening each week that neither of you has to arrange",
  },
  crush: {
    shared: "messages and the times your paths cross",
    scene: "a message that sits unanswered for a day, read by one of you as nothing and by the other as something",
    close: "a reply that takes longer than usual, a joke that lands on a tired day, or a change of tone in a short message",
    standing: "one easy, regular reason to talk that neither of you has to invent",
  },
  spouse: {
    shared: "the running of the home",
    scene: "a weekday evening when the bills and the chores both need deciding at once, along with the week's arrangements",
    close: "a household task done differently without a word, a decision made without asking, or a quiet evening read as a cold one",
    standing: "a short weekly sit-down about the household that neither of you has to call",
  },
  friend: {
    shared: "messages and get-togethers",
    scene: "a get-together arranged in a quick message, which one of you takes as fixed and the other as a maybe",
    close: "a change made without asking, a reply that takes longer than usual, or a joke that lands on a tired day",
    standing: "a standing get-together once a month that neither of you has to organize",
  },
  coworker: {
    shared: "meetings and shared tasks",
    scene: "a shared task where one of you wants the outline agreed first and the other wants to start and adjust along the way",
    close: "a file changed without a word, a reply that takes longer than usual, or a comment in a meeting that lands harder than it was meant",
    standing: "a ten-minute check at the start of each shared task that neither of you has to ask for",
  },
  family: {
    // match.ts: "for family a meal together or a phone call" (review vf4 E2)
    shared: "meals together and phone calls",
    scene: "a meal together where one of you plans how it goes and the other wants room to drift",
    close: "a family arrangement changed without asking, a call that goes unreturned, or an old remark that still stings",
    standing: "a regular call at a fixed hour that neither of you has to arrange",
  },
};

/** How the other person tends to come across to the reader, by the Ten God they are to the reader. */
const SEEN_FROM_ME: Record<string, string> = {
  Companion: "an equal standing level with you, so neither of you leads by default",
  "Rob Wealth": "someone keeping pace beside you, so effort and credit between you are easy to count",
  "Eating God": "someone whose company draws out what you do well",
  "Hurting Officer": "someone around whom you say what you see, quickly and plainly",
  "Indirect Wealth": "someone who widens your field, so openings and side projects come up between you",
  "Direct Wealth": "someone you look after in practical ways, often before you are asked",
  "Seven Killings": "someone whose requests can sound firmer than intended",
  "Direct Officer": "a standard to meet, so those expectations get taken seriously, sometimes more seriously than they are meant",
  "Indirect Resource": "a quiet source of ideas, so time apart to think matters as much as time side by side",
  "Direct Resource": "the support you lean on, a source of advice and care close at hand",
};
/** How the reader tends to come across to the other person, by the Ten God the reader is to them. */
const SEEN_BY_THEM: Record<string, string> = {
  Companion: "you stand level with them, and neither of you leads by default",
  "Rob Wealth": "you keep pace beside them, which makes effort and credit easy to count",
  "Eating God": "your company tends to draw out what they do well",
  "Hurting Officer": "you tend to say plainly what you see, and your remarks land with more edge than you intend",
  "Indirect Wealth": "you widen their field, and openings come up around you",
  "Direct Wealth": "you tend to be the steady, practical side, the one who sees to upkeep",
  "Seven Killings": "your requests can sound firmer than you intend",
  "Direct Officer": "your expectations get taken seriously, sometimes more seriously than you mean them",
  "Indirect Resource": "you bring quiet ideas and need time apart to think",
  "Direct Resource": "you tend to be the support they lean on",
};

/** How the two Day Masters meet (prompts/intl/match.ts meetingEn): who feeds or trims whom. */
type MeetingKind = "fed" | "feeding" | "trimmed" | "trimming" | "same";
const meetingKind = (meeting: string): MeetingKind =>
  /same element/.test(meeting) ? "same" : /feeds yours/.test(meeting) ? "fed" : /Day Master feeds/.test(meeting) ? "feeding" : /trims \(presses on\) yours/.test(meeting) ? "trimmed" : "trimming";

const MEETING_DAILY: Record<MeetingKind, (who: string) => string> = {
  fed: (who) => `${who} tends to supply what keeps you going, and that kind of support is easy to take for granted`,
  feeding: (who) => `you tend to be the one who supplies energy and attention to ${who}, and it is easy to give more than you notice`,
  trimmed: (who) => `${who} tends to shape and sharpen you, which reads as useful pressure when you are rested and as being corrected when you are tired`,
  trimming: (who) => `you tend to be the one who shapes and corrects, and your remarks reach ${who} with more weight than you intend`,
  same: () => "you recognize each other's ways quickly, and you share the same blind spots too",
};
/** The first temperament check (the second sits in the day branches section). */
const CHECK_DM: Record<MeetingKind, (who: string) => string> = {
  fed: (who) => `If time with ${who} tends to leave you steadier than before, this fits; if it mostly leaves you drained, it reads less well.`,
  feeding: (who) => `If you tend to notice what ${who} needs before it is said, this fits; if the giving mostly runs the other way, it reads less well.`,
  trimmed: (who) => `If a remark from ${who} tends to make you sharpen your own view, this fits; if such remarks mostly pass you by, it reads less well.`,
  trimming: (who) => `If your suggestions tend to land as corrections even when you mean them lightly, this fits; if ${who} takes them in stride, it reads less well.`,
  same: () => "If you tend to spot each other's habits before anyone else does, this fits; if your ways seem far apart, it reads less well.",
};
const CLASH_DM: Record<MeetingKind, (who: string) => string> = {
  fed: (who) => `Where you tend to clash on this is the balance of giving: ${who} often supplies more than gets noticed, and a thanks left unsaid can read as taking it for granted.`,
  feeding: (who) => `Where you tend to clash on this is the balance of giving: you often supply more than ${who} notices, and the gap turns sour if it is never named.`,
  trimmed: (who) => `Where you tend to clash on this is pace and say: suggestions from ${who} can land as instructions, and your quiet way of going along can read as agreement when it is only habit.`,
  trimming: (who) => `Where you tend to clash on this is pace and say: your suggestions can land as instructions, and a quiet answer from ${who} can read as agreement when it is only habit.`,
  same: () => "Where you tend to clash on this is that you want the same thing in the same way, so neither of you steps back to give the other room.",
};

const ELEMENT_GIFT: Record<string, string> = {
  Wood: "a push to start and grow things",
  Fire: "warmth and a quick, visible energy",
  Earth: "steadiness and a sense of holding the ground",
  Metal: "clear lines and decisions that stay made",
  Water: "a flexible pace that finds a way around obstacles",
};
const ELEMENT_EXCESS: Record<string, string> = {
  Wood: "both of you start things readily, and fewer of them get finished",
  Fire: "both of you run warm and quick, and a small spark between you grows fast",
  Earth: "both of you hold your ground, and neither moves first",
  Metal: "both of you like clear lines, and a disagreement between you hardens fast",
  Water: "both of you think a lot before acting, and decisions drift while each waits for the other",
};
const ELEMENT_LACK: Record<string, string> = {
  Wood: "starting something new is a step neither of you takes by default",
  Fire: "warmth has to be shown on purpose, since neither of you shows it by default",
  Earth: "neither of you naturally holds the middle ground",
  Metal: "clear decisions have to be made on purpose",
  Water: "pausing to reflect is a step neither of you takes by default",
};

/** The two day branches' relation, by its name before the bracket. */
const CLOSE_SEATS: Record<string, string> = {
  "Six Harmony": "a pair that pulls together, where the closest seats settle into each other easily, sometimes so easily that small things go unsaid",
  "Half Combination": "two seats leaning toward the same element, so you drift in the same direction without discussing it",
  Clash: "two seats that face each other, where two habits pull opposite ways at close quarters and the friction shows in shared space",
  Harm: "a quieter friction, where small habits rub at close quarters and a minor slight is easy to read as a bigger one than it is",
  Break: "a pair that unsettles shared routines, where an arrangement made at close quarters comes undone more easily than either of you intends",
  Punishment: "a pair that presses on itself, where the same small friction is easy to repeat, often in the same words",
  "Same glyph": "the same seat on both sides, where familiar habits are mirrored and each of you is easy to read and hard to surprise",
};
const closeSeat = (type: string) => CLOSE_SEATS[type.replace(/\s*\(.*$/, "")] ?? "a link between the two closest seats, named and nothing more";
const CHECK_FRICTION = "If small irritations between you tend to outlast whatever started them, this fits; if they pass by the next morning, it reads less well.";
const CHECK_EASE = "If you tend to slip into the same routine without discussing it, this fits; if every arrangement between you needs talking over, it reads less well.";
const CHECK_NONE = "If the two of you tend to need a reason to spend time side by side, this fits; if closeness comes without effort, it reads less well.";

const whoOf = (m: MatchFactsEn) => m.label || "the other person";
const whoseOf = (m: MatchFactsEn) => (m.label ? `${m.label}'s` : "the other person's");
/** A facts sentence with "the other person's" as the reader calls them. */
const asCalled = (m: MatchFactsEn, text: string) => text.replace(/\bthe other person's/g, whoseOf(m)).replace(/\bThe other person's/g, upperFirst(whoseOf(m)));
const wordOf = (label: string) => label.replace(/\s*\(.*$/, "");
const listEn = (items: readonly string[]) => (items.length <= 1 ? (items[0] ?? "") : `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`);
const yearIn = (text: string | null | undefined) => /\d{4}/.exec(text ?? "")?.[0];
/** The Ten Gods the months ahead lean toward most: "Sharing through rivalry (Rob Wealth, 劫財): 2 of the 12 months" → its label. */
const topTenGods = (tally: readonly string[]) => {
  const count = (line: string) => Number(/(\d+) of the 12 months$/.exec(line)?.[1] ?? 0);
  const most = count(tally[0] ?? "");
  return tally.filter((line) => count(line) === most).slice(0, 2).map((line) => line.replace(/:\s*\d+ of the 12 months$/, ""));
};

function matchGround(m: MatchFactsEn) {
  const p = m.pair;
  const who = whoOf(m);
  const types = p.dayBranches.map((r) => r.type);
  const fills = p.elements.partnerFillsMine.length
    ? `${who} has ${listEn(p.elements.partnerFillsMine)}, which your chart lacks`
    : p.elements.mineFillsPartner.length
      ? `you have ${listEn(p.elements.mineFillsPartner)}, which ${whoseOf(m)} side lacks`
      : undefined;
  return {
    p,
    who,
    whose: whoseOf(m),
    kind: meetingKind(p.dayMasters.meeting),
    meeting: asCalled(m, p.dayMasters.meeting),
    scene: MATCH_SCENES[m.relation],
    types,
    fills,
    friction: types.some(facesOff),
  };
}

export function mockMatchTeaserIntl(m: MatchFactsEn): MatchTeaserDraftIntl {
  const g = matchGround(m);
  const p = g.p;
  const brings = p.elements.partnerFillsMine[0];
  const gives = p.elements.mineFillsPartner[0];
  return {
    summary: sentences(
      `Picture ${m.me.prompt.dayMaster.image} beside ${m.partner.dayMaster.image}: that is your Day Master, ${p.dayMasters.me}, next to ${g.whose}, ${p.dayMasters.partner}.`,
      g.meeting,
      `In daily terms, ${MEETING_DAILY[g.kind](g.who)}.`,
      g.types.length
        ? `Between your two day branches, the closest seats in each chart, ${g.types.length === 1 ? "sits" : "sit"} ${listEn(g.types)}, and ${g.types[0]} is ${closeSeat(g.types[0]!)}.`
        : "Your two day branches, the closest seats in each chart, make no relation by name, so closeness between you is something built on purpose.",
      brings
        ? `${upperFirst(g.who)} has ${brings}, which your chart lacks, and brings with it ${ELEMENT_GIFT[wordOf(brings)]}.`
        : gives && `You have ${gives}, which ${g.whose} side lacks, and bring with it ${ELEMENT_GIFT[wordOf(gives)]}.`,
      m.concern && `You wrote "${m.concern}", and the full reading answers it first, through how your two ways of doing things meet.`,
      "Two people can read the same moment from different seats, and most of what follows is about seeing which seat each of you is in.",
      "This week, pick one small shared arrangement, give it a clear time and a clear owner, and see whether having it fixed changes how it goes.",
      "The full reading sets your two charts side by side, then four themes for the year: where you tend to clash and how to treat each other.",
      "None of it is a verdict on the two of you; it names patterns and leaves the choices with you.",
    ),
  };
}

export function mockMatchPartAIntl(m: MatchFactsEn): MatchPartAIntl {
  const g = matchGround(m);
  const p = g.p;
  const me = m.me.prompt;
  const stem = p.dayMasters.stems[0];
  const polarity =
    me.dayMaster.polarity !== m.partner.dayMaster.polarity
      ? `Yours is a ${me.dayMaster.polarity} stem and ${g.whose} a ${m.partner.dayMaster.polarity} one, so one of you tends to act outward and the other inward, which often makes for an easy split of roles.`
      : me.dayMaster.polarity === "yang"
        ? "Both are yang stems, so both of you tend to act outward and early, and the question between you is often who goes first."
        : "Both are yin stems, so both of you tend to work inward and wait, and the question between you is often who speaks first.";

  const dayMasters = sentences(
    `Your Day Master is ${p.dayMasters.me}, ${me.dayMaster.image}, and ${g.whose} is ${p.dayMasters.partner}, ${m.partner.dayMaster.image}.`,
    `Put side by side, the two make one picture, ${me.dayMaster.image} beside ${m.partner.dayMaster.image}, two different kinds of presence in one scene.`,
    polarity,
    g.meeting,
    `In daily terms, ${MEETING_DAILY[g.kind](g.who)}.`,
    `What ${g.who} is to you reads as ${lowerFirst(p.dayMasters.partnerIsToMe)}: ${SEEN_FROM_ME[termName(p.dayMasters.partnerIsToMe)] ?? "a presence you read in your own way"}.`,
    `What you are to ${g.who} reads as ${lowerFirst(p.dayMasters.meIsToPartner)}: ${SEEN_BY_THEM[termName(p.dayMasters.meIsToPartner)] ?? "a presence read in a way of its own"}.`,
    "The two directions are not mirror images, so it helps to remember that each of you reads the other from a different seat.",
    stem
      ? `Your two Day Masters also make a ${stem.type}${stem.note ? `, ${stem.note}` : ""}, so alongside everything else there is ${/Combination|合/.test(stem.type) ? "a steady pull toward each other" : "a push and pull between your two ways of starting things"}.`
      : "Your two Day Masters make no stem relation by name, so what passes between them comes down to how their elements meet.",
    m.concern &&
      `You wrote "${m.concern}", and this is where that shows first: when one of you treats an arrangement as settled and the other treats it as still open, the difference in your two ways of doing things does the rest.`,
    m.relation === "spouse" && "For a married couple, this reading looks at daily life now, and the marriage is read only as the ground you share at present.",
    `In ${g.scene.shared}, it tends to look like this: ${g.scene.scene}.`,
    `A chart shows a temperament, not a present mood, so what ${g.who} feels or intends is not something this reading can state.`,
    CHECK_DM[g.kind](g.who),
    "Say out loud, once, which of you usually sets the pace between you, and ask whether that still suits you both.",
  );

  const el = p.elements;
  const elements = sentences(
    `Counted on each stem and each branch's main glyph, with hidden stems left out, your chart holds ${listEn(Object.entries(el.me).map(([e, n]) => `${e} ${n}`))}.`,
    `On your side the most is ${listEn(me.elements.most.map((line) => line.replace(/\s+\d+$/, "")))}${me.elements.missing.length ? `, and ${listEn(me.elements.missing)} ${me.elements.missing.length === 1 ? "is" : "are"} missing` : ", and no element is missing"}.`,
    `${upperFirst(g.whose)} side leans toward ${listEn(el.partnerMost)}, with the least of ${listEn(el.partnerFewest)}.`,
    ...el.partnerFillsMine.map((e) => `${upperFirst(g.who)} has ${e}, which your chart lacks, and brings with it ${ELEMENT_GIFT[wordOf(e)]}.`),
    !el.partnerFillsMine.length &&
      (me.elements.missing.length
        ? `What your chart lacks, ${g.whose} side lacks too, so that gap stays for you both to find elsewhere.`
        : `Your chart holds every element, so nothing on ${g.whose} side fills a gap in yours.`),
    el.mineFillsPartner.length
      ? el.mineFillsPartner.map((e) => `You have ${e}, which ${g.whose} side lacks, and bring with it ${ELEMENT_GIFT[wordOf(e)]}.`).join(" ")
      : `In turn, every element you hold also shows on ${g.whose} side, so what you bring is more of what is already there rather than something new.`,
    el.bothMost.length > 0 && `You both have the most ${listEn(el.bothMost)}, so ${el.bothMost.map((e) => ELEMENT_EXCESS[wordOf(e)]).join(", and ")}.`,
    el.bothMissing.length
      ? `You both lack ${listEn(el.bothMissing)}, so ${el.bothMissing.map((e) => ELEMENT_LACK[wordOf(e)]).join(", and ")}.`
      : "No element is missing from both charts, so between you every element shows up somewhere.",
    "What one of you lacks, the other often supplies without trying, and that is easy to miss because it looks like personality rather than something the two charts make together.",
    "Where an element runs low on one side, that side tends to look for it in other people, which is part of why some habits between you feel familiar and others feel foreign.",
    `In ${g.scene.shared}, this shows less in big moments than in small habits: who reaches for the calendar first, who answers quickly, and who waits to see.`,
    "Neither pattern is a flaw; each is an element doing what it does, and naming it out loud takes most of the sting away.",
    "Counts like these describe a starting mix rather than a limit, and both of you draw on every element in daily life whatever the numbers say.",
    "Try handing one small task to whichever of you has more of what it needs, the quick starter for something new and the steady one for upkeep, and see how it lands.",
  );

  const seat = "The day branch is the seat closest to you in each chart, the one usually read for the people you share a home, a desk or a routine with.";
  const meetVsSit =
    "Where the Day Masters show how your two ways of doing things meet, the day branches show what happens when you are simply around each other for a long stretch.";
  const byName = `In this reading the day branches are read by the relation between them only, so nothing more of ${g.whose} chart is named here.`;
  const weather = sentences(
    "A useful way to hold it is as weather between two seats rather than as a trait of either person: it describes the space between you, and neither of you owns it.",
    "Read this way, the day branches answer a narrow question: what it is like to share a room, a schedule or a table for hours at a time.",
    "That is why the same two people can work well in short bursts and find long stretches harder, or the reverse.",
  );
  const pillars = g.types.length
    ? sentences(
        seat,
        `Between your day branch and ${g.whose}, the facts name ${listEn(g.types)}.`,
        ...p.dayBranches.map((r) => `${r.type}${r.note ? `, ${r.note},` : ""} is ${closeSeat(r.type)}.`),
        meetVsSit,
        "It is the difference between agreeing on how to do something and sharing the room while it gets done.",
        byName,
        `In ${g.scene.shared} it shows in small things: ${g.scene.close}.`,
        g.friction
          ? "The closer the quarters, the more these small things add up, which is why a long day side by side can feel harder than a short one."
          : "The ease is real, and it also means small things can go unsaid for longer than is good for either of you.",
        weather,
        g.friction ? CHECK_FRICTION : CHECK_EASE,
        "Choose one shared routine and say plainly who does which part, so the closest seats have less to rub against.",
      )
    : sentences(
        seat,
        `Between your day branch and ${g.whose}, the facts name no relation: no pull and no friction at the closest seats.`,
        "That plain distance is its own arrangement: neither of you is drawn into the other's habits by default, so closeness is something you build on purpose rather than something that simply happens.",
        meetVsSit,
        byName,
        `In ${g.scene.shared} it shows as room rather than friction: small slips tend to pass without much weight, and a warm moment tends to need a reason.`,
        "Distance of this kind is easy to mistake for coolness, when it is only the absence of a pull.",
        weather,
        "The upside is that neither of you trips over the other's habits much, and the effort between you can go into what you choose together.",
        CHECK_NONE,
        "Choose one small shared routine to build on purpose, and give it a regular place in the week.",
      );

  const cur = me.luck?.current;
  const from = yearIn(cur?.from);
  const to = yearIn(cur?.to);
  const luck = sentences(
    cur && `Your 10-year Luck Pillar now is ${cur.name}${from && to ? `, which runs from ${from} to ${to}` : ""}.`,
    cur && `Its stem brings ${lowerFirst(cur.stemTenGod)} and its branch ${lowerFirst(cur.branchTenGod)}, so these ten years ask you to ${askOf(cur.stemTenGod)}.`,
    cur && meetsChart(cur.relationsToNatal, "this pillar"),
    cur && "One view reads it in two five-year halves, the stem leading first and the branch after, though that is a view and not a rule.",
    cur && "In daily terms, that shows less in big moments than in what you agree to, what you put off and what you protect.",
    !cur && "Your 10-year Luck Pillars are listed in your chart, and this section stays with what the two charts share.",
    ...p.luck.changes.map((c) => c.replace(/^In (\d{4}), your chart moves into the 10-year Luck Pillar /, "In $1, your chart moves into the next 10-year Luck Pillar, ")),
    p.luck.changes.length
      ? "So part of this stretch is a handover from one ten-year background to the next, and old habits that no longer fit tend to show first."
      : cur && "Your chart stays in this 10-year Luck Pillar for at least three more years, so the patterns in this reading have room to settle on your side.",
    p.luck.partner && asCalled(m, p.luck.partner),
    p.luck.partner &&
      (/stays the same/.test(p.luck.partner)
        ? "A steady background on that side gives the patterns between you room to settle."
        : "A change of background on one side tends to show as a shift in priorities, which is worth allowing for rather than reading as a shift between you."),
    ...p.luck.sharedYears.map((line) => asCalled(m, line)),
    p.luck.sharedYears.length
      ? "A year that meets both day branches stirs the closest seats on both sides at once, which makes it a year to talk about shared routines early rather than late."
      : "None of the next three years meets both day branches, so no single year adds an extra stir at the closest seats.",
    "These are phases to read, not verdicts: a ten-year background sets the slower weather, and a year that stirs both day branches only marks when the same ground moves on both sides.",
    "What one of you is carrying in a given stretch shapes how much room there is for the other, which is easy to forget when both of you are busy.",
    "The ten-year backgrounds and the closest seats are worth reading together, the first for the slow tone of a stretch and the second for how a shared day feels.",
    "Talk once about what each of your ten-year backgrounds asks of you right now, and listen without trying to settle anything.",
  );

  return { dayMasters: { body: dayMasters }, elements: { body: elements }, pillars: { body: pillars }, luck: { body: luck } };
}

export function mockMatchPartBIntl(m: MatchFactsEn): MatchPartBIntl {
  const g = matchGround(m);
  const p = g.p;
  const el = p.elements;
  const cur = m.me.prompt.luck?.current;
  const shared = yearIn(p.luck.sharedYears[0]);

  const dayMastersTheme = {
    clash: sentences(
      g.meeting,
      `What each is to the other runs both ways: ${lowerFirst(p.dayMasters.partnerIsToMe)} for you, and ${lowerFirst(p.dayMasters.meIsToPartner)} for ${g.who}.`,
      CLASH_DM[g.kind](g.who),
      "Neither of you is wrong in these moments; you are reading the same moment from two different seats.",
      `Check it against ${g.scene.scene}.`,
      "If the friction shows up there, it comes from how the two Day Masters meet rather than from a fault in either of you.",
    ),
    care: "Agree on who sets the pace for one shared arrangement at a time, and say it in a single plain sentence. Then let that choice stand without adjusting it, even when you would have done it another way, and talk it over only once it is done.",
  };

  const elementsTheme = {
    clash: sentences(
      el.bothMost.length
        ? `You both have the most ${listEn(el.bothMost)}, so ${el.bothMost.map((e) => ELEMENT_EXCESS[wordOf(e)]).join(", and ")}.`
        : el.bothMissing.length
          ? `You both lack ${listEn(el.bothMissing)}, so ${el.bothMissing.map((e) => ELEMENT_LACK[wordOf(e)]).join(", and ")}.`
          : "No element piles up or goes missing on both sides at once, so the friction here comes from difference rather than sameness.",
      g.fills && `${upperFirst(g.fills)}.`,
      "Where you tend to clash on this theme is the moment one of you moves and the other was still weighing it up, which reads as being rushed on one side and as being left waiting on the other.",
      "Check it against the last arrangement that stalled between you, and whether it stalled over a real disagreement or over two people each waiting for the other to move.",
      "A small example is a choice that sits open for days because each of you assumes the other has it in hand.",
      "The element one of you brings is a second thing to look at: whether it gets used, or simply goes unnoticed because it looks like habit.",
    ),
    care: "Name one kind of decision that the quicker of you makes alone, without waiting, and one that you always make together. Let the element the other lacks lead where it helps, say thanks when it does, and swap the roles now and then.",
  };

  const branchesTheme = {
    clash: sentences(
      g.types.length
        ? `Your two day branches, the closest seats, make ${listEn(g.types)}, and ${g.types[0]} is ${closeSeat(g.types[0]!)}.`
        : "Your two day branches make no relation by name, so the closest seats stay at a plain distance.",
      g.friction
        ? `Where you tend to clash on this is shared space and shared time, in small things like ${g.scene.close}, each read as more than it is.`
        : g.types.length
          ? "Where you tend to clash on this is the ease itself: small things go unsaid because the routine runs smoothly, until one of them matters."
          : "Where you tend to clash on this is distance: with no pull at the closest seats, a quiet stretch can read as coolness when it is only room.",
      g.friction
        ? "The friction belongs to the space between the two seats, not to either person, which is worth saying out loud when it shows."
        : g.types.length
          ? "That ease is worth protecting, and the way to protect it is to say the small things while they are still small."
          : "Closeness here is built rather than given, which is less a problem than a plain fact to work with.",
      "This theme is about time spent side by side more than about decisions, which is why it shows most on long days and in shared space.",
      !g.types.length && "With no pull at the closest seats, warmth between you depends on what you choose to do together rather than on habit.",
      !g.types.length && "That is a quieter arrangement than most, and it suits people who like a clear line between shared time and their own.",
      `Check it against ${
        g.friction
          ? "the last small slight between you and how long it lasted"
          : g.types.length
            ? "the last time something went unsaid between you, and how long it took to surface"
            : "the last stretch when you went a while without real contact, and whether either of you noticed it as distance"
      }.`,
    ),
    care: g.friction
      ? "Pick one shared routine and agree who does which part, then leave the parts alone for a while. When a small slight stings, ask about it the same day, in one plain question and a calm voice, before it grows into a story."
      : "Pick one small thing each week to say out loud that would usually go unsaid, a thanks or a request. Ask the other the same question once a month, and listen to the whole answer before you reply or explain.",
  };

  const top = topTenGods(p.yearAhead.tenGods);
  const yearTheme = {
    clash: sentences(
      `Counted month by month, ${lowerFirst(p.yearAhead.withBoth.replace(/\.$/, ""))}${top.length ? `, and the stems of the months ahead lean most toward ${listEn(top.map(lowerFirst))} for you` : ""}.`,
      shared
        ? `On the scale of years, ${shared} is the one that meets both day branches, which makes it a year to talk about shared routines early.`
        : "None of the next three years meets both day branches, so the year ahead carries no extra stir at the closest seats.",
      cur && `On your side the slower background is ${cur.name}${p.luck.changes.length ? ", with a change to the next ten-year pillar within three years" : ""}.`,
      p.luck.partner && asCalled(m, p.luck.partner),
      "Where you tend to clash on this theme is timing: one of you can be settling into a long stretch while the other is between two, and the same request can land at an easy moment for one of you and a crowded moment for the other.",
      "Check it against the next stretch when both of you are busy at once, and whether you each say so or simply go quiet.",
    ),
    care: "Set one short check-in a month, at the same hour each time, to say what each of you is carrying. Keep it to ten minutes, end it by agreeing on one small thing you can do for each other, and leave the rest for the next one.",
  };

  const together = sentences(
    `${g.meeting.replace(/\.$/, "")}${g.fills ? `, and ${g.fills}` : ""}, so words and acts that respect each other's pace and leave room for each other's strengths tend to land well.`,
    "Say what you need from an arrangement before you say how it should go, so the other one can fill in the how.",
    "Ask one plain question instead of dropping three hints when something is unclear.",
    "Name the practical part the other one carried, out loud and on the same day.",
    "Leave one decision a week fully to the other one, and let it stand as it is.",
    "Offer a clear time rather than an open one when you suggest doing something together.",
    "Answer a short message with a short reply, even when the full answer needs more time.",
    "Mention one thing the other one does well in plain words, without a but after it.",
    "Give a heads-up before a change rather than an explanation after it.",
    "Make promises small enough to hold on a tired day, and hold the ones you make.",
    m.relation === "spouse" && "Within the marriage, plain thanks for the practical load is one of the words that lands best.",
  );

  const avoid = sentences(
    `${g.types.length ? `${listEn(g.types)} ${g.types.length === 1 ? "sits" : "sit"} between your day branches` : "Your day branches make no relation by name"}${
      el.bothMost.length ? `, and you both have the most ${listEn(el.bothMost)}` : el.bothMissing.length ? `, and you both lack ${listEn(el.bothMissing)}` : ""
    }, so the things that tend to clash are small and close at hand.`,
    "Changing an arrangement without asking tends to clash with how the other one holds it.",
    "Ask first instead, in one short message, even when the change seems minor.",
    "Going quiet when something stings tends to read as distance.",
    "Say it the same day instead, briefly, and leave room for a reply.",
    "Correcting the details of what the other one already did tends to land as a judgment on them.",
    "Thank them for the part that is done instead, and suggest one change for next time.",
    "Bringing up an old grievance in the middle of a new disagreement tends to turn one problem into two.",
    "Stay with the matter at hand instead, and set a separate time for the older one if it still matters.",
    "Answering a request with a list of everything else you are doing tends to read as a refusal.",
    "Give a plain yes, no or not yet instead, with one line about why.",
  );

  return {
    themes: [dayMastersTheme, elementsTheme, branchesTheme, yearTheme],
    together: { body: together },
    avoid: { body: avoid },
    action: {
      body: `Set up ${g.scene.standing}, starting this week, and treat it as fixed rather than as something to arrange each time. Keep it small enough to happen on a busy week, and let it run for a while before you judge how it is going.`,
    },
    observation: {
      body: "Notice, over the coming weeks, which of you moves first when an arrangement needs settling, and how the other one responds to it. That small sign shows whether the pace between you is chosen or simply habit. If it is always the same person, that is worth a light word between you rather than a complaint.",
    },
    followUps: ["How can we settle arrangements without one of us always leading?", "What helps when small irritations build up between us?"],
  };
}

/** A follow-up answer after the compatibility reading (task 6.7): back to how the two Day Masters meet, then one thing to try. */
export function mockMatchFollowUpIntl(m: MatchFactsEn, question: string): FollowUpAnswerIntl {
  const g = matchGround(m);
  return {
    kind: /^\s*what\s+if\b/i.test(question) ? "scenario" : "clarify",
    answer: sentences(
      `Your question goes back to how your two Day Masters meet. ${g.meeting}`,
      `In daily terms, ${MEETING_DAILY[g.kind](g.who)}.`,
      "A chart shows a temperament, not what anyone feels right now, so the useful part is what you can try from your own side.",
      `Start with ${g.scene.shared}: say what you need from one small arrangement before you say how it should go, and leave the how to the other one.`,
      "Then notice how it lands, without reading too much into a single reply, and keep what you learn for the next time.",
      "If it feels stiff, change the wording rather than the request, and try it once more on a calmer day.",
    ),
  };
}

// ---- the ten-card deep tarot (task 6.7) ----

type DeepMode = "letGo" | "relational" | "plain";
const deepModeOf = (ctx: TarotContextIntl): DeepMode => (ctx.letGo ? "letGo" : ctx.relational ? "relational" : "plain");
/** What the places read about, as a noun the place sentences can carry. */
const DEEP_NOUN: Record<DeepMode, string> = { plain: "your question", relational: "this bond", letGo: "this chapter" };
const deepPeriod = (ctx: TarotContextIntl) => (ctx.when ? WHEN_EN[ctx.when] : "the weeks ahead");
/** What a place asks, without the prompt's bracketed cautions. */
const lensIn = (card: IntlCard) => (POSITION_LENS_EN[card.position] ?? `what "${card.position}" asks`).replace(/\s*\([^)]*\)/g, "");
const glossOf = (card: IntlCard) => card.reversedGloss || "what it offers is held back for now";

/** Where each place sits in the spread, so no two places open alike. */
const DEEP_OPENERS: ReadonlyArray<(c: IntlCard) => string> = [
  (c) => `At the center of the spread, in "${c.position}", sits ${cardIn(c)}.`,
  (c) => `Laid across it, in "${c.position}", lies ${cardIn(c)}.`,
  (c) => `Beneath the center, "${c.position}" holds ${cardIn(c)}.`,
  (c) => `To the left of the center, in "${c.position}", is ${cardIn(c)}.`,
  (c) => `Above the center, "${c.position}" holds ${cardIn(c)}.`,
  (c) => `To the right of the center, in "${c.position}", lies ${cardIn(c)}.`,
  (c) => `At the foot of the staff, "${c.position}" is ${cardIn(c)}.`,
  (c) => `One step up the staff, in "${c.position}", stands ${cardIn(c)}.`,
  (c) => `Higher on the staff, "${c.position}" holds ${cardIn(c)}.`,
  (c) => `At the top of the staff, in "${c.position}", is ${cardIn(c)}.`,
];
const DEEP_REVERSED: ReadonlyArray<(gloss: string) => string> = [
  (g) => `It is reversed here, so read it this way: ${g}.`,
  (g) => `Here it lies reversed, which reads as this: ${g}.`,
  (g) => `It came up reversed in this place, and that turns it to this: ${g}.`,
];
const DEEP_UPRIGHT: ReadonlyArray<(kw: readonly string[]) => string> = [
  (kw) => `Upright, it points to ${kw[0]} and ${kw[1] ?? "what follows from it"}.`,
  (kw) => `Read upright, the picture leans toward ${kw[1] ?? kw[0]}.`,
  (kw) => `Upright as it is, its keynote here is ${kw[2] ?? kw[0]}.`,
];
const DEEP_LENS: ReadonlyArray<(lens: string) => string> = [
  (l) => `This place asks about ${l}.`,
  (l) => `The question here is ${l}.`,
  (l) => `What this place weighs is ${l}.`,
  (l) => `Here the spread looks at ${l}.`,
];
/** The reader's situation through each place. */
const DEEP_APPLY: ReadonlyArray<(noun: string, kw: readonly string[]) => string> = [
  (n, kw) => `For ${n}, that is the ground you stand on now, and ${kw[0]} is already part of how you meet each day.`,
  (n) => `In ${n}, this is the knot that slows you down, and it loosens a little once you can name it plainly.`,
  (n) => `Under ${n} runs this older habit, which once kept you steady and is worth looking at again.`,
  (n) => `The stretch you are leaving taught you something about ${n}, even where it cost more than you expected.`,
  (n) => `What you hope for in ${n} has this shape, and it helps to see it clearly before you reach for it.`,
  (n) => `The near-term lean in ${n} runs this way, a tendency you can work with rather than a fixed event.`,
  (n) => `How you approach ${n} shows here, and of all ten places this is the one most fully in your hands.`,
  (n) => `The setting around ${n} carries this mood, as a mood in the room rather than anyone's private feelings.`,
  (n) => `What you hope for and what you fear in ${n} sit side by side here, and both deserve a hearing.`,
  (n) => `If the present flow in ${n} holds, this is the direction it leans, and it stays open to change.`,
];
const DEEP_QUOTE: ReadonlyArray<(q: string) => string> = [
  (q) => `You wrote "${q}", and this is the place those words fit best.`,
  (q) => `Your own words, "${q}", belong here.`,
  (q) => `Set beside what you told us, "${q}", the picture meets it head-on.`,
];
const DEEP_SCENES = [
  "You might notice it on an ordinary evening, when you replay the day and stop at the same moment each time.",
  "It tends to show in the pause before you answer something, when two replies feel equally right.",
  "It is easiest to see in a habit so old you rarely notice choosing it.",
  "You may notice it as a tiredness you have not had time to feel yet.",
  "It shows in the plan you keep coming back to when you have a quiet minute.",
  "You may sense it as a small change in your own pace before anything around you has moved.",
  "It shows in the first thing you do when a new demand lands.",
  "It is easiest to see in a room where everyone is busy and no one says so.",
  "It surfaces late at night, when hope and worry take turns with the same thought.",
  "It is easiest to see by setting an ordinary evening now beside one from a few weeks back.",
];
/** Each place closes on a step, a question or a short close, never the same one twice. */
const DEEP_CLOSES = [
  "Ask yourself which part of this you would keep if you could keep only one.",
  "Name the two choices in one sentence each, and see which one you defend more quickly.",
  "Loosen one small habit for a week and see what actually changes.",
  "Clear one small promise left over from that stretch before you take on a new one.",
  "Give that hope a short, regular slot, even a small one, and let the rest wait their turn.",
  "Use the change in pace when it comes, rather than filling it at once.",
  "Before you agree to the next thing, check where your own foot lands.",
  "Pick out the one pressure that truly blocks the way, and the ones that only sit beside it.",
  "Say the hope out loud once, to yourself, and notice whether the worry grows quieter.",
  "It is a direction rather than a promise, built from the choices in the places below it.",
];
/** Why each place's close is worth trying. */
const DEEP_WHY = [
  "The answer tells you more than any plan would, because it comes from what you already carry.",
  "Whichever one you defend faster is often the one you hold for someone else's sake.",
  "A week is short enough to try without risk and long enough to show what the habit costs.",
  "Clearing the old before adding the new is what makes the next stretch lighter.",
  "A small slot kept every week does more than a large one kept once.",
  "A pause left open for a day often shows what you actually want to do with it.",
  "That one check is small, and it is where a different stance starts.",
  "Most pressures sit beside the way rather than across it, and seeing that frees up room.",
  "Saying it once, plainly, often takes some of the weight out of the worry.",
  "That is why a step in your own stance matters more than any guess about where this ends.",
];

/** One place: where it sits, its picture facts, the orientation, what it asks, the reader's situation, a quote, a scene, a close. */
function deepPlaceEn(ctx: TarotContextIntl, i: number, facts: readonly number[], quote?: string): string {
  const card = ctx.cards[i]!;
  const kw = keywordsOf(card);
  const pictured = [...new Set(facts.map((f) => factOf(card, f)))];
  return sentences(
    DEEP_OPENERS[i % DEEP_OPENERS.length]!(card),
    ...pictured,
    card.orientation === "reversed" ? DEEP_REVERSED[i % 3]!(glossOf(card)) : DEEP_UPRIGHT[i % 3]!(kw),
    DEEP_LENS[i % 4]!(lensIn(card)),
    DEEP_APPLY[i % DEEP_APPLY.length]!(DEEP_NOUN[deepModeOf(ctx)], kw),
    quote && DEEP_QUOTE[i % 3]!(quote),
    DEEP_SCENES[i % DEEP_SCENES.length],
    DEEP_CLOSES[i % DEEP_CLOSES.length],
    DEEP_WHY[i % DEEP_WHY.length],
  );
}

/** The free taste's one thing to try now. */
const DEEP_TEASER_STEP: Record<DeepMode, string> = {
  plain: "Try one small thing now: before the next demand on your time, pause long enough to ask whether it fits what you want from this.",
  relational: "Try one small thing now: before your next message, pause long enough to ask what you want it to carry.",
  letGo: "Try one small thing now: when the old story starts up again, pause long enough to name one thing that is yours alone.",
};

export function mockDeepTeaserIntl(ctx: TarotContextIntl): DeepTeaserDraftIntl {
  const card = ctx.cards[0]!;
  const quote = quotedInputsIntl(ctx)[0];
  return {
    now: {
      body: sentences(
        `In "${card.position}", the first of the ten places, you drew ${cardIn(card)}.`,
        factOf(card, 0),
        card.facts[1]?.text,
        card.orientation === "reversed" ? DEEP_REVERSED[0]!(glossOf(card)) : DEEP_UPRIGHT[0]!(keywordsOf(card)),
        `This place asks about ${lensIn(card)}, and every other place in the spread reads from it.`,
        quote && `You wrote "${quote}", and that is where this picture meets your own situation.`,
        "Read for you now, it describes where you stand rather than who you are, and it leaves room for the choices still in your hands.",
        DEEP_TEASER_STEP[deepModeOf(ctx)],
        "The full reading lays out the other nine places, how they cross and line up, and where the present flow leans.",
      ),
    },
  };
}

const DEEP_VERDICT: Record<DeepMode, string> = {
  plain: "Across the ten places, a steadier pace fits best if you choose what to set down before you take on anything new.",
  relational: "Across the ten places, one light, honest step fits best if you take it for yourself, not to get a particular answer.",
  letGo: "Across the ten places, letting this rest fits best if you give your own days the care you have been giving to how it ended.",
};

/**
 * Part A: the verdict and the ten places. The first place reads other picture facts than the free taste (0 and 1), part B reads
 * the ones part A leaves (2 for the others, 5 for the first), and the reader's words go one to a place from the second on.
 */
export function mockDeepPartAIntl(ctx: TarotContextIntl): DeepPartAIntl {
  const quotes = quotedInputsIntl(ctx);
  return {
    verdict: DEEP_VERDICT[deepModeOf(ctx)],
    positions: ctx.cards.map((card, i) => ({
      position: card.position,
      cardId: card.cardId,
      body: deepPlaceEn(ctx, i, i === 0 ? [2, 3, 4] : [0, 1, 3], i >= 1 ? quotes[i - 1] : undefined),
    })),
  };
}

const CROSS_SCENE: Record<DeepMode, string> = {
  plain: "saying yes to one more thing while the last one is still unfinished",
  relational: "reading a short reply three times over while your own answer waits",
  letGo: "an evening that starts calm and ends replaying the same old conversation",
};
const STANCE_SHIFT: Record<DeepMode, string> = {
  plain: "a pause before each new yes is often enough to tilt it toward more room",
  relational: "one honest, light step from your side is often enough to tilt it toward ease",
  letGo: "one evening a week that belongs only to you is often enough to tilt it toward rest",
};
const DEEP_ACTION: Record<DeepMode, readonly [string, string]> = {
  plain: ["Pick one standing demand that matters least to you and set it down for a week, plainly and kindly.", "Give the time it frees to something that rests you."],
  relational: ["Pick one thing to say and one thing to leave unsaid, and keep both for a calm moment.", "Give the next exchange room to find its own pace."],
  letGo: ["Pick one evening that belongs only to you, with nothing to check and nothing to replay.", "Give it to something you enjoy, at your own speed."],
};
const DEEP_OBSERVE: Record<DeepMode, readonly string[]> = {
  plain: [
    "Notice, over the next few days and weeks, what happens in you when you hold back a reflexive yes.",
    "If the moment feels lighter, that is the sign; if it feels heavier, that is worth knowing too.",
    "Either way, the sign is about your own reaction, not about anyone else's.",
  ],
  relational: [
    "Notice, over the next few weeks, whether the quiet between messages feels like rest or like waiting.",
    "If it feels like rest, that is the sign; if it feels like waiting, that is worth knowing too.",
    "Either way, the sign is about your own side, not about what anyone else feels.",
  ],
  letGo: [
    "Notice, over the next few weeks, whether the old story takes up less of your evenings than it did.",
    "If it does, that is the sign; if it does not, that is worth knowing too, and nothing needs forcing.",
    "Either way, the sign is about your own pace, not about anyone else's.",
  ],
};
const DEEP_FOLLOW_UPS: Record<DeepMode, string[]> = {
  plain: ["Which demand should I set down first?", "How do I keep my stance steady when things get busy?"],
  relational: ["What if the next exchange feels awkward?", "How do I keep my side of this light?"],
  letGo: ["How do I stop replaying how it ended?", "What helps on the evenings it comes back?"],
};

/** Part B: the places read together; picture facts the places did not already use. */
export function mockDeepPartBIntl(ctx: TarotContextIntl): DeepPartBIntl {
  const c = ctx.cards;
  const mode = deepModeOf(ctx);
  const noun = DEEP_NOUN[mode];
  const period = deepPeriod(ctx);
  const kw = (i: number) => keywordsOf(c[i]!)[0]!;
  const [a, b] = [c[0]!, c[1]!];
  return {
    crossing: {
      body: sentences(
        `${cardAt(a)} and ${cardIn(b)} meet at the center of this spread, one laid across the other.`,
        `In the first, ${clause(factOf(a, 5))}.`,
        `Across it, ${clause(factOf(b, 2))}.`,
        a.orientation === "reversed" && `The first lies reversed, so its gift is held back for now: ${glossOf(a)}.`,
        b.orientation === "reversed" && `The second lies reversed, and reads as this: ${glossOf(b)}.`,
        `Read together, the two pictures set ${kw(0)} beside ${kw(1)}, and the pull between them is the heart of where you stand.`,
        `In ${noun}, that pull often looks like ${CROSS_SCENE[mode]}.`,
        "It does not ask you to choose one card over the other; it asks which of the two you lean on more than you need to.",
        `One way in is to name both sides in a sentence each: what ${cardIn(a)} shows you already have, and what ${cardIn(b)} shows is in the way.`,
        "Once both have names, it is easier to see which one can rest first, and which one needs your attention now.",
        "It is tempting in this spot to deal with the loudest side first; a steadier way is to pick the one that matters least to you and let it wait a day.",
        "The crossing is where the whole reading starts, and the other places are read in its light.",
      ),
    },
    axes: {
      vertical: sentences(
        `From ${cardIn(c[2]!)} at the foundation up to ${cardIn(c[4]!)} above, the vertical line runs from what lies underneath to what you hope for.`,
        `At the bottom, ${clause(factOf(c[2]!, 2))}.`,
        `At the top, ${clause(factOf(c[4]!, 2))}.`,
        `${cardAt(a)} sits between them as the present, the point where the two meet.`,
        `The distance to cover is the one between ${kw(2)} and ${kw(4)}, and it is often shorter than it feels.`,
        "Moving up this line does not mean leaving the foundation behind; it means letting it carry you toward what you want instead of holding you in place.",
        "One small change at the bottom, kept up for a while, is usually the first step up.",
      ),
      horizontal: sentences(
        `Across the middle, ${cardIn(c[3]!)} behind you and ${cardIn(c[5]!)} ahead frame ${cardIn(a)}.`,
        `Behind, ${clause(factOf(c[3]!, 2))}.`,
        `Ahead, ${clause(factOf(c[5]!, 2))}.`,
        `This line reads as a movement in time, from ${kw(3)} toward ${kw(5)}, with the present card as the turn between them.`,
        "What lies ahead on this line is a lean, not an event: the way things tilt if you keep your present pace.",
        "Facing what is behind without regret and what is ahead without pressure is the balance this line asks for.",
        "The card behind you is not a weight to carry forward; it is what you learned on the way here.",
        "One choice about one evening is enough to start the turn.",
      ),
    },
    staff: {
      body: sentences(
        "The four places of the staff run from how you approach this, up to where it leans.",
        `At the foot, ${cardIn(c[6]!)} shows your stance: ${clause(factOf(c[6]!, 2))}.`,
        `Above it, ${cardIn(c[7]!)} sets the mood around you, where ${clause(factOf(c[7]!, 2))}.`,
        `Then ${cardIn(c[8]!)} holds your hopes and worries together, where ${clause(factOf(c[8]!, 2))}.`,
        `At the top, ${cardIn(c[9]!)}: ${clause(factOf(c[9]!, 2))}.`,
        `Read from the bottom up, the staff moves from ${kw(6)} toward ${kw(9)}, and the link between them is smaller than it looks.`,
        "The top card is the direction the present flow leans if nothing changes, never a fixed ending.",
        `If your stance shifts even a little, the top of the staff shifts with it: ${STANCE_SHIFT[mode]}.`,
        "None of this asks you to become someone else; it asks you to keep a little more of your care for what matters to you.",
      ),
    },
    timing: {
      body: sentences(
        `Within ${period}, the spread favors small, steady moves over one big push.`,
        "Move when a calm stretch opens, early rather than late, and only after you have tried the step below once.",
        `If things fill up again within ${period}, that is the moment to use the step, not a sign to give up on it.`,
        "The right moment depends less on the calendar than on having enough room to choose instead of react.",
        "A rested morning suits that first move better than a tired evening.",
        "If no calm stretch comes, a small one made on purpose counts just as much.",
      ),
    },
    action: {
      body: sentences(DEEP_ACTION[mode][0], `Let the picture of ${cardIn(c[6]!)} set the tone: ${clause(factOf(c[6]!, 0))}.`, DEEP_ACTION[mode][1]),
    },
    observation: { body: sentences(...DEEP_OBSERVE[mode]) },
    followUps: DEEP_FOLLOW_UPS[mode],
  };
}
