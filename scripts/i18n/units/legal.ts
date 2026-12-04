import PrivacyPage from "@/app/(ko)/privacy/page";
import TermsPage from "@/app/(ko)/terms/page";
import type { Unit } from "./index";
import { pageBlocks } from "./pageText";

/**
 * The privacy policy and the terms (plan 2026-12-02 Stage T, 1.7), inventoried for counting and the review sheets only:
 * nothing here writes, changes or translates a policy. One unit per top-level block of the page's <article> as rendered
 * today (the header, each notice, each article), `legal:<privacy|terms>:<anchor>`. The pages show dated notices and
 * clauses by the clock and the build's flags (lib/legal.ts, SITE.features), so the units follow what a visitor reads on
 * the day the job runs. Phase A, as the October plan's Task 30 had it: an English policy is reviewed (and signed off,
 * plan open question 5) before `en` goes public.
 *
 * English: no reading yet. The plan names content/i18n/en/legal/{privacy,terms}.json (1.7) but not their shape, which
 * that task and T2 settle; until then these units read as missing.
 */

const DOCS = [
  ["privacy", PrivacyPage, "/privacy"],
  ["terms", TermsPage, "/terms"],
] as const;

let units: Unit[] | undefined;

export function legalUnits(): Unit[] {
  units ??= DOCS.flatMap(([doc, Page, screen]) =>
    pageBlocks(Page, "article").map((block): Unit => ({ id: `legal:${doc}:${block.anchor}`, kind: "legal", ko: block.text, phase: "A", screen })),
  );
  return units;
}
