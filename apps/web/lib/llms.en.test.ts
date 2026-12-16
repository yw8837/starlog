import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as enLlmsRoute } from "@/app/(intl)/en/llms.txt/route";
import { GET as llmsRoute } from "@/app/llms.txt/route";
import { MODEL_NAMES } from "./ai/style";
import { ALL_GUIDE_ARTICLES_EN, guideArticlePathEn, publishedArticlesEn } from "./guideEn";
import { SITE } from "./config";
import { llmsTxtEn } from "./llms.en";

const EN_HOST = "starlog.studioyeolmae.com";
const EN_ORIGIN = `https://${EN_HOST}`;
const ENV = ["NEXT_PUBLIC_SPLIT_HOSTS", "NEXT_PUBLIC_EN_HOST", "NEXT_PUBLIC_LOCALES", "NEXT_PUBLIC_LOCALES_PREVIEW"];
const on = () => {
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "1");
  vi.stubEnv("NEXT_PUBLIC_EN_HOST", EN_HOST);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
};
beforeEach(() => {
  for (const name of ENV) vi.stubEnv(name, undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe("the English host's llms.txt (lib/llms.en.ts, app/(intl)/en/llms.txt)", () => {
  it("follows llmstxt.org in English: one H1, a blockquote, sections of links on the English host only", () => {
    on();
    const text = llmsTxtEn();
    const lines = text.split("\n");
    expect(lines[0]).toBe(`# ${SITE.name}`);
    expect(lines.filter((line) => line.startsWith("# "))).toHaveLength(1);
    expect(lines[2]?.startsWith("> ")).toBe(true);
    expect(text).toContain("## Pages");
    const links = lines.filter((line) => line.startsWith("- ["));
    expect(links.length).toBeGreaterThanOrEqual(6);
    for (const line of links) expect(line).toMatch(new RegExp(`^- \\[[^\\]]+\\]\\(${EN_ORIGIN.replace(/\./g, "\\.")}/[^)]*\\): .+`));
    for (const path of ["/", "/now", "/birth-card", "/saju/new", "/saju/grade", "/saju/grade/how", "/terms", "/privacy"]) expect(text).toContain(`(${EN_ORIGIN}${path})`);
    expect(text).not.toContain("/en/");
    // English throughout: the only Korean is the operator's registered name, in brackets.
    expect(text.replace(`(${SITE.business.name})`, "")).not.toMatch(/[가-힣]/u);
  });

  it("lists the English guides it is given, and none of the Korean guide host's", () => {
    on();
    const text = llmsTxtEn({ guides: [{ path: "/guide/what-is-saju", title: "What is saju?", description: "The Four Pillars in plain words." }] });
    expect(text).toContain("## Guides");
    expect(text).toContain(`- [What is saju?](${EN_ORIGIN}/guide/what-is-saju): The Four Pillars in plain words.`);
    expect(text).not.toContain(SITE.guideUrl);
    // the editorial page (who writes the guide, how to report a mistake) is listed with the guides
    expect(text).toContain(`(${EN_ORIGIN}/guide/about)`);
    expect(llmsTxtEn()).not.toContain("## Guides");
  });

  it("names no model or vendor and no price", () => {
    on();
    const text = llmsTxtEn().toLowerCase();
    // MODEL_NAMES is one pattern (lib/ai/style.ts); the file's own name is not a model name (as in llms.test.ts)
    expect(text.replace(/\/llms(-full)?\.txt/g, "")).not.toMatch(MODEL_NAMES);
    expect(text).not.toMatch(/\$\s?\d|₩|krw|usd|\d+원/);
  });

  it("is served on the English host's build only: a 404 with the flag unset, and the Korean /llms.txt stays the same", async () => {
    const korean = await llmsRoute().text();
    expect((await enLlmsRoute()).status).toBe(404);
    on();
    const res = enLlmsRoute();
    expect(res.status).toBe(200);
    const text = await res.text();
    // with every English guide out when it is built, on the English host, and no Korean guide
    const guides = publishedArticlesEn(ALL_GUIDE_ARTICLES_EN).map((article) => ({ path: guideArticlePathEn(article), title: article.title, description: article.description }));
    expect(text).toBe(llmsTxtEn({ guides }));
    for (const guide of guides) expect(text).toContain(`(${EN_ORIGIN}${guide.path})`);
    expect(await llmsRoute().text()).toBe(korean);
  });
});
