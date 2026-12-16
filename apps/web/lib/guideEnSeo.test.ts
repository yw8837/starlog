import { afterEach, describe, expect, it, vi } from "vitest";
import { SITE } from "./config";
import { ALL_GUIDE_ARTICLES_EN } from "./guideEn";
import { guideEnArticleJsonLd, type GuideEnNames } from "./guideEnSeo";

const NAMES: GuideEnNames = { site: "Starlog", guide: "Starlog Guide", org: "Studio Yeolmae", editorName: "Editor", editorTitle: "Editor" };

afterEach(() => vi.unstubAllEnvs());

describe("the English guide Article's images (review 2026-12-17)", () => {
  const cardArticle = ALL_GUIDE_ARTICLES_EN.find((article) => article.cardId);

  it("point at the English host when the build has one", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "starlog.studioyeolmae.com");
    expect(cardArticle).toBeDefined();
    const images = guideEnArticleJsonLd(cardArticle!, NAMES, "Tarot").image as string[];
    expect(images.length).toBe(2);
    for (const image of images) expect(image.startsWith("https://starlog.studioyeolmae.com/")).toBe(true);
  });

  it("fall back to the site address without one", () => {
    vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
    vi.stubEnv("NEXT_PUBLIC_EN_HOST", "");
    const images = guideEnArticleJsonLd(cardArticle!, NAMES, "Tarot").image as string[];
    for (const image of images) expect(image.startsWith(SITE.url)).toBe(true);
  });
});
