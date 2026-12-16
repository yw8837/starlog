import type { GuideArticle } from "../guideMeta";
import { SAJU_EN } from "./saju";
import { TAROT_EN } from "./tarot";

/**
 * The English guide (batch 1, 2026-12-15): six tarot and six saju articles written for an international reader. Each
 * article is a GuideArticle like the Korean ones; there is no locale field on the type, so this list itself is what marks
 * them English. `related` names only slugs in this list, and the articles carry no in-text /guide/ links, so nothing here
 * points at a Korean page. Tool links are inline links to the English pages (/en/now, /en/birth-card, /en/saju/new,
 * /en/saju/grade), which app/(intl)/en/guide/EnGuideText.tsx renders through hrefIn("en").
 */
export const GUIDE_ARTICLES_EN: GuideArticle[] = [...TAROT_EN, ...SAJU_EN];
