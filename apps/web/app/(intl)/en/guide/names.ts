import { SITE } from "@/lib/config";
import type { GuideEnNames } from "@/lib/guideEnSeo";
import { getT } from "@/lib/i18n/server";

/**
 * The words the English guide's schema nodes and bylines share. The editor's name is the registered one (SITE.business.ceo,
 * Korean: no romanisation until the owner gives one); his title is the direct English of the Korean 대표, "Representative".
 */
export function guideNames(): GuideEnNames {
  const t = getT("en", "guide");
  return { site: getT("en", "common")("site.name"), guide: t("name"), org: t("editor.org"), editorName: SITE.business.ceo.trim(), editorTitle: t("editor.title") };
}
