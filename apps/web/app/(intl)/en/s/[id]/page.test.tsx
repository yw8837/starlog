// @vitest-environment jsdom
import { cardNameIn } from "@starlog/core";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import enDb from "@/lib/decision.en.generated.json";
import { faceImage } from "@/lib/deck";
import enNow from "@/lib/i18n/messages/en/now.json";
import { buildDailySharePayload, buildNowSharePayload } from "@/lib/share/payload";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import EnSharedPage, { generateMetadata } from "./page";

/**
 * /en/s/<id> (plan 2026-12-02 6.2). The test D1 needs a file URL that jsdom does not give, so the stored rows are a map
 * here, read through the module's own parse (parseEnNowShare); the reader itself runs on D1 in lib/share/now.en.test.ts.
 */
const { rows } = vi.hoisted(() => ({ rows: new Map<string, string>() }));
vi.mock("@/lib/db", () => ({ accountDb: () => ({}) }));
vi.mock("@/lib/share/now.en", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/share/now.en")>();
  return {
    ...actual,
    findEnNowShare: async (_db: unknown, id: string) => {
      const payload = rows.has(id) ? actual.parseEnNowShare(rows.get(id)!) : null;
      return payload ? { id, payload } : null;
    },
  };
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;
const DRAW = { cardId: "major-17-star", orientation: "reversed", pick: 2, deck: "starlog" } as const;
const ENGLISH = buildNowSharePayload(DRAW, "en")!;
const CARD = enNow.share.reversed.replace("{card}", cardNameIn("major-17-star", "en"));
const props = (id: string) => ({ params: Promise.resolve({ id }) }) as PageProps<"/en/s/[id]">;

function save(id: string, payload: unknown): string {
  rows.set(id, JSON.stringify(payload));
  return id;
}

/** What notFound() throws (next/navigation): Next answers it with a 404. */
async function digest(run: () => Promise<unknown>): Promise<unknown> {
  return run().then(
    () => "rendered",
    (error: unknown) => (error as { digest?: unknown } | null)?.digest,
  );
}

/** What an English screen shows outside the parts marked Korean (the footer's 한국어 link and business values). */
function outsideKorean(container: HTMLElement): string {
  const copy = container.cloneNode(true) as HTMLElement;
  for (const korean of copy.querySelectorAll('[lang="ko"]')) korean.remove();
  return copy.innerHTML;
}

beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
});

afterEach(() => {
  cleanup();
  rows.clear();
  vi.unstubAllEnvs();
});

describe("/en/s/<id>, a friend's 지금의 한 장 in English", () => {
  it("shows the line as the title, the card on the Starlog deck's English face with its English name, why, that the question stays private, and Draw yours", async () => {
    const id = save("abcdefghij12", ENGLISH);
    const { container } = render(await EnSharedPage(props(id)));
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(ENGLISH.answer);
    expect(container.textContent).toContain(enNow.shared.eyebrow);
    expect(container.textContent).toContain(enNow.shared.note);
    // The why of the Starlog picture it shows, never the 1909 picture's.
    expect(ENGLISH.why).toBe(enDb["major-17-star"].reversed.whyStarlog);
    expect(container.textContent).toContain(ENGLISH.why);
    expect(container.textContent).not.toContain(enDb["major-17-star"].reversed.why);
    const face = screen.getByRole("img", { name: CARD });
    const img = face.querySelector("img");
    expect(img?.getAttribute("src")).toBe(faceImage("major-17-star", "sm", "starlog-en"));
    expect(img?.getAttribute("srcset")).toBe("/cards/starlog-en/major-17-star-sm.webp 240w, /cards/starlog-en/major-17-star.webp 600w");
    expect(container.textContent).toContain(CARD);
    for (const each of container.querySelectorAll("img")) expect(each.getAttribute("src") ?? "", "Korean lettering or 1909 art").not.toMatch(/\/cards\/starlog\/|^\/cards\/(major|cups|wands|swords|pentacles)-/);
    expect(screen.getByRole("link", { name: /^Draw yours/ }).getAttribute("href")).toBe("/en/now");
    expect(screen.getByRole("link", { name: enNow.shared.home }).getAttribute("href")).toBe("/en");
    // The 한국어 link (R7): Korean 지금의 한 장, not the Korean /s/<id>, which would put a Korean page around English sentences.
    const korean = within(screen.getByRole("contentinfo")).getAllByRole("link", { name: "한국어" });
    expect(korean.map((a) => [a.getAttribute("href"), a.getAttribute("hreflang"), a.getAttribute("lang")])).toEqual([["/now", "ko", "ko"]]);
    expect(container.querySelector(`a[href="/s/${id}"]`)).toBeNull();
    // No nickname without one.
    expect(screen.queryByRole("region", { name: enNow.shared.nick })).toBeNull();
    expect(outsideKorean(container)).not.toMatch(HANGUL);
    expectScopedLinks(container);
  });

  it("keeps a share made on the 1909 deck before on its 1909 face, with its English name and the 1909 picture's why", async () => {
    const id = save("old1909share", buildNowSharePayload({ ...DRAW, deck: "rws1909" }, "en"));
    const { container } = render(await EnSharedPage(props(id)));
    expect(container.textContent).toContain(enDb["major-17-star"].reversed.why);
    expect(container.textContent).not.toContain(enDb["major-17-star"].reversed.whyStarlog);
    const img = screen.getByRole("img", { name: CARD }).querySelector("img");
    expect(img?.getAttribute("src")).toBe(faceImage("major-17-star", "sm", "rws1909"));
    expect(img?.getAttribute("srcset")).toBe(`${faceImage("major-17-star", "sm", "rws1909")} 240w, ${faceImage("major-17-star", "lg", "rws1909")} 600w`);
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it("shows Taronyang's English nickname when the share carries one", async () => {
    const id = save("nicknamed123", { ...ENGLISH, nick: true });
    const { container } = render(await EnSharedPage(props(id)));
    const box = screen.getByRole("region", { name: enNow.shared.nick });
    expect(Object.values(enNow.types).map((type) => type.name)).toContain(box.textContent?.replace(enNow.shared.nick, ""));
    expect(outsideKorean(container)).not.toMatch(HANGUL);
  });

  it("is the English 404 for a Korean share, another kind, an unknown address or a malformed one", async () => {
    const korean = save("korean123456", buildNowSharePayload({ ...DRAW, deck: "starlog" }));
    const daily = save(
      "daily1234567",
      buildDailySharePayload(
        { card: { cardId: "cups-03", orientation: "upright", keyword: "축하" }, summary: "s", body: "b", areas: { love: "a", money: "b", work: "c" }, lucky: { color: "c", number: 3 }, tip: "t" },
        "2026-12-06",
      ),
    );
    for (const id of [korean, daily, "zzzzzzzzzzzz", "../x"]) {
      expect(await digest(() => EnSharedPage(props(id))), id).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
      expect(await generateMetadata(props(id)), id).toEqual({ title: "We couldn't find that page · Starlog", robots: { index: false, follow: false } });
    }
  });

  it("has the share's English title and line, noindex, and the link preview picture at /api/og/share/<id>", async () => {
    const id = save("abcdefghij12", ENGLISH);
    const title = enNow.share.cardOnly.replace("{card}", CARD);
    const image = { url: `/api/og/share/${id}`, width: 1200, height: 600, alt: title };
    expect(await generateMetadata(props(id))).toEqual({
      title,
      description: ENGLISH.answer,
      robots: { index: false, follow: false },
      openGraph: { type: "website", url: `/en/s/${id}`, title, description: ENGLISH.answer, images: [image] },
      twitter: { card: "summary_large_image", title, description: ENGLISH.answer, images: [image.url] },
    });
  });

  it("is a 404 in a build that does not route English", async () => {
    vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", undefined);
    const id = save("abcdefghij12", ENGLISH);
    expect(await digest(() => EnSharedPage(props(id)))).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
    expect(await generateMetadata(props(id))).toEqual({ title: "페이지를 찾을 수 없어요", robots: { index: false, follow: false } });
  });
});
