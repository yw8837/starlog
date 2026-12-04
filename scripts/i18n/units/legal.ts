import { vi } from "vitest";
import PrivacyPage from "@/app/(ko)/privacy/page";
import TermsPage from "@/app/(ko)/terms/page";
import type { Unit } from "./index";
import { pageBlocks } from "./pageText";

/**
 * The privacy policy and the terms (plan 2026-12-02 Stage T, 1.7), inventoried for counting and the review sheets only:
 * nothing here writes, changes or translates a policy. One unit per top-level block of the page's <article> (the header,
 * each notice, each article), `legal:<privacy|terms>:<slug of the block's first line>`, so an id follows the block's own
 * heading, not its place on the page. The pages show dated notices and clauses by the clock (lib/legal.ts), so they are
 * rendered at RENDERED_AT and the set does not move between runs; the build's flags (SITE.features) still apply. Phase B:
 * the body of the policies ships in English only if the owner approves, so `en` going public does not wait on it.
 *
 * English: no reading yet. The plan names content/i18n/en/legal/{privacy,terms}.json (1.7) but not their shape, which
 * that task and T2 settle; until then these units read as missing.
 */

/**
 * The instant the pages are rendered at for the inventory: 2027-01-01 00:00 KST, a day after the last notice the policies
 * show only for a limited period ends (lib/legal.ts: the 2027 set's, until 2026-12-31 00:00 KST; the Android app's, Meta's,
 * 별자리 인연's, the kept readings' and the login rule's end before it, as 오픈 기념 무료 did on 2026-12-01), and on no
 * notice's boundary. So the inventory holds the standing policy text and no dated notice. Move it when the policies change.
 */
const RENDERED_AT = Date.parse("2027-01-01T00:00:00+09:00");

const DOCS = [
  ["privacy", PrivacyPage, "/privacy"],
  ["terms", TermsPage, "/terms"],
] as const;

/** A block's first line, letters and digits kept, every other run one "-": "제1조 (목적)" → "제1조-목적". */
const slug = (text: string) => text.split("\n")[0]!.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "");

let units: Unit[] | undefined;

export function legalUnits(): Unit[] {
  if (units) return units;
  // A caller on fake timers gets them back at the time they had; anyone else gets the real clock.
  const faked = vi.isFakeTimers();
  const before = Date.now();
  vi.setSystemTime(RENDERED_AT);
  try {
    units = DOCS.flatMap(([doc, Page, screen]) =>
      pageBlocks(Page, "article").map((block): Unit => ({ id: `legal:${doc}:${slug(block.text)}`, kind: "legal", ko: block.text, phase: "B", screen })),
    );
  } finally {
    if (faked) vi.setSystemTime(before);
    else vi.useRealTimers();
  }
  return units;
}
