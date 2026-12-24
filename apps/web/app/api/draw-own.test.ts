import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SITE } from "@/lib/config";
import { setTestDb } from "@/lib/db";
import { resetMemoryLimiter } from "@/lib/security/rateLimit";
import { openerCookies, useTestDb } from "@/lib/testing/p4";
import { POST as draw } from "./tarot/draw/route";
import { POST as reading } from "./tarot/reading/route";
import { POST as teaser } from "./tarot/teaser/route";

/** 내 카드로 보기 through the routes: /api/tarot/draw takes the visitor's own cards, and they open the teaser and the reading as any draw. */

const OWN = [
  { cardId: "major-17-star", orientation: "reversed" },
  { cardId: "cups-02", orientation: "upright" },
  { cardId: "swords-13", orientation: "upright" },
];
const INPUT = {
  topicId: "money", whoId: "me", whenId: "week",
  question: "이번 주, 나의 재물 흐름은 어떨까",
  conditions: [{ label: "지금 상황", value: "수입이 들쭉날쭉" }],
};

let cookie = "";
async function call(handler: (request: Request) => Promise<Response>, body: unknown) {
  const response = await handler(
    new Request("http://localhost/api", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.71", origin: "http://localhost", cookie },
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, data: (await response.json()) as Record<string, any> };
}

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.parse("2026-09-30T03:00:00Z"));
  vi.stubEnv("STARLOG_AI", "mock");
  vi.stubEnv("ANTHROPIC_API_KEY", "");
  vi.stubEnv("STARLOG_PAYMENTS", "on");
  vi.stubEnv("STARLOG_KAKAO", "mock");
  useTestDb();
  resetMemoryLimiter();
  vi.spyOn(console, "info").mockImplementation(() => {});
  cookie = [...(await openerCookies())].map(([k, v]) => `${k}=${v}`).join("; ");
});

afterEach(() => {
  setTestDb(null);
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("/api/tarot/draw with the visitor's own cards", () => {
  it("lays them in the spread's order, and the teaser and the reading read those cards", async () => {
    const dealt = await call(draw, { templateId: "self-flow", own: OWN });
    expect(dealt.status).toBe(200);
    expect(dealt.data.cards).toEqual([
      { position: "지금의 나", ...OWN[0] },
      { position: "필요한 것", ...OWN[1] },
      { position: "이 시기의 흐름", ...OWN[2] },
    ]);
    for (const [handler, of] of [[teaser, (d: any) => d.cards], [reading, (d: any) => d.reading.cards]] as const) {
      const opened = await call(handler, { drawToken: dealt.data.drawToken, input: INPUT });
      expect(opened.status).toBe(200);
      expect(of(opened.data).map((c: { cardId: string }) => c.cardId)).toEqual(OWN.map((c) => c.cardId));
    }
  });

  it("answers 400 for a wrong count, a card twice, an unknown card, a wrong side, another spread, and picks sent along", async () => {
    const bad = [
      { templateId: "self-flow", own: OWN.slice(0, 2) },
      { templateId: "self-flow", own: [OWN[0], OWN[1], OWN[0]] },
      { templateId: "self-flow", own: [OWN[0], OWN[1], { cardId: "major-99", orientation: "upright" }] },
      { templateId: "self-flow", own: [OWN[0], OWN[1], { cardId: "cups-03", orientation: "sideways" }] },
      { templateId: "deep-tarot", own: OWN },
      { templateId: "match", own: OWN },
      { templateId: "self-flow", own: [] },
      { templateId: "self-flow", own: OWN, picks: [1, 2, 3] },
    ];
    for (const body of bad) expect((await call(draw, body)).status, JSON.stringify(body)).toBe(400);
  });

  it("refuses them while the feature is off, and still deals the plain draw", async () => {
    const features = SITE.features as { ownCards: boolean };
    features.ownCards = false;
    try {
      expect((await call(draw, { templateId: "self-flow", own: OWN })).status).toBe(400);
      expect((await call(draw, { templateId: "self-flow", picks: [3, 30, 60] })).status).toBe(200);
    } finally {
      features.ownCards = true;
    }
  });
});
