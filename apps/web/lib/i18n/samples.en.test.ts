import { readFileSync } from "node:fs";
import { TEMPLATES, computeChart, type DrawnCard, type TemplateId } from "@starlog/core";
import golden from "@content/eval/intl/golden.en.json";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildTarotContextEn } from "@/lib/ai/cardsIntl";
import { buildMatchFactsIntl } from "@/lib/ai/prompts/intl/match";
import { buildNewYearFactsIntl } from "@/lib/ai/prompts/intl/newyear";
import { buildSajuFactsIntl } from "@/lib/ai/prompts/intl/saju";
import { aiTellViolationsEn, commonTarotViolationsIntl, commonViolationsIntl, modelNameViolationsIntl, userTextOfIntl } from "@/lib/ai/validateIntl";
import { newYearTextViolationsIntl, premiumCommonViolationsIntl, validateMatchTextIntl } from "@/lib/ai/validatePremiumIntl";
import { profileTextIntl, sajuTextViolationsIntl } from "@/lib/ai/validateSajuIntl";
import { SajuBody, TarotInputBody } from "@/lib/api/inputs";
import { BirthBodyIntl } from "@/lib/api/inputsIntl";
import { INTL_PLACES, toSajuInputIntl } from "@/lib/birthPlacesIntl";
import { INTL_USD_CENTS } from "@/lib/intlPrice";
import { DeepTarotBody } from "@/lib/premium/inputs";
import { MatchBodyIntl, NewYearBodyIntl } from "@/lib/premium/inputsIntl";
import { DEFAULT_SAJU_FORM } from "@/lib/sajuForm";
import { SAMPLE_LABEL, SAMPLE_PRODUCTS, sampleEn, type SampleProduct } from "./samples.en";

/**
 * Plan 2026-12-07 task 8.1: the English sample readings (content/i18n/en/samples.json), one per product that has a reading of
 * its own (the 2027 set is two of them), shown on /en/pricing#sample-<product> and at the lock spots (components/pay/EnLock.tsx).
 * Each was taken from the English mocks on one golden input (content/eval/intl/golden.en.json) and edited by hand; each
 * paragraph passes its product's text validator, the no-prediction rule included, against that golden input's facts. Each
 * carries the "Sample reading" label and names no real person. Edits are drafts for the owner's review (O7): this file is
 * what keeps an edit inside the rules.
 */

type Drawn = { cardId: string; orientation: "upright" | "reversed" };
interface TarotEntry {
  id: string;
  input: unknown;
  context: { templateId: TemplateId };
  cards: Drawn[];
}
interface SajuEntry {
  id: string;
  body: unknown;
}
interface GoldenEn {
  evalNow: string;
  products: { tarot: TarotEntry[]; saju: SajuEntry[]; "tarot-deep": TarotEntry[]; match: SajuEntry[]; "newyear-2027": SajuEntry[] };
}

const G = golden as unknown as GoldenEn;
const NOW = Date.parse(G.evalNow);
/** The English saju body, as goldenIntl.test.ts reads it: SajuBody with 5.1's BirthBodyIntl in place of BirthBody. */
const SajuBodyEn = SajuBody.safeExtend({ birth: BirthBodyIntl });

beforeEach(() => vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1"));
afterEach(() => vi.unstubAllEnvs());

type Birth = ReturnType<typeof BirthBodyIntl.parse>;
const chartOf = (birth: Birth) => computeChart(toSajuInputIntl({ ...DEFAULT_SAJU_FORM, ...birth }));
const placeLabel = (birth: Birth) => INTL_PLACES.find((p) => p.id === birth.placeId)!.label;

function entryOf<K extends keyof GoldenEn["products"]>(product: K, id: string): GoldenEn["products"][K][number] {
  const entry = (G.products[product] as Array<{ id: string }>).find((e) => e.id === id);
  if (!entry) throw new Error(`${product}: no golden input "${id}"`);
  return entry as GoldenEn["products"][K][number];
}

function tarotCtx(entry: TarotEntry, deep: boolean) {
  const input = deep ? DeepTarotBody.shape.input.parse(entry.input) : TarotInputBody.parse(entry.input);
  const drawn: DrawnCard[] = TEMPLATES[entry.context.templateId].positions.map((position, slot) => ({
    cardId: entry.cards[slot]!.cardId,
    orientation: entry.cards[slot]!.orientation,
    position,
    slot,
  }));
  return buildTarotContextEn(entry.context.templateId, drawn, input);
}

/** Every finding the product's text checks give on `text`, read against the golden input `id` (soft ones count too). */
function findings(product: SampleProduct, id: string, text: string): string[] {
  const out: string[] = [];
  // the checks every English text gets, the no-prediction rule (NP-01 to NP-05) among them, with no reader words to excuse a hit
  commonViolationsIntl(text, "", out);
  modelNameViolationsIntl(text, out);
  aiTellViolationsEn([text], out);
  if (product === "tarot" || product === "tarot-deep") {
    const ctx = tarotCtx(entryOf(product, id), product === "tarot-deep");
    commonTarotViolationsIntl(text, ctx, out);
    if (product === "tarot-deep") premiumCommonViolationsIntl(text, [text], out, userTextOfIntl(ctx));
  } else if (product === "saju") {
    const body = SajuBodyEn.parse(entryOf("saju", id).body);
    const facts = buildSajuFactsIntl(chartOf(body.birth), NOW, { loveStatus: body.loveStatus, workStatus: body.workStatus }, { placeLabel: placeLabel(body.birth) });
    sajuTextViolationsIntl([text], facts.check, out, profileTextIntl(facts.check));
  } else if (product === "newyear-2027") {
    const body = NewYearBodyIntl.parse(entryOf("newyear-2027", id).body);
    const n = buildNewYearFactsIntl(chartOf(body.birth), { loveStatus: body.loveStatus, workStatus: body.workStatus }, { placeLabel: placeLabel(body.birth) });
    newYearTextViolationsIntl(text, n.check.facts, out);
    premiumCommonViolationsIntl(text, [text], out);
  } else {
    const body = MatchBodyIntl.parse(entryOf("match", id).body);
    const m = buildMatchFactsIntl(
      chartOf(body.me.birth),
      chartOf(body.partner.birth),
      { relation: body.relation, label: body.partner.label, concern: body.concern, meProfile: { loveStatus: body.me.loveStatus, workStatus: body.me.workStatus } },
      NOW,
      { placeLabel: placeLabel(body.me.birth) },
    );
    out.push(...validateMatchTextIntl([text], m.check));
  }
  return out;
}

const HANGUL = /\p{Script=Hangul}/u;
/** /en/pricing's own bans (pricing.en.page.test.tsx), since every sample is shown there too. */
const PRICING_WORDS = /\b(?:countdown|timer|only|left|hurry|limited|save|saving|discount|deal|was|score|buy|purchase|checkout|refund)\b|%|7 days|seven days/i;
/** The partners' names of the golden inputs: invented, but names all the same, which a sample does not use. */
const GOLDEN_NAMES = G.products.match.map((entry) => (entry.body as { partner: { label: string } }).partner.label).filter((label) => label.trim().length > 0);

describe("the English sample readings (plan 2026-12-07 task 8.1)", () => {
  it("are five, one for each product with a reading of its own (the set is the 2027 and compatibility readings together)", () => {
    expect([...SAMPLE_PRODUCTS].sort()).toEqual(Object.keys(INTL_USD_CENTS).filter((id) => id !== "set-2027").sort());
    for (const product of SAMPLE_PRODUCTS) expect(sampleEn(product), product).not.toBeNull();
    expect(sampleEn("set-2027")).toBeNull();
    expect(sampleEn("nothing")).toBeNull();
  });

  it("each carry the label \"Sample reading\", a line on whose example it is, and exactly one paragraph (design 4: one sample paragraph)", () => {
    expect(SAMPLE_LABEL).toBe("Sample reading");
    for (const product of SAMPLE_PRODUCTS) {
      const sample = sampleEn(product)!;
      expect(sample.label, product).toBe("Sample reading");
      expect(sample.setup, product).toMatch(/\bmade-up\b/);
      expect(sample.paragraphs.length, product).toBe(1);
      for (const paragraph of sample.paragraphs) expect(paragraph.trim().length, product).toBeGreaterThan(40);
    }
  });

  it("each come from a golden input of its own product", () => {
    for (const product of SAMPLE_PRODUCTS) expect(() => entryOf(product, sampleEn(product)!.golden), product).not.toThrow();
  });

  it.each(SAMPLE_PRODUCTS.map((product) => [product] as const))("%s: every paragraph, and the paragraphs together, pass the product's text validator with no finding", (product) => {
    const sample = sampleEn(product)!;
    for (const text of [...sample.paragraphs, sample.paragraphs.join("\n")]) expect(findings(product, sample.golden, text), text).toEqual([]);
  });

  it("the validator above is live: a forecast in a sample's place fails it, for every product", () => {
    for (const product of SAMPLE_PRODUCTS) {
      const found = findings(product, sampleEn(product)!.golden, "You will meet someone new in March, and the offer is guaranteed.");
      expect(found.some((line) => /\[NP-0[1-5]\]/.test(line)), product).toBe(true);
    }
  });

  it("name no real person, no partner name of the golden inputs, and carry no Hangul and none of the pricing page's banned words", () => {
    expect(GOLDEN_NAMES.length).toBeGreaterThan(0);
    for (const product of SAMPLE_PRODUCTS) {
      const sample = sampleEn(product)!;
      const all = [sample.label, sample.setup, ...sample.paragraphs].join("\n");
      for (const name of GOLDEN_NAMES) expect(all, `${product} ${name}`).not.toMatch(new RegExp(`\\b${name}\\b`, "i"));
      expect(all, product).not.toMatch(HANGUL);
      expect(all, product).not.toMatch(PRICING_WORDS);
      // no gendered pronoun: the example person is nobody
      expect(all, product).not.toMatch(/\b(?:he|she|him|his|her|hers)\b/i);
    }
  });

  it("are read through the loader only: no page or component imports the JSON file itself", () => {
    const loader = readFileSync(new URL("./samples.en.ts", import.meta.url), "utf8");
    expect(loader).toMatch(/@content\/i18n\/en\/samples\.json/);
    for (const file of ["../../app/(intl)/en/pricing/page.tsx", "../../components/pay/EnLock.tsx"]) {
      const text = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(text, file).not.toMatch(/samples\.json/);
      expect(text, file).toMatch(/@\/lib\/i18n\/samples\.en/);
    }
  });
});
