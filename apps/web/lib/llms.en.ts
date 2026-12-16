import "server-only";
import gradeHow from "@content/i18n/en/gradeHow.json";
import enSajuForm from "@/lib/i18n/messages/en/sajuForm.json";
import { SITE } from "./config";
import { enOrigin } from "./i18n/enHost";
import { getT } from "./i18n/server";

/**
 * The English host's /llms.txt (llmstxt.org; owner decision 2026-12-15, lib/i18n/enHost.ts): what the English Starlog is
 * and where each English page lives, in English, from the pages' own copy (lib/i18n/messages/en). Served by
 * app/(intl)/en/llms.txt on the English host only; the Korean /llms.txt (lib/llms.ts) is unchanged. Never names the
 * model or vendor behind readings, never a price (the English prices depend on the payment provider of the build).
 */

/** One English guide as the route passes it from lib/guideEn.ts (published only): its path on the English host. */
export type LlmsGuideEn = { path: string; title: string; description: string };

export function llmsTxtEn({ guides = [] }: { guides?: ReadonlyArray<LlmsGuideEn> } = {}): string {
  const origin = enOrigin() ?? SITE.url;
  const link = (label: string, path: string, note: string) => `- [${label}](${new URL(path, origin).toString()}): ${note}`;
  const common = getT("en", "common");
  const home = getT("en", "home");
  const now = getT("en", "now");
  const birthCard = getT("en", "birthCard");
  const guideT = getT("en", "guide");
  const site = common("site.name");
  const { business } = SITE;
  // "How the … grade is worked out · The rules and the measured distribution": the page's name, then what it holds.
  const [howTitle = gradeHow.page.metaTitle, howNote = gradeHow.page.metaTitle] = gradeHow.page.metaTitle.split(" · ");
  return [
    `# ${site}`,
    "",
    `> ${common("site.tagline")}. ${home("hero.sub")}`,
    "",
    `- ${site} is made and run by Studio Yeolmae (${business.name}), Republic of Korea. Its Korean edition is at ${SITE.url}.`,
    `- ${home("note")}`,
    `- Contact: ${business.email}`,
    "",
    "## Pages",
    "",
    link(`${site} home`, "/", home("hero.sub")),
    link(now("meta.title"), "/now", now("meta.description")),
    link(birthCard("title"), "/birth-card", birthCard("meta.description")),
    link(enSajuForm.title, "/saju/new", enSajuForm.meta.description),
    link(home("rows.grade.title"), "/saju/grade", home("rows.grade.body")),
    link(howTitle, "/saju/grade/how", `${howNote}.`),
    ...(guides.length
      ? ["", "## Guides", "", link(guideT("about.title"), "/guide/about", guideT("about.metaDescription")), ...guides.map((guide) => link(guide.title, guide.path, guide.description))]
      : []),
    "",
    "## Optional",
    "",
    link("Terms", "/terms", "The terms of the service."),
    link("Privacy", "/privacy", "The personal information processed and how long it is kept."),
    "",
  ].join("\n");
}
