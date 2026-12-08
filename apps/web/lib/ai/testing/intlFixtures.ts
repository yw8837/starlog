import { cardAliasesIn, cardNameIn } from "@starlog/core";
import { describe, expect, it } from "vitest";
import type { IntlCard, IntlTarotContext } from "../validateIntl";

/**
 * Test support for the English validators (plan 2026-12-07 task 6.3), imported by validateIntl.test.ts,
 * validateSajuIntl.test.ts and validatePremiumIntl.test.ts only. Written by hand: no model output.
 */

const show = (input: unknown) => (typeof input === "string" ? input : JSON.stringify(input)).replace(/\s+/g, " ").slice(0, 80);

/**
 * One rule of docs/ops/en-validator-parity.md: `fail` must produce a finding marked `[id]` and `pass` none. The other findings
 * of `run` do not matter here; the passing fixtures of each file are checked whole. lib/ai/validatorParity.test.ts finds these
 * calls by the text `rule("<id>"`.
 */
export function rule<T>(id: string, run: (input: T) => string[], fail: T, pass: T, marker = `[${id}]`): void {
  describe(id, () => {
    it(`${id} fails: ${show(fail)}`, () => expect(run(fail).filter((v) => v.includes(marker))).not.toEqual([]));
    it(`${id} passes: ${show(pass)}`, () => expect(run(pass).filter((v) => v.includes(marker))).toEqual([]));
  });
}

type Facts = { facts: string[]; misdescriptions: Array<[wrong: string, regex: string]>; gloss: Record<string, string> };

/**
 * The Starlog deck's picture facts in English, translated by hand from content/kb (cards.generated.json imagery.decks.starlog).
 * The deck draws animals, never people.
 */
export const STARLOG_EN: Record<string, Facts> = {
  "major-17-star": {
    facts: [
      "One large gold eight-rayed star shines in the middle, with seven small gold stars around it.",
      "A white rabbit sits on the grassy bank with the tip of its right foot in the water.",
      "It pours water from two navy jars with star patterns, the right paw's jar into the pond and the left paw's onto the ground.",
      "The water poured on the ground splits into five streams that run down into the pond.",
      "Round ripples spread across the pond where the water falls.",
      "A bluebird sits on a branch on the right.",
      "Mountains rise far off on the left, and small white flowers bloom on the grassy bank.",
      "The sky full of stars is a deep navy night.",
    ],
    misdescriptions: [
      ["six or eight small stars", String.raw`\b(?:six|eight|6|8) small (?:gold |white )?stars\b`],
      ["seven small white stars", String.raw`\bseven small white stars\b`],
      ["a cat pours the water", String.raw`\bcat\b[^.?!]{0,30}\bpour`],
      ["a naked woman pours the water", String.raw`\b(?:naked|nude|woman|maiden)\b`],
    ],
    gloss: {
      waning: "hope and energy blur and it gets hard to trust yourself",
      blocked: "recovery is held up for a while and feels slow",
      excess: "you pour everything out for others until your own pond runs dry",
    },
  },
  "cups-03": {
    facts: [
      "Two white rabbits and a cat gather and raise gold cups high in a toast.",
      "The cat in the middle stands facing forward and holds its cup highest.",
      "The two rabbits wear white flower crowns, and the cat wears a pointed navy hat.",
      "A heap of harvest lies in front: pumpkins, grapes, apples and pears.",
      "The rabbit on the right holds a bunch of grapes in its other paw.",
      "Past an arch of white flowering vines, a blue sky and a seaside town show.",
    ],
    misdescriptions: [
      ["four people dance", String.raw`\bfour (?:people|figures|dancers)\b`],
      ["lying drunk", String.raw`\bdrunk\b|\bpassed out\b`],
      ["the middle figure shows its back", String.raw`\b(?:shows its back|back to us)\b`],
      ["three women toast", String.raw`\bthree women\b`],
    ],
    gloss: {
      excess: "fun runs over until your body and your tasks fall behind",
      waning: "the party cools and a distance opens up",
      blocked: "a celebration together is put off or you feel left out of it",
    },
  },
  "swords-02": {
    facts: [
      "A cat sits on a stone bench with its eyes covered by a white cloth.",
      "Its two front paws cross over its chest, raising two swords over its shoulders.",
      "The sea spreads behind it, with rocks rising out of the water.",
      "A crescent moon hangs in the upper right of the sky.",
      "Under its feet is a bumpy floor of gray rock.",
      "The cat wears a pointed navy hat and a star-patterned cloak.",
      "The sky is an evening sky with stars, and moonlight falls on the sea.",
    ],
    misdescriptions: [
      ["eyes open, looking ahead", String.raw`\beyes (?:are |wide )?open\b|\bopen eyes\b`],
      ["swords stuck in the ground", String.raw`\bswords? (?:are )?(?:stuck|planted) in the ground\b`],
      ["a full moon", String.raw`\bfull moon\b`],
      ["a woman in white sits blindfolded", String.raw`\bwoman\b`],
    ],
    gloss: {
      blocked: "too much information keeps the decision stuck",
      waning: "the standoff you held loosens and it is time to decide",
      excess: "holding out too long makes the pressure grow",
    },
  },
  "major-10-wheel-of-fortune": {
    facts: [
      "A large gold wheel in the middle carries the letters T, A, R, O between Hebrew letters.",
      "Inside the wheel are alchemy signs and eight spokes.",
      "On top of the wheel sits a cat in an Egyptian headdress, holding a sword upright.",
      "A gold snake slides down the left side of the wheel.",
      "On the right, a red beast in a star-patterned cloak grips the wheel and climbs up.",
      "In the four corners, on clouds, a winged rabbit, an eagle, a bull and a lion each hold an open book.",
      "Small stars twinkle in the blue sky between the clouds.",
    ],
    misdescriptions: [
      ["a goddess turns the wheel", String.raw`\bgoddess\b`],
      ["people cling to the wheel", String.raw`\bpeople\b[^.?!]{0,20}\bwheel\b`],
      ["an orange wheel", String.raw`\borange wheel\b`],
      ["an angel in a corner", String.raw`\bangel\b`],
    ],
    gloss: { blocked: "the flow catches for a while and seems to stop", waning: "a high point turns full circle and comes back down" },
  },
  "major-00-fool": {
    facts: [
      "A cat at the edge of a rocky cliff lifts one foot and steps forward.",
      "The cat does not tilt its head back; it looks straight ahead and smiles.",
      "A navy bundle with star and crescent patterns hangs from the end of a brown wooden stick over its shoulder.",
      "It holds a single white rose at its chest.",
      "Behind on the left, a white rabbit in a star-patterned cloak runs up with its front paws raised.",
      "The cat wears a pointed navy hat with crescents and stars and a star-patterned navy cloak.",
      "A gold sun spreads its rays in the upper right.",
      "Snow-covered peaks line up behind.",
    ],
    misdescriptions: [
      ["falling off the cliff", String.raw`\bfall(?:s|ing)? off\b`],
      ["walking with eyes closed", String.raw`\beyes closed\b`],
      ["a white dog follows", String.raw`\bdog\b`],
      ["looking up at the sky", String.raw`\blooks? up at the sky\b`],
      ["a young man walks the cliff edge", String.raw`\byoung man\b`],
    ],
    gloss: {
      excess: "excitement runs ahead and you leap without checking your footing",
      blocked: "you want to step out but fear or circumstances keep you from the first step",
      internalized: "you sit still on the outside but inside you are already packing to go",
    },
  },
  "major-02-high-priestess": {
    facts: [
      "A black pillar marked B stands on the left and a white pillar marked J on the right, and a cat sits between them.",
      "The navy curtain behind it is covered in red pomegranates and green leaves.",
      "Its two front paws hold a scroll on its lap, and the letters TORA show in full.",
      "In front of the pointed navy hat is a gold crown curving to both sides with a round orb glowing in the middle.",
      "A single white cross is fixed on the chest of its white robe.",
      "A large gold crescent moon lies by its right foot.",
      "It wears a star-patterned navy cloak and a white robe whose hem flows to the floor.",
      "A round moon hangs in the evening sky beside the right pillar.",
    ],
    misdescriptions: [
      ["reading an open book", String.raw`\bopen book\b|\breading a book\b`],
      ["white pillar left, black pillar right", String.raw`\bwhite pillar (?:on|to) the left\b|\bblack pillar (?:on|to) the right\b`],
      ["the scroll half hidden", String.raw`\bhalf[- ]hidden\b`],
      ["a woman sits between the pillars", String.raw`\bwoman\b`],
    ],
    gloss: {
      internalized: "you keep what you sense to yourself and let it simmer",
      excess: "holding back words goes so far it feels like a wall",
      blocked: "busyness and noise drown out your intuition",
    },
  },
  "wands-01": {
    facts: [
      "A white furry paw comes out of a white cloud on the right and grips a wooden wand upright.",
      "Bright rays spread in every direction behind the wand.",
      "Green leaves sprout at the tip and on the side shoots of the wand.",
      "Eight leaves fall around the wand.",
      "A castle with pointed roofs sits on a hill on the left.",
      "Below are a river and a stone bridge, cypress trees on the right and mountains far off.",
      "A big rock sits in front, with white flowers blooming low on both sides.",
    ],
    misdescriptions: [
      ["a burning wand", String.raw`\b(?:burning|flaming) wand\b`],
      ["a hand from a cloud on the left", String.raw`\bcloud on the left\b`],
      ["a human hand from the cloud", String.raw`\bhand\b`],
    ],
    gloss: {
      blocked: "you want to start but the spark does not catch",
      excess: "eagerness runs ahead and you scatter across too many starts",
      internalized: "the idea is still growing only inside you",
    },
  },
  "pentacles-04": {
    facts: [
      "A cat hugs one pentacle tightly to its chest with both front paws.",
      "One pentacle sits on top of its pointed hat.",
      "Its two hind paws stand on two pentacles.",
      "It sits facing forward on a stone wall.",
      "Behind it stands a walled town with spires, a banner with a lily crest and a stone bridge.",
      "The sky is covered in gray clouds, and dry leaves are scattered on the ground.",
    ],
    misdescriptions: [
      ["handing out pentacles", String.raw`\bhand(?:s|ing)? out\b|\bgives? (?:the )?pentacles? away\b`],
      ["five pentacles", String.raw`\bfive pentacles\b`],
      ["a crowned man clutches a pentacle", String.raw`\bman\b|\bcrowned\b`],
    ],
    gloss: { excess: "worry makes you grip tighter and turn stingy", waning: "the tight grip loosens and you share and let things flow" },
  },
  "cups-10": {
    facts: [
      "A rainbow arches across the sky with ten gold cups lined up on it.",
      "A cat and a white rabbit stand with their backs turned, arms around each other's waists, lifting their outer paws toward the rainbow.",
      "On the right, a kitten and a small rabbit hold paws and dance.",
      "Far off on the right is a red-roofed house with a tower.",
      "A stone bridge spans the river, with woods and mountains behind.",
      "The sky is blue with white clouds.",
      "White and pink flowers fill the grass in front.",
    ],
    misdescriptions: [
      ["children look up at the rainbow", String.raw`\bchildren\b`],
      ["a family sits around a table", String.raw`\btable\b`],
      ["a man and a woman watch the rainbow", String.raw`\b(?:man|woman)\b`],
    ],
    gloss: {
      blocked: "the picture of the relationship you hope for and the real one do not line up",
      internalized: "calm on the surface with discontent piling up underneath",
    },
  },
  "swords-08": {
    facts: [
      "A cat stands blindfolded with a white cloth, its upper body and front paws wrapped in cloth.",
      "Eight swords are stuck in the ground around the cat, three on the left and five on the right.",
      "The swords are at the sides, and the way in front of the cat is open.",
      "The cloth wraps only its upper body; its hind paws are free.",
      "A castle shows on a hill behind on the right.",
      "Puddles lie in the muddy ground at its feet.",
      "The cat wears a pointed navy hat and a star-patterned cloak.",
    ],
    misdescriptions: [
      ["fully trapped by the swords", String.raw`\b(?:fully|completely) (?:surrounded|trapped)\b`],
      ["tied down to the feet", String.raw`\bfeet (?:are )?(?:tied|bound)\b`],
      ["a woman in red is tied up", String.raw`\bwoman\b`],
    ],
    gloss: { waning: "the thoughts that bound you loosen and a way out shows", excess: "fear grows and you can move even less" },
  },
};

/** A drawn card as the English validators read it. */
export function intlCard(position: string, cardId: string, orientation: "upright" | "reversed" = "upright", mode = ""): IntlCard {
  const data = STARLOG_EN[cardId]!;
  return {
    position,
    cardId,
    orientation,
    name: cardNameIn(cardId, "en"),
    aliases: cardAliasesIn(cardId, "en"),
    facts: data.facts.map((text, i) => ({ id: `${cardId}#${i + 1}`, text })),
    misdescriptions: data.misdescriptions.map(([wrong, regex]) => ({ wrong, regex })),
    reversedGloss: orientation === "reversed" ? data.gloss[mode] ?? "" : "",
  };
}

/** The tarot context the tarot and deep-tarot fixtures share: a work question, two chips and a note. */
export function tarotContext(cards: IntlCard[], extra: Partial<IntlTarotContext> = {}): IntlTarotContext {
  return {
    question: "How can I find a calmer rhythm at work?",
    conditions: [
      { label: "What weighs on you", value: "Too much on my plate" },
      { label: "What you want", value: "A calmer rhythm" },
    ],
    note: "I keep saying yes to every request",
    relational: false,
    letGo: false,
    bannedWords: ["ex", "crush", "breakup", "dating"],
    cards,
    ...extra,
  };
}
