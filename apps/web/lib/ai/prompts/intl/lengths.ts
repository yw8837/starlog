/**
 * English length targets for the paid readings (plan 2026-12-07 task 6.2): the Korean validators' character bands (characters
 * without spaces) kept as they are, turned into words by LENGTH_SCALE_EN, with the Korean ±25% tolerance (lib/ai/validate.ts
 * TOLERANCE). docs/ops/en-validator-parity.md names the Korean rule of each band. The free readings keep PROFILES.en.lengthFactor.
 */
export type KoBand = readonly [number, number];

export const TOLERANCE_EN = 0.25;

/**
 * English words per Korean character without spaces, measured on the repo's two parallel texts (review M3, core.test.ts): the
 * birth cards' lines, 1,738 characters to 1,055 words (0.607), and the Starlog picture facts, 1,599 to 970 (0.607). The free
 * readings' 0.42 would ask paid English for about 30% less than the Korean says.
 */
export const LENGTH_SCALE_EN = 0.6;

/** A Korean character count as English words. */
export const words = (koChars: number) => Math.round(koChars * LENGTH_SCALE_EN);

/** The band a validator accepts, in words: the targets widened by the tolerance (0 for the bands Korean checks exactly). */
export function wordBand([min, max]: KoBand, tolerance = TOLERANCE_EN): [number, number] {
  return [Math.floor(words(min) * (1 - tolerance)), Math.ceil(words(max) * (1 + tolerance))];
}

/** A floor a section must reach, in words (the Korean floors are a target less the tolerance). */
export const wordFloor = (koMin: number, tolerance = TOLERANCE_EN) => Math.floor(words(koMin) * (1 - tolerance));

/** How a prompt asks for a band. */
export const wordTarget = ([min, max]: KoBand) => `${words(min)} to ${words(max)} words`;

/** The Korean bands, by the English part that uses them; `exact` bands are checked without the tolerance, as in Korean. */
export const LENGTHS = {
  // tarot (validate.ts validateTarotTeaser, validateTarotReading)
  keyword: [2, 24],
  teaserCard: [250, 350],
  verdict: [1, 75],
  cardSection: [150, 360],
  tarotTotal: [2000, 2600],
  scenarioBody: [20, 140],
  observation: [60, 200],
  followUp: [1, 40],
  answer: [150, 450],
  // saju (validateSajuTeaser, mainShareViolations, glanceViolations)
  sajuTitle: [2, 16],
  sajuSummary: [250, 400],
  sajuSection: [150, 900],
  sajuTotal: [2100, 3200],
  glance: [20, 60],
  glanceAction: [10, 45],
  // deep tarot (validatePremium.ts)
  deepTeaser: [300, 400],
  deepPosition: [260, 340],
  deepCrossing: [350, 450],
  deepAxis: [220, 300],
  deepStaff: [380, 500],
  deepTiming: [150, 250],
  deepAction: [80, 160],
  deepObservation: [80, 180],
  // new year (validatePremium.ts titleViolations, validateNewYearTeaser, validateNewYearPartA, monthViolations, validateNewYearPartC);
  // task 6.5 splits the Korean month (280–380) into a theme to watch and a step to try, the two summing to the Korean band
  newyearTitle: [3, 18],
  newyearTeaser: [300, 400],
  newyearOverview: [500, 700],
  newyearLuck: [300, 450],
  newyearArea: [280, 400],
  newyearMonthTheme: [210, 290],
  newyearMonthStep: [70, 90],
  newyearClosing: [250, 380],
  newyearObservation: [80, 180],
  // compatibility (validatePremium.ts validateMatchTeaser, validateMatchPartA, validateMatchPartB, validateMatchFollowUp); task 6.6
  // turns the Korean four three-month bands (300–400) into four themes for the year, each split into where the two tend to clash
  // and how to treat each other, the two summing to the Korean band
  matchTeaser: [300, 400],
  matchSection: [550, 750],
  matchClash: [230, 310],
  matchCare: [70, 90],
  matchTogether: [300, 420],
  matchAction: [80, 160],
  matchObservation: [80, 180],
} as const satisfies Record<string, KoBand>;

/** Floors of the reading's shorter sections (validate.ts validateTarotReading: connection 100, timing 60, alternatives 80, action 40). */
export const FLOORS = { connection: 100, timing: 60, alternatives: 80, action: 40 } as const;

/**
 * What the Korean prompts ask, inside the validators' wider bands: the tarot reading's shorter sections (prompts/tarot.ts formats,
 * review M5) and the saju reading's sections, the first six and the basis (prompts/saju.ts SAJU_FORMATS, review H4).
 */
export const TARGETS = {
  connection: [220, 320],
  timing: [150, 240],
  alternatives: [150, 240],
  action: [150, 240],
  sajuSection: [300, 450],
  sajuBasis: [300, 550],
} as const satisfies Record<string, KoBand>;
