import { isValidElement, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setTestDb } from "@/lib/db";
import { TAROT_SAMPLE } from "@/lib/fixtures";
import type { ChapterContext } from "@/lib/security/chapterToken";
import { buildDailySharePayload, buildNowSharePayload, buildSharePayload } from "@/lib/share/payload";
import { LIMITS_PER_MINUTE, resetMemoryLimiter } from "@/lib/security/rateLimit";
import { saveShare } from "@/lib/share/store";
import { useTestDb } from "@/lib/testing/p4";
import { GET as ogGet } from "./[id]/route";

/** /api/og/share/<id>: next/og and the font download are replaced, so the test reads the element tree the route draws. */
const { drawn } = vi.hoisted(() => ({ drawn: [] as ReactElement[] }));
vi.mock("next/og", () => ({
  ImageResponse: class extends Response {
    constructor(element: ReactElement, init?: { headers?: Record<string, string> }) {
      super("png", { headers: { "content-type": "image/png", ...init?.headers } });
      drawn.push(element);
    }
  },
}));
vi.mock("@/lib/og/googleFont", () => ({ ogFonts: async () => [] }));

type Props = { children?: ReactNode; src?: string; cardId?: string };
/** Every text and image source in an element tree, as the renderer would draw them. */
function drawnParts(element: ReactElement): { text: string; images: string[]; plates: string[] } {
  const text: string[] = [];
  const images: string[] = [];
  const plates: string[] = [];
  const walk = (node: ReactNode): void => {
    if (Array.isArray(node)) return node.forEach(walk);
    if (typeof node === "string" || typeof node === "number") return void text.push(String(node));
    if (isValidElement(node)) {
      const props = (node as ReactElement<Props>).props;
      if (node.type === "img" && props.src) images.push(props.src);
      else if (props.cardId) plates.push(props.cardId);
      walk(props.children);
    }
  };
  walk(element);
  return { text: text.join(" "), images, plates };
}

const tarotCtx: ChapterContext = {
  kind: "tarot",
  templateId: "relationship-contact",
  input: { topicId: "love", whoId: "us", question: "그 사람에게 먼저 연락해도 될까요?", conditions: [], note: "비밀 메모예요" },
  cards: [
    ["major-09-hermit", "upright"],
    ["major-17-star", "reversed"],
    ["cups-03", "upright"],
  ],
};
const sajuCtx = {
  kind: "saju",
  birth: { calendar: "solar", year: 1990, month: 1, day: 1, isLeapMonth: false, timeKnown: false, hour: null, minute: null, gender: "female", placeId: "seoul" },
  topic: "love",
} as ChapterContext;
const sajuReading = {
  glance: { goesWell: "사람을 모으는 일", watchOut: "서두르는 말", remedy: "아침에 햇볕 쬐기", thisYear: "올해는 마음을 표현할수록 길이 열려요.", thisYearAction: "새 모임에 나가 보기" },
  sections: [{ heading: "타고난 바탕 · 태어난 계절", body: "한겨울에 태어난 해의 기운이에요." }],
  observation: { heading: "돌아보기", body: "이번 주에 먼저 연락한 사람을 떠올려 봐요." },
};

/** The faces the route fetches: a few JPEG bytes for every /cards/og/ URL, or a refusal. */
function stubFaces(ok: boolean): string[] {
  const asked: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(String(url));
    return ok ? new Response(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), { headers: { "content-type": "image/jpeg" } }) : new Response("nope", { status: 404 });
  });
  return asked;
}

afterEach(() => {
  setTestDb(null);
  drawn.length = 0;
  vi.unstubAllGlobals();
  resetMemoryLimiter();
});

describe("/api/og/share/[id]", () => {
  it("draws the card faces as JPEG in the design the reading was shared with, inlined", async () => {
    const db = useTestDb();
    const asked = stubFaces(true);
    const id = await saveShare(db, "chapter-4", buildSharePayload(tarotCtx, TAROT_SAMPLE.paid, "rws1909"), Date.now());
    const res = await ogGet(new Request(`https://starlog.yeolmaeapps.kr/api/og/share/${id}`), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(asked).toEqual([
      "https://starlog.yeolmaeapps.kr/cards/og/rws1909/major-09-hermit.jpg",
      "https://starlog.yeolmaeapps.kr/cards/og/rws1909/major-17-star.jpg",
      "https://starlog.yeolmaeapps.kr/cards/og/rws1909/cups-03.jpg",
    ]);
    const { text, images } = drawnParts(drawn[0] as ReactElement);
    expect(text).toContain("친구가 공유한 타로 풀이");
    expect(text).toContain("은둔자 · 별(역) · 컵 3");
    expect(images).toEqual(Array(3).fill("data:image/jpeg;base64,/9j/2Q=="));
  });

  it("draws a face it cannot read as the card's name plate", async () => {
    const db = useTestDb();
    stubFaces(false);
    const id = await saveShare(db, "chapter-6", buildSharePayload(tarotCtx, TAROT_SAMPLE.paid, "starlog"), Date.now());
    const res = await ogGet(new Request(`https://starlog.yeolmaeapps.kr/api/og/share/${id}`), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    const { images, plates } = drawnParts(drawn[0] as ReactElement);
    expect(images).toEqual([]);
    expect(plates).toEqual(["major-09-hermit", "major-17-star", "cups-03"]);
  });

  it("draws a saju share's short conclusion, and 404s for an unknown share", async () => {
    const db = useTestDb();
    const id = await saveShare(db, "chapter-5", buildSharePayload(sajuCtx, sajuReading), Date.now());
    await ogGet(new Request(`https://starlog.yeolmaeapps.kr/api/og/share/${id}`), { params: Promise.resolve({ id }) });
    expect(drawnParts(drawn[0] as ReactElement).text).toContain("올해는 마음을 표현할수록 길이 열려요.");
    const missing = await ogGet(new Request("https://starlog.yeolmaeapps.kr/api/og/share/zzzzzzzzzzzz"), { params: Promise.resolve({ id: "zzzzzzzzzzzz" }) });
    expect(missing.status).toBe(404);
  });

  it("draws a shared 오늘의 한 장: its card face in the design it was read with, its name and today's line", async () => {
    const db = useTestDb();
    const asked = stubFaces(true);
    const daily = {
      card: { cardId: "major-17-star", orientation: "reversed" as const, keyword: "희망" },
      summary: "작은 빛 하나를 따라가 보는 하루",
      body: "별 카드는 밤하늘 아래 물을 붓는 사람을 그려요.",
      areas: { love: "먼저 안부를 건네 보세요", money: "작은 지출을 적어 봐요", work: "한 가지만 끝내 봐요" },
      lucky: { color: "하늘색", number: 7 },
      tip: "물 한 잔을 천천히 마셔 보세요",
      deck: "starlog",
    };
    const id = await saveShare(db, "daily:device-day", buildDailySharePayload(daily, "2026-10-20"), Date.now());
    const res = await ogGet(new Request(`https://starlog.yeolmaeapps.kr/api/og/share/${id}`), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(asked).toEqual(["https://starlog.yeolmaeapps.kr/cards/og/starlog/major-17-star.jpg"]);
    const { text, images } = drawnParts(drawn[0] as ReactElement);
    expect(text).toContain("친구가 공유한 오늘의 한 장");
    expect(text).toContain("별(역)");
    expect(text).toContain("작은 빛 하나를 따라가 보는 하루");
    expect(images).toEqual(["data:image/jpeg;base64,/9j/2Q=="]);
  });

  it("draws an English 지금의 한 장 in English (plan 2026-12-02 6.2): the Starlog deck's English face, its English name and line, the site's address, no Hangul", async () => {
    const db = useTestDb();
    const asked = stubFaces(true);
    const english = buildNowSharePayload({ cardId: "major-17-star", orientation: "reversed", pick: 2, deck: "starlog" }, "en")!;
    const id = await saveShare(db, "now:en:starlog:major-17-star:reversed:2", english, Date.now());
    const res = await ogGet(new Request(`https://starlog.yeolmaeapps.kr/api/og/share/${id}`), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(asked).toEqual(["https://starlog.yeolmaeapps.kr/cards/og/starlog-en/major-17-star.jpg"]);
    const { text, images } = drawnParts(drawn[0] as ReactElement);
    expect(text).toContain("A friend's card for right now");
    expect(text).toContain("The Star (reversed)");
    expect(text).toContain(english.answer);
    expect(text).toContain("starlog.yeolmaeapps.kr");
    expect(text).not.toMatch(/[가-힣]/);
    expect(images).toEqual(["data:image/jpeg;base64,/9j/2Q=="]);
  });

  it("keeps an English share made on the 1909 deck on its 1909 face", async () => {
    const db = useTestDb();
    const asked = stubFaces(true);
    const english = buildNowSharePayload({ cardId: "major-17-star", orientation: "reversed", pick: 2, deck: "rws1909" }, "en")!;
    const id = await saveShare(db, "now:en:rws1909:major-17-star:reversed:2", english, Date.now());
    const res = await ogGet(new Request(`https://starlog.yeolmaeapps.kr/api/og/share/${id}`), { params: Promise.resolve({ id }) });
    expect(res.status).toBe(200);
    expect(asked).toEqual(["https://starlog.yeolmaeapps.kr/cards/og/rws1909/major-17-star.jpg"]);
    expect(drawnParts(drawn[0] as ReactElement).text).toContain("The Star (reversed)");
  });

  it("draws an English face it cannot read as an English name plate, and Taronyang's English nickname first when the share carries it", async () => {
    const db = useTestDb();
    stubFaces(false);
    const english = buildNowSharePayload({ cardId: "major-17-star", orientation: "reversed", pick: 2, deck: "rws1909", nick: true }, "en")!;
    const id = await saveShare(db, "now:en:rws1909:major-17-star:reversed:2:nick", english, Date.now());
    await ogGet(new Request(`https://starlog.yeolmaeapps.kr/api/og/share/${id}`), { params: Promise.resolve({ id }) });
    const { text, images, plates } = drawnParts(drawn[0] as ReactElement);
    expect(images).toEqual([]);
    expect(plates).toEqual(["major-17-star"]);
    expect(text).toContain("Your friend's nickname");
    expect(text).not.toMatch(/[가-힣]/);
    // The plate itself, drawn: its English name and Reversed, no Korean.
    const plate = (function find(node: ReactNode): ReactElement<Props> | null {
      if (Array.isArray(node)) return node.map(find).find(Boolean) ?? null;
      if (!isValidElement(node)) return null;
      const props = (node as ReactElement<Props>).props;
      return props.cardId ? (node as ReactElement<Props>) : find(props.children);
    })(drawn[0] as ReactElement)!;
    const plateText = drawnParts((plate.type as (props: Props) => ReactElement)(plate.props)).text;
    expect(plateText).toContain("The Star");
    expect(plateText).toContain("Reversed");
    expect(plateText).not.toMatch(/[가-힣]/);
  });

  it("counts every request against the per-network limit, an unknown share too: past it, a 429", async () => {
    useTestDb();
    const missing = () => ogGet(new Request("https://starlog.yeolmaeapps.kr/api/og/share/zzzzzzzzzzzz"), { params: Promise.resolve({ id: "zzzzzzzzzzzz" }) });
    for (let i = 0; i < LIMITS_PER_MINUTE.BOND_VIEW_LIMITER; i++) expect((await missing()).status).toBe(404);
    expect((await missing()).status).toBe(429);
  });
});
