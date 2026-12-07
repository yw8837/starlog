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
