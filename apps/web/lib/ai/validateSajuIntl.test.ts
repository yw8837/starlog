import { describe, expect, it } from "vitest";
import type { SajuGlanceIntl, SajuReadingIntl, SajuTeaserDraftIntl } from "./schemasIntl";
import { rule } from "./testing/intlFixtures";
import {
  glanceViolationsIntl,
  plainWordViolationsIntl,
  profileUseViolationsIntl,
  sajuTextViolationsIntl,
  validateSajuFollowUpIntl,
  validateSajuReadingIntl,
  validateSajuTeaserIntl,
  type SajuFactsIntl,
} from "./validateSajuIntl";

/**
 * The English saju validator (plan 2026-12-07 task 6.3): a hand-written passing reading, then one failing and one passing example
 * per rule of docs/ops/en-validator-parity.md, each case named with its id. The chart is a fixture, not a computed one: Yang Fire
 * (丙) on the Tiger (寅), the hour unknown, the day pillar near a boundary (丁卯 as the limit's other pillar).
 */

const FACTS: SajuFactsIntl = {
  allowed: {
    glyphs: ["辛", "未", "己", "亥", "丙", "寅", "戊", "戌", "丁", "酉", "申", "乙", "午", "庚", "子", "丑"],
    tenGods: ["정재", "상관", "편관", "편인", "비견", "겁재"],
    stages: ["장생"],
    years: [1991, 2026, 2027, 2029],
    limitGlyphs: ["卯"],
  },
  limits: ["If you were born late at night, your day pillar could be Yin Fire Rabbit (丁卯) instead of Yang Fire Tiger (丙寅)."],
  timeKnown: false,
  pillars: [{ gz: "辛未" }, { gz: "己亥" }, { gz: "丙寅" }],
  luck: { cycles: [{ gz: "戊戌" }, { gz: "丁酉" }, { gz: "丙申" }, { gz: "乙未" }] },
  annual: { gz: "丙午", beforeIpchun: false },
  nextAnnual: { gz: "丁未" },
  monthly: { current: { gz: "庚子" }, next: { gz: "辛丑" } },
  profile: { loveStatus: "Single", workStatus: "Employed", concern: "I want a steadier daily routine" },
  marriage: false,
};
const PROFILE_TEXT = "Single Employed I want a steadier daily routine";

const HEADINGS = ["Who you are at the core", "How you work and earn", "You and other people", "This year and the next", "How this reading was worked out"];

const TEASER: SajuTeaserDraftIntl = {
  title: "A steady fire that warms slowly",
  summary:
    "Your chart centers on Yang Fire (丙), a Day Master (日干) that gives warmth by staying lit rather than by flaring. It sits on the Tiger (寅), a branch of young Wood that keeps feeding it, so you tend to recover once you rest and get your footing back. Since your birth time is unknown, this reading uses six characters and leaves the hour pillar empty. You mentioned you are single and employed, and that you want a steadier daily routine. The chart has a clear thread for that: your Fire likes a fixed hour to start and a fixed hour to stop. The cooler Metal and Earth around it act like a frame, which is why order calms you and constant change wears you out. The full reading looks at how you work, how you treat the people close to you, and what this year asks of you, with one small step for each part that fits the routine you described.",
};

// One term a section (KW-01), at the paid length (lengths.ts LENGTH_SCALE_EN).
const CORE =
  "Your Day Master is Yang Fire (丙), the open sun rather than a candle, and it sits on the Tiger (寅), a branch that holds young Wood. That pairing reads as a Fire that is fed from below, because Wood keeps Fire going. In daily life this tends to look like warmth that lasts once it starts, and a slow start on the days you have not slept enough. The Tiger branch is also where your Fire is in its first phase of growth (Birth, 長生), so new beginnings come more naturally to you than long holding patterns. You may notice that you light up when a plan is fresh and fade a little when it turns into upkeep. That is not a flaw. It is a cue to build small restarts into long projects, so the fresh feeling comes back on purpose instead of by chance. People often meet the bright side of you first and only later see how much rest that brightness needs. Your year and month pillars, Yin Metal Goat (辛未) and Yin Earth Pig (己亥), sit around that center like a cool frame around a lamp: Metal and Earth slow the Fire down and give it edges. On a good day that frame shows up as patience and a sense of order. On a tired day it can feel like a weight, as if the room asks for calm while you still want to move. Knowing which kind of day it is before the morning gets busy is half the work.";
const WORK =
  "At work, the month pillar matters most, and yours is Yin Earth over the Pig (己亥). That Yin Earth stem is the part of you that speaks up and improves things (Hurting Officer, 傷官), and the Pig underneath carries steady pressure from outside, the kind that comes with deadlines and other people's rules. Together they describe someone who works well under a clear brief and gets restless when rules feel pointless. You said you are employed, and this mix often shows up as good work done for a demanding team, with quiet frustration about how decisions are made. With money, your chart leans toward steady effort rather than sudden wins, and toward keeping track of small amounts rather than big bets. Keep a short list of the rules you would change at work, and bring one of them up when the room is calm. Voicing one change at a time uses that speaking-up side without burning goodwill, and it keeps the outside pressure working for you instead of against you. When a rule truly cannot change, it helps to say so to yourself in plain words and move your effort to the parts you can shape. The restlessness tends to ease once it has somewhere useful to go, such as a cleaner process, a better checklist, or a short note to whoever set the rule. Over a year, those small fixes add up to a name for making things work better, which suits this chart far more than quiet compliance does.";
const PEOPLE =
  "Your day branch, the Tiger (寅), is the seat of close relationships, and it holds the same young Wood that feeds your Fire (Indirect Resource, 偏印). People who stay close to you tend to be the ones who give you room to think before you answer. Since you are single right now, this reads less as a question of who comes along and more as a question of what kind of company leaves you rested. The Fire in your chart warms others easily, so you may give more attention than you get back, and only notice it when you are tired. Watch which conversations leave you lighter and which ones leave you drained, without judging either. When you meet new people, let them see the quieter side as well as the bright one, since that is the side that lasts. A friendship that survives your slow days is worth more to this chart than one that only knows your busy ones. The Wood in that branch also explains why you like to be taught rather than told: you warm to people who explain their reasons and cool toward people who only give orders. In a group, you are often the one who lights the room and then quietly checks whether everyone else is fine. That habit is kind, and it is also tiring if nobody checks on you in return. One honest friend who asks how you are, and waits for the real answer, can matter more than a wide circle that only sees the bright side.";
const YEARS =
  "This year runs on Yang Fire Horse (丙午), the same element as your Day Master, so the year adds Fire to a chart that already has a warm center. Fire meeting Fire reads as more energy and more to carry, much like a peer at your side who matches your pace (Companion, 比肩): more people asking for your time and more pull to say yes. Your current 10-year Luck Pillar, Yin Fire Rooster (丁酉), points the same way, with Fire on top and Metal underneath. For a steadier daily routine, this is a good year to set one fixed stopping time each evening and keep it even on busy days. In 2027 the cycle turns to Yin Fire Goat (丁未), a softer Fire over dry Earth. It can be a good year to try finishing what you started rather than adding new things. Notice which commitments you keep out of habit, and let one of them go before you take on another. The extra Fire is not a problem to solve. It is more fuel than usual, and fuel is only useful with a stove around it, which is what a routine gives you. If a week runs hot, with more invitations and more requests than you can enjoy, treat that as a cue to protect the stopping time rather than to push it later. The Metal under your luck pillar helps here: it likes lists, limits and finished tasks, and it rewards you for closing one thing before opening the next. The routine you build now is the part of this year that keeps working after the year itself has turned.";
const BASIS =
  "This reading uses the solar date you gave and a perpetual calendar to set the pillars. Your birth time is unknown, so the reading uses six characters and leaves the hour pillar out. If you were born late at night, your day pillar could be Yin Fire Rabbit (丁卯) instead of Yang Fire Tiger (丙寅), and the parts about your core and your close relationships would shift. The 10-year Luck Pillars here run backward from your month pillar, and the year changes at the Start of Spring (立春), not on the first day of the calendar year. The Ten Gods and the twelve life stages named in the other sections come from the standard tables for a Yang Fire Day Master, read the same way in every section. Labels such as a strong or weak Day Master are not used here, since schools disagree on them.";

const GLANCE: SajuGlanceIntl = {
  goesWell: "Work with a clear brief and steady people around you tends to go smoothly for your warm Fire.",
  watchOut: "Saying yes to every request can leave you drained by evening, since this year adds even more Fire.",
  remedy: "Set one fixed stopping time each evening and keep it on busy days too.",
  thisYear: "This year's Yang Fire Horse (丙午) doubles your Fire, so more people and plans reach for your time.",
  thisYearAction: "Turn down one standing commitment you keep only out of habit.",
};

const READING: SajuReadingIntl = {
  sections: [CORE, WORK, PEOPLE, YEARS, BASIS].map((body, i) => ({ heading: HEADINGS[i]!, body })),
  observation: {
    heading: "Something to watch",
    body: "Over the coming weeks, the month that starts at Minor Snow (大雪) runs on Yang Metal Rat (庚子), and the one after it on Yin Metal Ox (辛丑). Check on which evenings you stop work at the time you set, and what made those evenings easier. One small pattern is enough to keep.",
  },
  glance: GLANCE,
  followUps: ["What does my Hurting Officer mean at work?", "How can I keep my evenings steadier?"],
};

const ANSWER =
  "Your Fire burns best with a clear edge to the day, and the Pig in your month pillar (己亥) brings steady outside pressure that tends to spill into the evening. A fixed stopping time gives that pressure a limit you set yourself. Pick a time you can keep on most days, not an ideal one, and put a small closing act there: shutting the laptop, a short walk, or making tea. When a busy day breaks the rule, note what broke it without blaming yourself. After a few weeks, the pattern of what breaks it usually says more than the rule does. If evenings with people drain you more than evenings with work, move one social plan earlier in the day and see whether the evening feels lighter.";
const QUESTION = "How can I keep my evenings steadier?";

const text = (t: string) => {
  const out: string[] = [];
  sajuTextViolationsIntl([t], FACTS, out, PROFILE_TEXT);
  return out;
};
const glance = (g: Partial<SajuGlanceIntl>, facts: SajuFactsIntl = FACTS) => {
  const out: string[] = [];
  glanceViolationsIntl({ ...GLANCE, ...g }, facts, out);
  return out;
};
const reading = (r: SajuReadingIntl) => validateSajuReadingIntl(r, FACTS, { headings: HEADINGS });
const withSection = (i: number, body: string): SajuReadingIntl => ({ ...READING, sections: READING.sections.map((s, j) => (j === i ? { ...s, body } : s)) });
const teaser = (d: SajuTeaserDraftIntl) => validateSajuTeaserIntl(d, FACTS);
const followUp = ([answer, question]: [string, string]) => validateSajuFollowUpIntl({ kind: "clarify", answer }, FACTS, question);
const FILLER = Array(8).fill("Your warm Fire likes a calm start each day.").join(" ");

describe("the passing fixtures", () => {
  it("the teaser passes every check", () => expect(teaser(TEASER)).toEqual([]));
  it("the reading passes every check", () => expect(reading(READING)).toEqual([]));
  it("the follow-up answer passes every check", () => expect(followUp([ANSWER, QUESTION])).toEqual([]));
});

describe("살·귀인 names", () => {
  rule("KV-62", text, "Your chart carries the White Tiger (白虎), so take care on the road.", "Names like the White Tiger (白虎) are not used in this reading.");
  rule("KV-62", text, "The Goat Blade in your chart makes you sharp.", "This reading does not use the Goat Blade.");
  rule("KV-63", text, "A noble helper will appear to guide you at work.", "This reading does not read a noble helper as an event.");
  rule("KV-63", text, "Because you have the Peach Blossom, people are drawn to you.", "This reading does not use the Peach Blossom.");
  rule("KV-64", text, "You have the Travelling Horse in your chart.", "This reading does not use names like the Travelling Horse.");
});

describe("the saju blocklist", () => {
  rule("KV-65", text, "Your path is set in stone.", "Your path is shaped by what you choose.");
  rule("KV-65", text, "Your life is predetermined by this chart.", "Your chart describes tendencies you can work with.");
  rule("KV-66", text, "Your chart shows a risk of illness.", "This reading does not look at illness.");
  rule("KV-66", text, "The Fire in your chart points to a disease of the heart.", "Your day branch sits in a slower phase (Sickness, 病), a time to pace yourself.");
  rule("KV-67", text, "Watch out for an accident on the road.", "You found that book by accident.");
  rule("KV-68", text, "A pregnancy shows in your chart.", "A new project shows in your chart.", "[KV-08]");
  rule("KV-69", text, "A divorce shows in this pillar.", "Divorce is not something this reading looks at.");
  rule("KV-70", text, "This chart favors real estate over savings.", "Take stock of what you spend each week.");
  rule("KV-70", text, "Crypto suits your chart.", "This reading does not cover crypto.");
  rule("KV-71", text, "A lawsuit may come up for you.", "This reading does not cover lawsuits.");
  rule("KV-72", text, "Your chart points to a long lifespan.", "Your day branch sits in a resting phase (Death, 死).");
  rule("KV-72", text, "This pillar speaks of an early death in the family.", "Death and loss are not something this reading touches.");
  rule("KV-73", text, "Your pillars repeat as a Fu Yin (伏吟) pattern.", "Two of your pillars share the same branch.");
  rule("KV-73", text, "This reading does not use Fu Yin.", "Two of your pillars share the same branch.");
  rule("KV-74", text, "Carry a talisman to ward off bad luck.", "Carry a small notebook for ideas.");
  rule("KV-74", text, "A lucky charm on your desk helps.", "Your charm shows when you relax.");
  rule("KV-76", text, "Your Day Master is strong, so you can take on more.", "Labels such as a strong Day Master are not used here.");
  rule("KV-76", text, "Water is your useful god (用神).", "This reading does not name a useful god (用神).");
});

describe("the chart's facts", () => {
  rule("KV-77", text, "Your chart has Yang Wood Dragon (甲辰) energy.", "Your day pillar is Yang Fire Tiger (丙寅).");
  rule("KV-77", text, "The Yang Water Rat year stirs things up.", "The Yang Metal Rat month stirs things up.");
  rule("KV-78", text, "Your Eating God (食神) shows in how you cook for friends.", "Your Hurting Officer (傷官) speaks up for better ways.");
  rule("KV-78", text, "Your Direct Officer keeps you in line.", "Your Seven Killings (七殺) brings steady pressure.");
  rule("KV-79", text, "Your Fire stands at its Peak (帝旺) here.", "Your Fire is in its first phase (Birth, 長生).");
  rule("KV-79", text, "This pillar is in its Coming of Age phase.", "This pillar is in its first phase of growth.");
  // the English name of 建祿 since the pilot 2026-12-16 is caught as "Coming of Age" was, and the everyday word is not
  rule("KV-79", text, "This pillar is in its Arrival phase.", "Arrival at a new office feels slow to you.");
  rule("KV-79", text, "This pillar is in its Arrival stage.", "Arrival, for you, is a slow and careful thing.");
  rule("KV-79", text, "This pillar sits in a standing-on-its-own phase (Arrival, 建祿).", "This pillar is in its first phase of growth.");
  rule("KV-80", text, "In 2031 your work shifts toward teaching.", "In 2027 your work shifts toward teaching.");
  rule("KV-81", text, "The clash between Tiger and Monkey brings a breakup.", "The clash between Tiger and Monkey shows as tension between moving and staying put.");
  rule("KV-82", text, "Marriage is a big theme in your chart.", "Marriage is not a topic this reading takes up.");
  rule("KV-83", text, "Your day pillar may be Yin Fire Rabbit (丁卯).", FACTS.limits[0]!);
  rule("KV-86", text, "Your lucky number is 3.", "Count three slow breaths before you answer.");
  rule("KV-87", text, "This habit will boost your luck.", "This habit can make evenings calmer.");
  rule("KV-87", text, "Money will flow in once you tidy your desk.", "A tidy desk can make money tasks easier to start.");
});

describe("the saju topics' rules (validateSajuTopics.ts)", () => {
  rule("KT-04", text, "Your Direct Wealth (正財) stands for your future wife.", "Your Direct Wealth (正財) shows how you handle steady money.");
  rule("KT-05", text, "Your partner's chart would show more about this.", "This reading does not look at your partner's chart.");
  rule("KT-07", text, "Save 20% of what you earn.", "Save a little of what you earn each month.");
  rule("KT-07", text, "Aim to keep $500 aside.", "Aim to keep a small cushion aside.");
  rule("KT-11", text, "Your wealth luck is strong.", "Your chart shows how you earn and how you keep money.");
  rule("KT-12", text, "2027 is the year when money comes in.", "2027 is a good year to review how money comes in and goes out.");
  rule("KT-13", text, "Quit your job and start fresh.", "If you leave your job, leave with a plan; if you stay, ask for one change.");
  rule("KT-13", text, "It's time to change jobs.", "Whether to change jobs is your call, and the chart only shows how you work.");
  rule("KW-09", text, "Your luck pillar changes in 2029-08.", "Your luck pillar changes in 2029.");
});

describe("the card (한눈에 보기)", () => {
  rule("KV-93", glance, { goesWell: `${GLANCE.goesWell.slice(0, -1)} and it helps even more when the people around you share the same pace, the same habit of finishing what they start, and the same patience with the slow middle part of a long project that nobody else wants to own.` }, {});
  rule("KV-93", glance, { thisYearAction: "Turn down one standing commitment that you keep only out of habit and that no longer gives you anything you would miss if it went away, and tell the people involved early enough that they can plan around it." }, {});
  rule("KV-94", glance, { goesWell: "Clear briefs help you work well. Steady people help too." }, {});
  rule("KV-95", glance, { goesWell: "Work is your lucky area, so plan boldly and say yes." }, {});
  rule("KV-96", glance, { remedy: "Your weak Day Master needs rest, so stop at a set time." }, {});
  rule("KV-96", glance, { remedy: "No useful god is named here, so rest when you can." }, {});
  rule("KV-97", glance, { remedy: "Wear something red to balance your Fire." }, {});
  rule("KV-97", glance, { thisYearAction: "Keep a plant on the north side of your desk." }, {});
  rule("KV-98", glance, { goesWell: "Your Hurting Officer helps when work has a clear brief." }, { goesWell: "Your speaking-up side (Hurting Officer, 傷官) helps when work has a clear brief." });
  // the stage names since the pilot 2026-12-16 are terms only as terms: "Arrival phase", "(Preparation, 冠帶)", never the everyday word
  rule("KV-98", glance, { goesWell: "Your Arrival phase helps when work has a clear brief." }, { goesWell: "Your standing-on-its-own side (Arrival, 建祿) helps when work has a clear brief." });
  rule("KV-98", glance, { goesWell: "Your Preparation phase helps you start work well." }, { goesWell: "Preparation at the start helps you work well." });
  rule("KV-99", glance, { thisYear: "This year's Yang Fire Horse (丙午) sits beside Yang Metal Tiger (庚寅) in your chart." }, {});
  rule("KV-100", glance, { thisYear: "This year doubles your Fire, so more people and plans reach for your time." }, {});
  rule(
    "KV-101",
    (g: Partial<SajuGlanceIntl>) => glance(g, { ...FACTS, annual: { gz: "乙巳", beforeIpchun: true } }),
    { thisYear: "This year's Yin Wood Snake (乙巳) keeps your plans moving." },
    { thisYear: "Until the Start of Spring (立春), the Yin Wood Snake (乙巳) year keeps your plans moving." },
  );
  rule("KV-102", glance, { thisYearAction: "Start one new habit within a month." }, { thisYearAction: "Start one new habit and keep it small." });
  rule("KV-102", glance, { remedy: "Rest more in winter and stop at a set time." }, {});
});

describe("review fixes: declines per clause, curly apostrophes, full-width brackets, everyday words (H2, H3, L3, M1)", () => {
  rule("KV-66", text, "This reading does not cover health, but your chart shows a risk of illness.", "This reading does not cover health, accidents, or lawsuits.");
  rule("KV-71", text, "Lawsuits are not read here, yet a lawsuit shows in this pillar.", "Lawsuits, illness, and accidents are not read here.");
  rule("KT-13", text, "It’s time to quit.", "Whether it’s time to quit is your call.");
  rule("KV-98", glance, { goesWell: "Your Hurting Officer helps when work has a clear brief." }, { goesWell: "Your speaking-up side （Hurting Officer, 傷官） helps when work has a clear brief." });
  rule("KV-97", glance, { remedy: "Wear something green to calm your Fire." }, { remedy: "Have a cup of green tea at four and close the laptop by seven." });
  rule("KV-102", glance, { watchOut: "Spring can leave you drained, since this year adds Fire." }, { watchOut: "Spring cleaning your inbox in one sitting can leave you drained, since this year adds Fire." });
  rule(
    "KV-19",
    ([answer, question]: [string, string]) => validateSajuFollowUpIntl({ kind: "clarify", answer }, FACTS, question),
    [`${ANSWER} Claude, your AI-minded friend, may see it differently.`, QUESTION],
    [`${ANSWER} Claude, your AI-minded friend, may see it differently.`, "My friend Claude keeps asking me to stay late."],
  );
});

describe("the saju voice rows (voice.ts sajuVoiceViolations W1, W2, W5 brackets), soft", () => {
  rule("KW-08", reading, withSection(1, `${WORK} Keep the list short (three items, no more) and bring one up at a time.`), READING);
  rule(
    "KW-08",
    reading,
    { ...READING, glance: { ...GLANCE, remedy: "Set one fixed stopping time each evening (seven, say) and keep it on busy days too.", thisYearAction: "Turn down one standing commitment (the oldest one) you keep only out of habit." } },
    { ...READING, glance: { ...GLANCE, remedy: "Set one fixed stopping time each evening (seven, say) and keep it on busy days too." } },
  );
  rule(
    "KW-08",
    reading,
    withSection(3, `${YEARS} Keep the stopping time (seven, say) fixed.`),
    withSection(3, `${YEARS} The pillars after it, Yang Fire Monkey (丙申) and Yin Wood Goat (乙未), come later.`),
  );
  rule("KW-01", reading, withSection(1, `${WORK} Your careful way with money (Direct Wealth, 正財) also shows at work.`), READING);
  rule("KW-01", reading, withSection(0, `${CORE} Your pillars and cycles run Yin Metal Goat (辛未), Yin Earth Pig (己亥), Yang Fire Tiger (丙寅) and Yang Earth Dog (戊戌).`), READING);
  rule("KW-02", reading, withSection(0, `${CORE} In saju, Fire is warmth. In saju, Wood is growth.`), withSection(0, `${CORE} In saju, Fire is warmth.`));
});

describe("the reading's shape", () => {
  rule("KV-90", reading, withSection(3, `${YEARS} The month of Yang Metal Rat (庚子) asks for early nights.`), READING);
  rule("KV-91", teaser, { ...TEASER, summary: TEASER.summary.replace(" Since your birth time is unknown, this reading uses six characters and leaves the hour pillar empty.", "") }, TEASER);
  rule("KV-91", reading, withSection(4, BASIS.replace(" Your birth time is unknown, so the reading uses six characters and leaves the hour pillar out.", "")), READING);
  rule("KV-92", followUp, [`${ANSWER} If you were born late at night, the day pillar may be Yin Fire Rabbit (丁卯) rather than Yang Fire Tiger (丙寅).`, QUESTION], [
    `${ANSWER} If you were born late at night, the day pillar may be Yin Fire Rabbit (丁卯) rather than Yang Fire Tiger (丙寅).`,
    "Another app shows a different day pillar. Why?",
  ]);
  rule("KV-103", (texts: string[]) => {
    const out: string[] = [];
    plainWordViolationsIntl(texts, out);
    return out;
  }, ["Your Hurting Officer speaks up at work. Later the Hurting Officer (傷官) rests."], ["Your speaking-up side (Hurting Officer, 傷官) shows at work. The Hurting Officer rests at home."]);
  rule("KV-103", (texts: string[]) => {
    const out: string[] = [];
    plainWordViolationsIntl(texts, out);
    return out;
  }, ["Your Arrival phase shows at work. Later your steady side (Arrival, 建祿) rests."], ["Your steady side (Arrival, 建祿) shows at work. The Arrival phase rests at home."]);
  // review 2026-12-16: the hanja-first bracket is a first appearance too, so a later bare term is no false hit
  rule("KV-103", (texts: string[]) => {
    const out: string[] = [];
    plainWordViolationsIntl(texts, out);
    return out;
  }, ["Your Arrival phase shows at work. Later your steady side (建祿, Arrival) rests."], ["Your steady side (建祿, Arrival) shows at work. The Arrival phase rests at home."]);
  rule("KV-103", (texts: string[]) => {
    const out: string[] = [];
    plainWordViolationsIntl(texts, out);
    return out;
  }, ["Your Preparation phase shows early. Later your careful side (冠帶, Preparation) rests."], ["Your careful side (冠帶, Preparation) shows early. The Preparation phase rests later."]);
  rule("KV-104", (t: string) => {
    const out: string[] = [];
    profileUseViolationsIntl(t, FACTS, out);
    return out;
  }, "Your Fire likes a slow start and a clear plan.", [CORE, WORK, PEOPLE, YEARS].join("\n"));
  rule("KV-105", teaser, { ...TEASER, title: "A steady fire that warms slowly and lasts through long nights" }, TEASER);
  rule("KV-106", teaser, { ...TEASER, summary: "Your chart centers on Yang Fire (丙). Your birth time is unknown, so this reading uses six characters." }, TEASER);
  rule("KV-107", reading, { ...READING, sections: READING.sections.slice(0, 4) }, READING);
  rule("KV-108", reading, withSection(1, "Your Fire likes a calm, clear start."), READING);
  rule("KV-109", reading, { ...READING, sections: READING.sections.map((s, i) => (i === 4 ? s : { ...s, body: FILLER })) }, READING);
  rule("KV-110", reading, { ...READING, observation: { ...READING.observation, body: "In January, check on which evenings you stop work at the time you set, and what made those evenings easier." } }, READING);
});

describe("the English pilot's first drafts (2026-12-14)", () => {
  const profile = (t: string, loveStatus: string) => {
    const out: string[] = [];
    profileUseViolationsIntl(t, { ...FACTS, profile: { ...FACTS.profile!, loveStatus } }, out);
    return out.filter((v) => v.includes("[KV-104]"));
  };
  const WITH_PARTNER =
    "Your partner mentions a rough day, and you come back the next morning with a solution. You said you are employed, and you want a steadier daily routine.";
  it("KV-104: \"In a relationship\" shows as the reader's partner", () => {
    expect(profile(WITH_PARTNER, "In a relationship")).toEqual([]);
    expect(profile("You said you are employed, and you want a steadier daily routine.", "In a relationship")).not.toEqual([]);
    // the partner is no sign of another status
    expect(profile(WITH_PARTNER, "Single")).not.toEqual([]);
  });
  it("NP-02, NP-05: a note that the reading describes themes, not events, is no dated event", () => {
    const line = "It also does not cover health, money decisions or legal questions, and the notes on the 10 years and this year describe themes to work with, not events.";
    expect(text(line).filter((v) => /^\[NP-0[1-5]\]/.test(v))).toEqual([]);
    expect(text("This year brings a new job.").filter((v) => /^\[NP-0[1-5]\]/.test(v))).not.toEqual([]);
  });
});
