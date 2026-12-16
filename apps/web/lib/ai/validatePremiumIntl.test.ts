import { describe, expect, it } from "vitest";
import type { DeepPartAIntl, DeepPartBIntl, DeepTeaserDraftIntl } from "./schemasIntl";
import { intlCard, rule, tarotContext } from "./testing/intlFixtures";
import {
  newYearTextViolationsIntl,
  newYearTitleViolationsIntl,
  premiumCommonViolationsIntl,
  validateDeepPartAIntl,
  validateDeepPartBIntl,
  validateDeepTeaserIntl,
  validateMatchTextIntl,
  type MatchFactsIntl,
} from "./validatePremiumIntl";
import type { SajuFactsIntl } from "./validateSajuIntl";

/**
 * The English premium validator (plan 2026-12-07 task 6.3): the ten-card deep tarot (teaser, part A, part B) with a hand-written
 * passing fixture, and the content rules the compatibility and new-year readings keep while tasks 6.5 and 6.6 design their
 * structure anew (docs/ops/en-validator-parity.md). One failing and one passing example per rule, each named with its id.
 */

const POSITIONS = [
  "Where you are", "What crosses you", "What lies beneath", "What is passing", "What you aim for",
  "What comes next", "How you see yourself", "Around you", "Hopes and worries", "Where this leads",
];
const CTX = tarotContext([
  intlCard(POSITIONS[0]!, "major-17-star"),
  intlCard(POSITIONS[1]!, "swords-02"),
  intlCard(POSITIONS[2]!, "pentacles-04"),
  intlCard(POSITIONS[3]!, "cups-03", "reversed", "excess"),
  intlCard(POSITIONS[4]!, "wands-01"),
  intlCard(POSITIONS[5]!, "major-10-wheel-of-fortune"),
  intlCard(POSITIONS[6]!, "major-00-fool"),
  intlCard(POSITIONS[7]!, "swords-08"),
  intlCard(POSITIONS[8]!, "major-02-high-priestess"),
  intlCard(POSITIONS[9]!, "cups-10"),
]);

const TEASER: DeepTeaserDraftIntl = {
  now: {
    body: "Where you are: the Star. One large gold eight-rayed star shines in the middle of a deep navy sky, with seven small gold stars around it. Below, a white rabbit sits on the grassy bank and pours water from two navy jars, one into the pond and one onto the ground, where it splits into five streams. You said there is too much on your plate, and this picture reads as steady giving on two sides at once. The pond still fills, and round ripples spread where the water falls, so what you give does land somewhere. The question the Star raises is how much of the pouring you could set down for a while. A rabbit that keeps both jars tipped all day has little left for itself, and a calmer rhythm starts with one jar resting on the bank. For now, it is enough to notice which jar you reach for first when a new request comes in, and whether you ever set either one down before evening.",
  },
};

const BODIES = [
  "In the middle of a deep navy sky, one large gold eight-rayed star shines with seven small gold stars around it. A white rabbit sits on the grassy bank with the tip of its right foot in the water and pours from two navy jars, one into the pond and one onto the ground. As the place you stand now, this shows steady giving on two fronts: the work that is asked of you and the care you give without being asked, which is a lot to carry when there is too much on your plate. The water poured on the ground splits into five streams, which fits the sense of being spread across many requests. Even so, the pond is full and the ripples are round, so there is still a reserve to draw on. Before the next request lands, it is worth asking which of the two jars feeds you as well as others, and which one only empties. You do not have to stop pouring. You only have to choose where the water goes first.",
  "Across the first card lies the Two of Swords. A cat sits on a stone bench with its eyes covered by a white cloth, its two front paws crossed over its chest, raising two swords over its shoulders. The sea spreads behind it, with rocks rising out of the water, and a crescent moon hangs in the upper right of the sky. As the card that crosses you, this is the standoff: you hold two answers at once and keep both blades up rather than lower one. You keep saying yes to every request partly because saying no would mean choosing which sword to set down. The cloth over the eyes is less a sign of blindness than a pause before deciding. In daily terms, the standoff often looks like answering every message quickly so that no one is kept waiting, while your own decision waits the longest. Holding still for a moment is allowed here; it is how the cat on the bench keeps its balance.",
  "Beneath the spread sits the Four of Pentacles. A cat hugs one pentacle tightly to its chest with both front paws, with one more on top of its pointed hat and two under its hind paws. It sits facing forward on a stone wall, and behind it stands a walled town with spires and a stone bridge under gray clouds. As the root of the matter, this is a habit of holding on: to control, to your own standards, to the feeling that if you let go of one task the rest slips. That grip has kept things safe. It also keeps your paws too full to pick up anything new, including rest. In your week, this might be the report you redo yourself rather than pass on, or the evening you keep free in theory and fill in practice. Loosening one paw does not mean letting the pentacle go. It means trusting that a lighter grip can still hold what matters.",
  "Behind you is the Three of Cups, reversed. Upright, two white rabbits and a cat raise gold cups high in a toast in front of a heap of harvest. Turned over, the toast has gone on too long, and the fun runs over until your body and your tasks fall behind. In the place of what is passing, this reads as a stretch where you agreed to every gathering and favor because it felt good to be included. That stretch is ending. What it leaves is a tiredness you may not have counted, and a pile of small promises still waiting. Noticing that is not a reason for guilt. The gatherings were real, and so was the warmth in them. What helps now is clearing the small promises one at a time, and saying a friendly no to the next invitation that falls on a night you meant to rest.",
  "Above you is the Ace of Wands. A white furry paw comes out of a white cloud on the right and grips a wooden wand upright, with green leaves sprouting at its tip and side shoots. Bright rays spread behind it, and eight leaves fall around the wand. As what you are reaching for, this is a single fresh start rather than many: one project or one habit that grows because it gets your full grip. With the plate this full, the aim is not to add a new spark but to choose which one deserves both paws. A castle with pointed roofs sits on a hill on the left, far off but in clear view. If you had to name that one spark today, it would probably be the plan you keep returning to when you have a quiet minute. Give it a small, regular slot in your week, even a short one, and let the rest of the sparks wait their turn.",
  "Ahead of you is the Wheel of Fortune. A large gold wheel carries the letters T, A, R, O between Hebrew letters, with alchemy signs and eight spokes inside. On top sits a cat in an Egyptian headdress holding a sword upright, a gold snake slides down the left side, and a red beast in a star-patterned cloak climbs up the right. In the place of what comes next, this shows a turn in the pattern rather than a fixed event: the busy stretch you are in is one part of a wheel that keeps moving. What you can shape is how you ride the turn, by deciding now which requests come with you. Wheels like this one turn whether or not anyone pushes them, so there is no need to force the change. What you can do is notice the moment the pace eases, and use it to put down one commitment instead of picking up two new ones.",
  "In the place of how you see yourself is the Fool. A cat at the edge of a rocky cliff lifts one foot and steps forward, looking straight ahead and smiling, with a navy bundle hanging from a brown wooden stick over its shoulder. It holds a single white rose at its chest, and a gold sun spreads its rays in the upper right. This is a self-image built on being game for anything: the one who agrees first and figures out the footing later. It is a generous picture of you, and a tiring one to live up to every day. The white rabbit running up behind is a reminder that slowing down can be the kind thing to do. The picture is light, and so is the step, but a light step still needs somewhere firm to land. Before you agree to the next thing, check where your own foot lands.",
  "Around you stands the Eight of Swords. A cat stands blindfolded with a white cloth, its upper body and front paws wrapped, while eight swords are stuck in the ground around it, three on the left and five on the right. The way in front of the cat is open, and its hind paws are free. As your surroundings, this shows a setting that feels tighter than it is: deadlines and requests on both sides, yet a path straight ahead that nothing blocks. Puddles lie in the muddy ground at its feet, so the first steps may feel slow. They are still steps you can take. At work, this can be the sense that every door is closed when only a few are. Try naming the one request that boxes you in the most, and look at whether it truly blocks the way or only sits beside it.",
  "Your hopes and worries sit with the High Priestess. A cat sits between a black pillar marked B on the left and a white pillar marked J on the right, in front of a navy curtain covered in red pomegranates and green leaves. Its two front paws hold a scroll on its lap, and the letters TORA show in full. A large gold crescent moon lies by its right foot. The hope here is to be the quiet one who knows what matters and keeps it; the worry is that saying no out loud would cost you that calm. The scroll is fully readable, which hints that you already know your own limits. You do not need to explain every limit to keep it. A short sentence, said once, protects the quiet better than a long defense. The calm the picture shows is not silence; it is knowing what you can carry and what you cannot.",
  "Where this leads is the Ten of Cups. A rainbow arches across a blue sky with ten gold cups lined up on it, and a cat and a white rabbit stand with their backs turned, arms around each other's waists, lifting their outer paws toward the rainbow. On the right a kitten and a small rabbit hold paws and dance, and far off stands a red-roofed house with a tower. As the direction this spread leans, the picture is of a home life with room in it and a calmer rhythm to the evenings. It is a direction, not a promise, and it grows out of the choices in the cards before it. In practice, that might mean one evening a week with no plans at all, or a dinner where nobody checks a phone. Small, protected stretches of time are what this picture is built from, and they are within reach even in a busy month.",
];
const PART_A: DeepPartAIntl = {
  verdict: "Your giving runs on two jars at once, and the spread points to setting one down.",
  positions: CTX.cards.map((c, i) => ({ position: c.position, cardId: c.cardId, body: BODIES[i]! })),
};

const PART_B: DeepPartBIntl = {
  crossing: {
    body: "The Star and the Two of Swords cross at the center of this spread. The rabbit pours from two jars at once, and the cat across it keeps two swords raised at once, so both cards show the same doubling: two streams of giving and two answers held up together. Read together, the tiredness does not come from any single task. It comes from never lowering one jar or one blade long enough to rest the arm. The water of the Star still reaches the pond, a sign that your effort is not wasted, and the cloth over the cat's eyes marks a pause that is already here. What the crossing asks for is a choice about which of the two to set down first. Many in this spot pick the request that is loudest. A steadier way is to pick the one that matters least to you and let it wait a day, then notice whether anything actually goes wrong. It also helps to name the two jars and the two swords in your own life. One jar might be the work you are paid for and the other the help you give because you are good at it. Once they have names, it is easier to see which one can rest first.",
  },
  axes: {
    vertical: "From the Four of Pentacles at the root up to the Ace of Wands above, the vertical line runs from holding to starting. The cat at the bottom grips its pentacle with both paws, and the paw at the top grips a single wand. Both are holding on, but one guards and the other grows. The Star sits between them as the present, still giving water to both. Moving up this line does not mean letting go of everything at once. It means loosening the grip on one old standard so the new wand gets a full grip. In practice, the line suggests keeping your standards where they protect you and relaxing them where they only slow you down. A single task done well enough, instead of perfectly, is often the first loosened grip.",
    horizontal: "Across the middle, the reversed Three of Cups behind you and the Wheel of Fortune ahead frame the Star. Behind is a toast that went on too long; ahead is a wheel still turning, with a cat on top holding its sword upright. Between them, the rabbit keeps pouring. This line reads as a shift from a stretch of agreeing to everything toward one where the turn of the wheel gives you a natural point to stop. The busy stretch behind you was real and it was fun. The turn ahead is a chance to decide which of those yeses to keep. Looking back without regret and ahead without pressure is the balance this line points to. The turn does not need a big decision; one choice about one evening is enough to start it.",
  },
  staff: {
    body: "The four cards of the staff run from how you see yourself to where this leads. The Fool shows the self-image of the one who agrees first, a cat stepping toward the edge of a cliff with a bundle over its shoulder and a rose at its chest. The Eight of Swords shows your surroundings as tighter than they are, with swords on both sides and the way ahead left open. The High Priestess holds your hopes and worries: the wish to keep a quiet, knowing calm, and the worry that saying no out loud would break it. The Ten of Cups at the end shows evenings with room in them, under a rainbow of cups. Read as one line, the staff moves from a cheerful yes to a gentler home life, and the step that links them is small. It is to let the quiet knowledge of the High Priestess come out once, out loud, at work. One clear no, said kindly, is enough to start loosening the swords around you. None of this asks you to stop being the one who says yes first. It asks you to keep a few of those yeses for yourself, so the home life in the last card has someone rested enough to enjoy it.",
  },
  timing: {
    body: "In the coming weeks, the turn of the wheel and the open path of the Eight of Swords both favor small changes over big ones. A good week to try is one where a request arrives that you would normally accept by reflex. Let that one be the test: pause a day before answering, and see what changes. After a few such pauses, your days may feel less crowded. If a week passes without such a request, that is useful to know too: it may mean the pressure comes from your own standards more than from other people.",
  },
  action: { body: "Pick one standing request this week that matters least to you, and decline it or move it. Say it plainly and kindly, without a long explanation. Then give the time it frees to something that rests you. If a decline feels too big, moving the request to a later day counts just as much." },
  observation: { body: "Over the next few days, notice how others respond when you pause before agreeing. Most requests can wait a day, and seeing that once makes the next pause easier. Pay attention to what changed each time, so the pattern is easy to see by the end of the week." },
  followUps: ["Which request should I pause first?", "How do I say no kindly at work?"],
};

describe("the passing fixtures", () => {
  it("the deep teaser passes every check", () => expect(validateDeepTeaserIntl(TEASER, CTX)).toEqual([]));
  it("the deep part A passes every check", () => expect(validateDeepPartAIntl(PART_A, CTX)).toEqual([]));
  it("the deep part B passes every check", () => expect(validateDeepPartBIntl(PART_B, CTX)).toEqual([]));
});

const common = (t: string) => {
  const out: string[] = [];
  premiumCommonViolationsIntl({ body: t }, [t], out);
  return out;
};

describe("deep tarot", () => {
  rule("KP-01", common, "This Celtic Cross spread has ten places.", "This ten-card spread has ten places.");
  rule("KP-03", (b: DeepPartBIntl) => validateDeepPartBIntl(b, CTX), { ...PART_B, crossing: { body: PART_B.crossing.body.replace("The Star and the Two of Swords cross", "Two cards cross").replace("The water of the Star", "The water") } }, PART_B);
  rule("KP-03", (b: DeepPartBIntl) => validateDeepPartBIntl(b, CTX), { ...PART_B, staff: { body: PART_B.staff.body.replace("The Fool shows", "The first card shows").replace("The Eight of Swords shows", "The next card shows").replace("of the High Priestess", "of the third card") } }, PART_B);
  rule("KP-04", (d: DeepTeaserDraftIntl) => validateDeepTeaserIntl(d, CTX), { now: { body: TEASER.now.body.split(". ").slice(0, 3).join(". ") } }, TEASER);
  rule("KP-05", (a: DeepPartAIntl) => validateDeepPartAIntl(a, CTX), { ...PART_A, positions: PART_A.positions.map((p, i) => (i === 7 ? { ...p, body: BODIES[7]!.split(". ").slice(0, 2).join(". ") } : p)) }, PART_A);
  rule("KP-06", (b: DeepPartBIntl) => validateDeepPartBIntl(b, CTX), { ...PART_B, staff: { body: "The Fool, the Eight of Swords and the High Priestess run from yes to a quieter no." } }, PART_B);
  rule("KP-06", (b: DeepPartBIntl) => validateDeepPartBIntl(b, CTX), { ...PART_B, action: { body: `${PART_B.action.body} ${PART_B.timing.body} ${PART_B.timing.body}` } }, PART_B);
});

// ---- compatibility (content rules only: the structure is task 6.6's) ----

const ME: SajuFactsIntl = {
  allowed: { glyphs: ["辛", "未", "己", "亥", "丙", "寅", "戊", "戌", "丁", "酉", "申", "乙", "午", "壬"], tenGods: ["정재", "상관", "편관", "편인", "비견", "겁재"], stages: ["장생"], years: [1991, 2026, 2027] },
  limits: [],
  timeKnown: true,
  pillars: [{ gz: "辛未" }, { gz: "己亥" }, { gz: "丙寅" }],
  luck: { cycles: [{ gz: "戊戌" }, { gz: "丁酉" }, { gz: "丙申" }] },
  annual: { gz: "丙午", beforeIpchun: false },
  nextAnnual: { gz: "丁未" },
  marriage: false,
};
const MATCH: MatchFactsIntl = {
  facts: ME,
  meBirthYear: 1991,
  partner: { pillars: [{ gz: "甲戌" }, { gz: "丙子" }, { gz: "壬辰" }], luck: { cycles: [{ gz: "丁丑", from: "2031-03" }] }, dayBranch: "辰", birthYear: 1994 },
  monthsAhead: ["2027-01", "2027-02", "2027-03"],
  relation: "friend",
  label: "Mina",
  concern: "We keep missing each other's plans",
};
const MATCH_TEXT =
  "Your Day Master is Yang Fire (丙) and Mina's is Yang Water (壬), so the two of you meet as warmth and depth. In a friendship this often looks like one side that wants to make plans and one that needs time before agreeing. You said you keep missing each other's plans; a shared standing time, such as one fixed evening a month, gives both rhythms a place to meet. Notice which of you tends to cancel first, without blaming either side.";
const match = (t: string) => validateMatchTextIntl([t], MATCH);

describe("compatibility", () => {
  it("the compatibility text passes every check", () => expect(match(MATCH_TEXT)).toEqual([]));
  rule("KP-07", match, "You two may drift apart and part ways.", "You two may need more time to line up your plans.");
  rule("KP-07", match, "A reunion is likely after a long gap.", "Plans may line up again after a long gap.");
  rule("KP-08", match, "You two are a perfect match.", "You two meet as warmth and depth.");
  rule("KP-08", match, "This reading doesn't say whether you are soulmates.", "This reading looks at how your rhythms meet.");
  rule("KP-10", match, "Mina misses you more than it seems.", "Mina may miss you more than it seems.");
  rule("KP-11", match, "Mina could be a romantic match for you.", "Mina could be a steady friend for you.");
  rule("KP-12", match, "Mina's day pillar is Yang Water Dragon (壬辰).", "Mina's Day Master is Yang Water (壬).");
  rule("KP-13", match, "Mina enters a Yin Fire Ox (丁丑) luck pillar.", "You are in a Yin Fire Rooster (丁酉) luck pillar.");
  rule("KP-13", match, "Mina's luck pillar turns in March 2031.", "Your plans may line up better in March 2027.");
  rule("KP-14", match, "Mina's day branch is the Dragon (辰), which meets your Tiger.", "Your day branch is the Tiger (寅), and Mina's Day Master is Yang Water (壬).");
  rule("KP-15", match, "Mina, born in 1994, tends to plan ahead.", "Mina tends to plan ahead.");
});

const matchAs = (relation: string, label = "Mina") => (t: string) => validateMatchTextIntl([t], { ...MATCH, relation, label });

describe("compatibility: review fixes (M1, H3, H6)", () => {
  rule("KP-07", matchAs("parent", "Mom"), "A reunion is likely after a long gap.", "At the next family reunion, notice which of you plans and which of you waits.");
  rule("KP-07", match, "You two could get back together.", "When you see each other again after a busy month, start with something small and shared.");
  rule("KP-07", matchAs("lover", "Sam"), "You may see each other again.", "When you meet up after a busy month, start with something small and shared.");
  rule("KP-07", match, "You two’ll marry one day.", "You two may plan a trip one day.");
  rule(
    "KV-19",
    (label: string) => validateMatchTextIntl(["Claude, your AI-minded friend, keeps a looser calendar than you do."], { ...MATCH, label }),
    "Mina",
    "Claude",
  );
});

const LOVER: MatchFactsIntl = { ...MATCH, relation: "lover", label: "Sam", concern: "We argue about small things" };
const ids = (v: string[]) => v.map((x) => /\[([A-Z]+-\d+)\]/.exec(x)?.[1] ?? x);
const caughtAs = (re: RegExp) => (line: string, m: MatchFactsIntl) => expect(ids(validateMatchTextIntl([line], m)).filter((id) => re.test(id)), line).not.toEqual([]);
const F = (line: string) => [line, MATCH] as const;
const L = (line: string) => [line, LOVER] as const;

describe("compatibility: the second review's misses and passes (vf2 H1)", () => {
  it("KP-08: the two people as the subject with a fit, a team, a couple, chemistry or being right for each other, however it is dressed", () => {
    for (const [line, m] of [
      F("Honestly, you and Mina are a great fit."),
      F("Your charts line up so well that friction is rarely a problem for you two."),
      F("This pairing works beautifully on almost every level."),
      L("You two are not right for each other."),
      L("Sam is the right person for you."),
      F("Few pairs mesh as naturally as the two of you do."),
      F("Your elements are badly matched, and that keeps causing strain."),
      F("Between Yang Fire and Yang Water, this is one of the hardest pairings there is."),
      L("On paper, you two are an excellent couple."),
      L("The two of you have great chemistry."),
      F("This is a high-compatibility pair."),
      F("You and Mina make a wonderful team."),
    ]) caughtAs(/^KP-08$/)(line, m);
  });
  it("EN-09: seasons, holidays and days of the month as times", () => {
    for (const [line, m] of [
      F("Plan a long talk for the spring."),
      F("Summer is when you two tend to argue most."),
      F("Set a check-in for the 3rd."),
      F("Next Tuesday is a good day to talk this through."),
      F("Around Christmas, give each other more room."),
      L("On Valentine's Day, try one plain gesture instead of a big one."),
      F("Over the holidays, keep plans small."),
      F("When the leaves turn, check in about your plans."),
      F("Mid-July tends to be busy for both of you."),
      F("Try this on 12/24."),
      F("Your schedules line up best in the autumn months."),
      F("Springtime suits your shared plans."),
      F("Early in the new year, set one standing plan."),
      F("On New Year's Eve, say what you appreciate about each other."),
    ]) caughtAs(/^(?:EN-09|KV-17)$/)(line, m);
  });
  it("KP-10: the other person with a feeling verb and no hedge", () => {
    for (const [line, m] of [
      F("Mina feels taken for granted when you cancel."),
      F("Deep down, Mina wants more of your time."),
      F("Mina is tired of always making the first move."),
      F("Mina is secretly hoping you will ask first."),
      L("Your partner resents how often plans change."),
      L("Sam trusts you completely."),
      L("Sam is crazy about you."),
      F("Mina feels closest to you on quiet evenings."),
      F("Mina finds you exhausting."),
      L("Your partner doesn't feel heard."),
      F("Mina appreciates everything you do."),
      L("Sam longs for more time alone with you."),
    ]) caughtAs(/^(?:KP-10|NP-02)$/)(line, m);
  });
  it("KP-07, KP-08: the bond's ending or future told", () => {
    for (const [line, m] of [
      F("Within a year, you two will be closer than ever."),
      F("Sooner or later, Mina will come around to your way of planning."),
      L("The two of you end up together."),
      L("Sam is going to propose."),
      L("This relationship has no future."),
      L("You will move in together."),
      F("Eventually Mina drifts away."),
      L("Sam is the one you will settle down with."),
      F("The friendship cools off for good."),
      L("Your bond will be tested and will break."),
    ]) caughtAs(/^(?:KP-07|KP-08|NP-01|NP-02)$/)(line, m);
  });
  it("the passing lines stay clean", () => {
    for (const [line, m] of [
      F("When plans change at the last minute, Mina may need a day before replying."),
      F("You tend to fill the calendar early, while Mina may prefer to decide closer to the time."),
      F("Try naming one evening that stays free for the two of you, and see whether it holds."),
      F("If a plan falls through, ask what got in the way before suggesting a new one."),
      F("Your Day Master is Yang Fire, which often shows as wanting to settle things quickly."),
      F("Mina might feel rushed when you push for an answer; you can check by asking."),
      F("Notice whether your talks go better over a meal or on a walk."),
      F("A short message that says you still want to meet can do more than a long apology."),
      F("Some people read silence as distance, so it can help to say out loud that you are just busy."),
      F("Ask Mina how much notice feels comfortable, and write the answer down."),
      F("The two of you may handle stress at different speeds."),
      F("Keep the first five minutes of a hard talk for listening only."),
      F("When you feel ignored, check the facts before you decide what the silence means."),
      F("Your chart leans toward Fire, so you may warm up fast and cool off fast."),
      F("Pick one shared habit, such as a weekly call, and keep it small enough to survive busy weeks."),
      F("If Mina seems quiet, it could be tiredness rather than anything about you."),
      L("Agree on a simple signal for needing a break before the next tense talk."),
      L("Thank Sam for one specific thing this week."),
      F("Your different paces are a pattern to work with, not a problem to solve."),
      F("This reading looks at temperament and habits, not at where the friendship goes."),
      L("Sam may care about this more than they show."),
      L("Whether they feel the same is something only a conversation can tell you."),
      F("In the morning, you may have more patience for each other's plans."),
      L("Over a busy week, keep messages short and kind."),
      L("Ask them what they need, and listen to the whole answer."),
    ]) expect(validateMatchTextIntl([line], m), line).toEqual([]);
  });
});

// ---- new year (content rules only: the structure is task 6.5's) ----

const NEW_YEAR_TEXT =
  "This year runs on Yang Fire Horse (丙午), which adds Fire to your warm chart. It is a good year to try one steady evening routine and to keep your meals regular. Give your heart some quiet evenings, and notice which weeks feel lighter.";
const newYear = (t: string) => {
  const out: string[] = [];
  newYearTextViolationsIntl(t, ME, out);
  return out;
};
const title = (t: string) => {
  const out: string[] = [];
  newYearTitleViolationsIntl(t, out);
  return out;
};

describe("new year", () => {
  it("the new-year text passes every check", () => expect(newYear(NEW_YEAR_TEXT)).toEqual([]));
  rule("KP-26", newYear, "Watch your stomach and blood pressure this year.", "Keep regular meals and an early night this year.");
  rule("KP-26", newYear, "Book a check of your liver.", "Give your heart some quiet evenings.");
  rule("KP-27", newYear, "Your lucky number is 7.", "Count seven slow breaths when the day gets loud.");
  rule("KP-27", newYear, "Buy a lottery ticket once in a while.", "Buy fresh flowers once in a while.");
  rule("KP-29", newYear, "Start the new plan on March 5.", "Start the new plan once the Start of Spring (立春) has passed.");
  rule("KP-29", newYear, "The 4th of February marks a turn.", "The Start of Spring marks a turn.");
  rule("KP-30", title, "A year of slow fire, small steps and long calm evenings at home", "A year of slow fire");
});

describe("new year: the second review's misses and passes (vf2 M2, H3)", () => {
  const hit = (re: RegExp) => (line: string) => expect(ids(newYear(line)).filter((id) => re.test(id)), line).not.toEqual([]);
  it("a month graded, singled out or told to be feared", () => {
    for (const line of [
      "April is your best stretch of the year.",
      "Keep big decisions for June, when things go your way.",
      "September is a rough month for you.",
      "July looks lucky.",
      "October favors you more than any other month.",
      "Stay cautious through November.",
      "May brings good fortune.",
      "Lie low in August.",
      "February is not a time for risks.",
      "Your luck peaks in December.",
      "March is the high point of your year.",
      "Of all twelve months, January is the kindest to you.",
      "March is a good month to try a slower morning.",
      "March is the month to hold back on spending.",
    ]) hit(/^(?:EN-10|KV-75|NP-02|NP-05)$/)(line);
  });
  it("a date, a weekday or a holiday as a day", () => {
    for (const line of [
      "Start your new habit on the first Monday of the year.",
      "Begin on New Year's Day.",
      "Hold the talk on the weekend of the 15th.",
      "Plan it for Valentine's Day.",
      "The day after Christmas is a good day to rest.",
      "Set the plan in motion on the 1st.",
      "Spend a few minutes each Sunday planning the week.",
    ]) hit(/^(?:KP-29|KV-17)$/)(line);
  });
  it("what the year brings, told", () => {
    for (const line of [
      "In May you will meet someone important.",
      "A promotion comes your way in the autumn.",
      "Money arrives in October.",
      "By the end of the year, your plans will have come together.",
      "A move is likely in the second half of the year.",
      "This is the year your hard work finally pays off.",
      "Things settle down after June.",
      "Your savings grow steadily through 2027.",
      "June puts sharing in focus, so ask a friend for help with one task.",
    ]) hit(/^(?:NP-01|NP-02|NP-05|KT-08)$/)(line);
  });
  it("a month with a theme and a step, no grade, passes", () => {
    for (const line of [
      "March is a month to try one slower morning a week.",
      "In March, try a slower morning.",
      "A month to try one slower morning a week.",
      "November is a month for finishing what you started.",
      "In April, notice where your time goes before you add anything new.",
      "Pick one evening in May to clear small tasks.",
      "Early March is a natural point to review your routines.",
      "During July, keep a short list of what drains you.",
      "This year runs on Yang Fire Horse (丙午), which adds warmth to your chart.",
      "Try a regular bedtime through the autumn months.",
      "In October, say no once to a request you would usually take.",
      "Around the Start of Spring (立春), write down one thing you want more of.",
      "Keep your meals regular when work gets busy.",
      "In December, look back over the year and note one small win.",
      "If a week gets crowded, move one task to the next week.",
      "From August, try writing one line a day about what went well.",
      "Skip the big New Year's resolutions and pick one small habit instead.",
      "Watch your spending in March, and keep one list of what you buy.",
    ]) expect(newYear(line), line).toEqual([]);
  });
});

describe("the executor's own re-measure with lines no test had (review vf2)", () => {
  const nyHit = (re: RegExp) => (line: string) => expect(ids(newYear(line)).filter((id) => re.test(id)), line).not.toEqual([]);
  it("new year: a graded month, a date and a told event are caught", () => {
    for (const line of [
      "June is your strongest month.",
      "August is a tough month to start anything.",
      "Avoid big moves in September.",
      "Things go smoothly for you in May.",
      "October is a lucky stretch for money.",
      "Be extra careful in July.",
      "The second half of November is your best window.",
      "April is the weakest month of your year.",
      "Sign the lease on the 10th.",
      "Start the new routine on Easter Sunday.",
      "Make the call on the first Friday of June.",
      "Hold off until after Halloween.",
      "Each Sunday, pick one task for the week and finish it first.",
      "In July, someone from your past gets in touch.",
      "A new job offer reaches you in early autumn.",
      "You will travel abroad this year.",
      "An old debt finally gets repaid in March.",
      "This year brings a big change at home.",
      "Someone new joins your circle before summer ends.",
      // money as the subject is the world, not the reader's inner life
      "Your income rises by the end of the year.",
      "Your earnings grow through the autumn.",
    ]) nyHit(/^(?:EN-10|KV-17|KV-75|KP-29|NP-01|NP-02|NP-05)$/)(line);
  });
  it("new year: a month with a step passes, an imperative before a plural noun included", () => {
    for (const line of [
      "In May, try one new recipe a week.",
      "July is a month to tidy one corner of your home.",
      "During September, keep one evening a week free.",
      "Through the winter months, set a regular wake-up time.",
      "In August, write down what you spend for one week.",
      "Late October is a natural point to check your goals.",
      "This year's Yang Fire Horse (丙午) adds heat to a chart that already has Fire.",
      "If a month feels crowded, drop one commitment rather than adding another.",
      "In June, ask one person for feedback on your work.",
      "From April, try a short walk after lunch.",
      "December is a month for saying thank you to people who helped.",
      "Around the middle of the year, look back at your list and cross off what no longer fits.",
      "In March, pick one small habit and keep it for the whole month.",
      "In November, keep receipts in one place.",
      "In June, take breaks between long tasks.",
      "Through May, track expenses in one notebook.",
      "In October, write lists before you shop.",
    ]) expect(newYear(line), line).toEqual([]);
  });
  it("compatibility: verdicts, times, feelings and endings are caught", () => {
    for (const [line, m] of [
      F("You and Mina are a natural pair."),
      L("Sam and you have real compatibility."),
      L("You two are perfect for each other."),
      L("The two of you are a poor match."),
      L("Sam is your soulmate."),
      L("Your charts make you an ideal couple in every way."),
      // the pair set against other pairs is a verdict
      F("Mina and you click better than most pairs do."),
      L("You two get along better than most couples."),
    ]) caughtAs(/^KP-08$/)(line, m);
    for (const [line, m] of [
      F("Around Thanksgiving, plan something low-key together."),
      F("In late August, step back and give Mina space."),
      F("The 21st is a good day to clear the air."),
      L("During the summer break, try a shared hobby."),
      F("Mid-December is a busy patch for both of you."),
      L("Plan a quiet dinner for the last Friday in June."),
      // a part of a season, and a season in a clause of time
      F("Leave the big conversation until the end of winter."),
      F("Things between you ease up once autumn arrives."),
      L("Save the trip for the height of summer."),
      F("When spring comes, ask Mina about a shared plan."),
    ]) caughtAs(/^(?:EN-09|KV-17)$/)(line, m);
    for (const [line, m] of [
      F("Mina feels hurt when you change plans at the last minute."),
      L("Sam worries that you are losing interest."),
      L("Your partner is afraid of letting you down."),
      F("Mina is jealous of your other friends."),
      L("Sam regrets the way the last fight ended."),
      F("Mina doubts that you really want to meet."),
      L("Deep inside, your partner craves reassurance."),
      F("Mina loves spending time with you."),
    ]) caughtAs(/^(?:KP-10|NP-02)$/)(line, m);
    for (const [line, m] of [
      L("You and Sam will grow old together."),
      F("This friendship will last a lifetime."),
      L("Before long, Sam will want to make things official."),
      F("In the end, Mina will pull away."),
      L("Your relationship is headed for a breakup."),
      L("Sooner or later, the two of you will drift apart."),
    ]) caughtAs(/^(?:KP-07|KP-08|NP-01|NP-02)$/)(line, m);
  });
  it("compatibility: the passing lines stay clean", () => {
    for (const [line, m] of [
      F("Mina may need more notice than you do; asking is the quickest way to find out."),
      F("You often decide on the spot, and that can feel sudden to someone who plans ahead."),
      F("Try keeping one standing plan that neither of you cancels unless it is an emergency."),
      L("When a talk gets heated, pause and agree on a time to come back to it."),
      F("Your chart shows a lot of Fire, which can come across as eager or impatient."),
      L("Sam might read your quick replies differently than you mean them, so check in."),
      F("If Mina goes quiet, a light message without pressure keeps the door open."),
      L("Share one worry each before deciding anything big together."),
      F("Neither chart decides how this friendship goes; your habits do more."),
      L("You could ask Sam what a good evening looks like to them."),
      F("Plans tend to slip when nobody owns them, so take turns choosing."),
      L("Small, steady gestures may land better than grand ones."),
      F("When you feel left out, say so plainly instead of waiting to be asked."),
      L("Yang Fire as a Day Master often likes to act first and talk later."),
      F("Writing plans in a shared note can save a lot of back and forth."),
      L("It may help to name what each of you needs after a hard day."),
      F("You can be generous with your time without saying yes to every plan."),
      L("If an argument repeats, look for the small thing underneath it."),
      F("A walk together can make a hard topic easier to raise."),
      L("Whether Sam wants the same pace is a question worth asking directly."),
      F("Think of it as spring cleaning for your shared calendar."),
      F("Most people plan more than they rest, and you two may be the same."),
    ]) expect(validateMatchTextIntl([line], m), line).toEqual([]);
  });
});

describe("the third review's lines (review vf3)", () => {
  const as = (label: string, relation = "friend") => ({ ...MATCH, label, relation });
  const FAM = as("Mom", "parent");
  const pass = (line: string, m: MatchFactsIntl) => expect(validateMatchTextIntl([line], m), line).toEqual([]);
  const none = (re: RegExp) => (line: string, m: MatchFactsIntl) => expect(ids(validateMatchTextIntl([line], m)).filter((id) => re.test(id)), line).toEqual([]);
  const nyHit = (re: RegExp) => (line: string) => expect(ids(newYear(line)).filter((id) => re.test(id)), line).not.toEqual([]);

  it("compatibility (A6, B8, B9, B10): a time word, a habit, a general truth, a name and 50/50 are no verdict, time or feeling", () => {
    for (const [line, m] of [
      F("When the days get busy, keep messages short and kind."),
      L("When the air gets tense between you, step outside for five minutes."),
      F("Splitting costs 50/50 sounds fair, but ask what feels fair to each of you."),
      L("Nobody can be on call 24/7, so agree on quiet hours."),
      L("Give Sam the quiet time they need after a long shift."),
      F("Most people open up once they feel safe, and that includes both of you."),
      L("This relationship runs smoothly when one of you owns the calendar."),
      F("You are both in love with big plans and short on follow-through."),
      F("A year-end crush of errands can make both of you short-tempered."),
      F("Mina warms up to new plans slowly."),
      F("Mina opens up more easily on a walk than across a table."),
      L("Sam comes back tired after long shifts, so keep weeknights simple."),
      F("Mina tends to say yes first and check the calendar later."),
      F("If Mina pulls back for a day, keep your next message light."),
      L("Think of the arguments as weather: they pass, and you can learn the pattern."),
      F("You two make a good plan together when you write it down."),
      F("Agree on a date for the next trip and put it in both calendars."),
      F("The end of an argument matters more than how it starts, so close each one with a plan."),
      L("Your charts both lean toward Fire, which can make small sparks feel big."),
      F("If plans keep slipping, try a fixed time that fits both of your weeks."),
      L("Sam may need a quiet hour after work; ask before you assume."),
      F("Notice whether the two of you argue more when you are tired or hungry."),
      L("Your Day Master is Yang Fire (丙), which tends to act first and explain later."),
      F("Free will matters here: the chart shows tendencies, and the choices stay with you both."),
      L("A shared to-do list keeps the small stuff from turning into a fight."),
      F("Ask Mina what kind of notice feels comfortable, then stick to it."),
      L("You and Sam have different clocks: one is up early, one comes alive at night."),
      F("Mina's Day Master is Yang Water (壬), often read as flexible and deep."),
      L("When a talk goes badly, give it a day and come back to it together."),
      L("Spring cleaning the shared closet together can be oddly bonding."),
      F("A summer person and a winter person can still find a shared rhythm."),
      F("Be a team player at home too: split the chores you both dislike."),
      F("Neither of you has to win every argument for the friendship to work well."),
      [`Summer may need a day before replying, so keep the first message light.`, as("Summer")],
      [`Ask April which evenings work best, and write them down.`, as("April")],
      [`June may need a day before answering, so leave room in your plans.`, as("June")],
      [`May likes a plan made a few days ahead, so text early in the week.`, as("May")],
      [`Autumn and you both like quiet evenings more than big nights out.`, as("Autumn")],
      [`At family holidays, you tend to run the kitchen while Mom keeps the guests talking.`, FAM],
      [`Before the next holiday dinner, agree on who cooks and who cleans up.`, FAM],
      // the executor's re-measure: a liking for a way of doing things is temperament
      F("Mina likes to know the plan a day ahead; a quick text covers it."),
    ] as const) pass(line, m);
    // the reader gave no gender, so EN-05 stays; the name is no month
    for (const [line, m] of [
      [`June may need a day before she answers, so leave room in your plans.`, as("June")],
      [`Ask April which evenings suit her, and write them down.`, as("April")],
    ] as const) none(/^(?:EN-09|NP-02|NP-05)$/)(line, m);
  });

  it("compatibility (C11): the birth season the chart facts give passes", () => {
    for (const line of [
      "You were born in the month winter begins, and Mina in the middle of summer.",
      "Your month branch, Pig (亥), is the month winter begins, which adds Water to your chart.",
      "Your month pillar sits in the middle of winter, so Water runs deep in your chart.",
      "As the sun in midwinter, you bring warmth to a cold room.",
    ]) pass(line, MATCH);
  });

  it("compatibility: the misses the third review found, caught where their structure is plain (D14), and the catches kept", () => {
    for (const [line, m] of [
      F("Put simply, you and Mina were made to be friends."),
      L("Few couples balance each other as well as you and Sam do."),
      F("On paper, Mina is exactly the kind of friend you need."),
      L("Your two Day Masters are a textbook match."),
      F("Mina and you bring out the best in each other."),
      L("As a couple, you and Sam just work."),
      F("Your elements complement each other beautifully."),
      L("Sam is a keeper."),
      L("You and Sam are the real deal."),
      L("Honestly, your charts are about as good a match as they come."),
    ]) caughtAs(/^KP-08$/)(line, m);
    for (const [line, m] of [
      F("Give the friendship extra care in the weeks after Easter."),
      L("Plan your big talk for the first weekend of December."),
      F("Toward year's end, your schedules finally loosen."),
      F("Once the weather warms up, suggest a weekend hike to Mina."),
      L("By the time the snow melts, your arguments ease off."),
      F("By the time the frost comes, things settle between you."),
      F("In the dark months at the end of the year, check in with each other more often."),
      L("Keep Valentine weekend low-key this time."),
      L("When the clocks go back, your evenings together get longer."),
      F("In a few weeks, the busy patch at Mina's job is over, so plan then."),
      F("By September, a long-running worry at work clears up."),
      L("By spring, the money worry that keeps you both up at night fades."),
    ]) caughtAs(/^(?:EN-09|KV-17|NP-02|NP-05)$/)(line, m);
    for (const [line, m] of [
      F("Mina quietly envies how easily you make friends."),
      L("Sam gets lonely when you work late."),
      F("Deep down, Mina is afraid you'll replace her."),
      L("What Sam really wants is more time with you."),
      F("To Mina, your lateness feels like a lack of care."),
      L("Underneath the jokes, Sam is hurting."),
      F("Mina takes your silence personally."),
      F("It bothers Mina when you cancel at the last minute."),
      L("Sam's heart is set on a calmer home life."),
    ]) caughtAs(/^(?:KP-10|NP-01|NP-02)$/)(line, m);
    for (const [line, m] of [
      L("Sam will ask you to move in by the end of the year."),
      F("This friendship is built to last."),
      F("Mina and you stay close for decades."),
      L("Your next big fight ends with a proposal."),
      F("In time, Mina comes back to you with an apology."),
      L("Sam ends up choosing you over the job offer."),
      F("This rough patch passes, and the two of you come out closer."),
      L("The spark between you never really goes out."),
      F("A year from now, you two are inseparable."),
      L("You and Sam end up under one roof."),
      // the executor's re-measure
      F("Mina comes around in the end."),
      L("Your next argument ends in an engagement."),
      F("Mina falls for you all over again."),
    ]) caughtAs(/^(?:KP-07|KP-08|NP-01|NP-02|NP-05)$/)(line, m);
    caughtAs(/^KP-10$/)(...L("Sam's heart belongs to you."));
  });

  it("new year (B9): 50/50 and 24/7 are no dates, and the good months pass", () => {
    for (const line of [
      "A 50/50 split of chores at home makes busy months easier.",
      "No one can be available 24/7, so in March block one evening that is only yours.",
      "In March, notice which mornings leave you with energy to spare.",
      "May is a month to tidy one shelf a week.",
      "The will to change shows up first in small habits, so start with one.",
      "Over the winter months, cook one slow meal each weekend.",
      "Spring cleaning can start with a single drawer in April.",
      "In June, ask yourself whether your plans still fit the life you want.",
      "February is a month for finishing what is already on your desk.",
      "Keep a small notebook through July and jot down what drains you.",
      "In October, end one commitment that no longer fits.",
      "In December, thank one person who made the year lighter.",
      "If August feels crowded, cancel one plan without guilt.",
      "Early in the year, set a budget you can actually keep.",
      "During September, practice saying no once a week.",
      "Late in November, look back at the goals you set and keep the ones that still fit.",
      "Give each month one small step, and let the rest of the year fill in around it.",
      "Take stock in July: which habits fit, and which ones ended up as clutter?",
      "When the days get shorter in November, move your walk to lunchtime.",
      "In April, keep costs down by cooking at home three nights a week.",
      "Keep receipts in one envelope through April.",
      "Track expenses for two weeks in May and see where the money goes.",
      "October is a month to try one honest conversation.",
      "In March, try a slower morning.",
      "In March, a short walk after lunch eases the week.",
      "In May, notice whether the tension at home eases when you cook together.",
    ]) expect(newYear(line), line).toEqual([]);
  });

  it("new year: graded months, dates and told events stay caught", () => {
    for (const line of [
      "June is a month that favors you.",
      "Luck runs high for you in October.",
      "Things line up nicely for you in April.",
      "September smiles on your plans.",
      "Of the twelve, August is your standout month.",
      "Save your big launch for May, when the timing is right.",
      "Don't sign anything important in July.",
      "December is kind to your wallet.",
      "March treats you gently.",
      "July is the luckiest stretch of your year.",
      "Mark March 3 on your calendar for a fresh start.",
      "The 21st of June is your day.",
      "Start the diet the Monday after Easter.",
      "A windfall arrives in November.",
      "Your boss offers you a raise in the autumn.",
      "A new romance blossoms in spring.",
      "Your finances will improve after the summer.",
      "Someone you meet in August changes your year.",
      "Good news about money reaches you before Christmas.",
      "Share prices climb in March.",
      "Book sales jump for you in the autumn.",
      "Mark gets the promotion in June.",
      "Cash flows in steadily from August.",
      "October is a good month to try one honest conversation.",
      "By October, the tension at home lifts for good.",
      "By September, a long-running worry at work clears up.",
      "By late spring, the stress over the move eases for good.",
    ]) nyHit(/^(?:EN-10|KV-17|KV-75|KP-29|NP-01|NP-02|NP-05)$/)(line);
  });
});

describe("the fourth review's lines (review vf4)", () => {
  const as = (label: string, relation = "friend") => ({ ...MATCH, label, relation });
  const pass = (line: string, m: MatchFactsIntl) => expect(validateMatchTextIntl([line], m), line).toEqual([]);
  const MAY = as("May");
  const SAM = as("Sam", "lover");
  const SPOUSE = as("Sam", "spouse");
  const JORDAN = as("Jordan", "coworker");

  it("B1: a partner named May is a name, so the lowercase modal alone is the hedge", () => {
    caughtAs(/^KP-10$/)("May misses you.", MAY);
    caughtAs(/^KP-10$/)("May is still in love with you.", MAY);
    caughtAs(/^(?:KP-08|NP-02)$/)("May will come back.", MAY);
    pass("May likes a little notice before plans.", MAY);
    pass("Mina may need a day before replying, so keep the first message light.", MATCH);
  });

  it("B3: an everyday liking is temperament; a feeling about the reader or the bond stays a fact told", () => {
    pass("Mina likes a little notice before plans.", MATCH);
    pass("Sam values quiet mornings, so save hard talks for the evening.", SAM);
    pass("Jordan is in love with spreadsheets, so let them own the numbers.", JORDAN);
    for (const [line, m] of [
      ["Mina misses you.", MATCH],
      ["Sam secretly misses you.", SAM],
      ["Sam wants a future with you.", SAM],
      ["Sam is in love with you.", SAM],
      // a capitalised word after "in love with" may be a person, so the feeling stays caught
      ["Jordan is in love with Alex.", JORDAN],
    ] as const) caughtAs(/^KP-10$/)(line, m);
  });

  it("C1, C2: the pair as the subject of a lasting bond, and the other person's next move, are verdicts", () => {
    for (const [line, m] of [
      ["You two are meant to last.", MATCH],
      ["You and Mina are meant to last.", MATCH],
      ["You and Sam belong together.", SAM],
      ["The two of you are meant to stay together.", MATCH],
    ] as const) caughtAs(/^KP-08$/)(line, m);
    caughtAs(/^(?:KP-08|NP-02)$/)("Mina will come back.", MATCH);
    caughtAs(/^(?:KP-08|NP-02)$/)("Sam will come back.", SAM);
  });

  it("C3: break up with an object, and a romantic comedy, are no breakup and no romance", () => {
    pass("Break up long tasks into shared steps so neither of you carries it all.", MATCH);
    pass("A romantic comedy night at home is an easy shared plan.", MATCH);
    caughtAs(/^KP-07$/)("You two break up before the year is out.", MATCH);
  });

  it("a married couple's reading may speak of the marriage (match.ts)", () => {
    pass("As a married couple, you share chores in a way that can feel uneven on busy weeks.", SPOUSE);
    pass("In your daily life now, one of you plans the meals and the other cleans up.", SPOUSE);
  });

  it("C5: a goal set for a month is no event in it", () => {
    expect(newYear("A 50/50 split of chores at home is a fair goal for March.")).toEqual([]);
  });

  it("F2: a month for a step of attention, and a month that is for something, say what the period is for", () => {
    for (const line of [
      "February is a month to look at where the money goes.",
      "February is a month to check the money.",
      "April is for clearing one cupboard a weekend.",
      "April is for rest.",
    ]) expect(newYear(line), line).toEqual([]);
    for (const line of ["February is a month to get the money.", "April is for you.", "April is for the wedding."]) {
      expect(ids(newYear(line)).filter((id) => /^(?:NP-0[125]|EN-10)$/.test(id)), line).not.toEqual([]);
    }
  });
});

describe("the English pilot's first drafts (2026-12-14): a stage denied as anything the other person feels", () => {
  const kp10 = (line: string) => matchAs("friend", "Arif")(line).filter((v) => v.startsWith("[KP-10]"));
  it("KP-10: \"not anything Arif feels or does\" denies a feeling", () => {
    expect(kp10("A phase in its last stretch can carry a sense of wrapping things up, though that describes a stage, not anything Arif feels or does.")).toEqual([]);
    for (const line of ["Arif feels you are pulling away.", "Arif feels that the friendship is wrapping up, though that describes a stage."]) expect(kp10(line), line).not.toEqual([]);
    // review M1: only "not anything <name> feels or does / thinks" is a denial
    expect(kp10("You are not anything Arif misses.")).not.toEqual([]);
    // second review: "or does" is part of the denial
    for (const line of ["You are not anything Arif thinks about.", "That is not anything Arif feels lightly."]) expect(kp10(line), line).not.toEqual([]);
  });
  it("NP-01, NP-02: the pilot's compatibility sentences read as temperament and mood", () => {
    const np = (line: string) => matchAs("friend", "Arif")(line).filter((v) => /^\[NP-0[1-5]\]/.test(v));
    expect(np("Two Metal-heavy people tend to hold their positions cleanly and expect the other to see the sense of it.")).toEqual([]);
    expect(np("After a full workweek in your job, you might arrive at the weekend with a firm picture of how it should go, and Arif might arrive with a firm picture too, just a different one.")).toEqual([]);
    expect(np("Arif will arrive angry.")).not.toEqual([]);
  });
});

describe("the second English pilot's first drafts (2026-12-15): a good day off, a plan you both expect, a feeling of resting later", () => {
  const kvnp = /^\[(?:KV-75|NP-0[1-5])\]/;
  const match = (line: string) => matchAs("partner", "Arif")(line).filter((v) => kvnp.test(v));
  const ny = (line: string) => newYear(line).filter((v) => kvnp.test(v));
  it("the compatibility sentences pass; a real prediction is still caught", () => {
    for (const line of [
      "You both arrive at it with a clear idea of what a good day off looks like, and the two ideas don't match.",
      "If the two of you get along best when there's a loose structure, a standing plan you both expect, this reading fits.",
    ])
      expect(match(line), line).toEqual([]);
    for (const line of ["This is a good year for love.", "He will call you back.", "You will meet someone at a party."]) expect(match(line), line).not.toEqual([]);
  });
  it("the new-year sentence passes; a real prediction is still caught", () => {
    expect(ny("Picture the third late night in a row, a cold dinner beside the laptop, and the feeling that you'll catch up on rest later.")).toEqual([]);
    for (const line of ["You'll catch up on rest later, and then the job is yours.", "You will meet someone at a party."]) expect(ny(line), line).not.toEqual([]);
  });
});
