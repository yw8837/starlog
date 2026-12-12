// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TEMPLATES } from "@starlog/core";
import api from "@/lib/i18n/messages/en/api.json";
import copy from "@/lib/i18n/messages/en/deepDraw.json";
import { EnDeepDraw, type EnDeepDrawResult } from "./EnDeepDraw";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const HANGUL = /\p{Script=Hangul}/u;
const KOREAN_MESSAGE = "카드를 다시 뽑아 주세요";
/** The English deep tarot reading's positions (packages/core en.json `positions`), in the Celtic Cross order. */
const POSITIONS_EN = [
  "You right now", "What stands in the way", "The foundation", "What's behind you", "What you hope for",
  "What's coming", "Your stance", "Your surroundings", "Hopes and worries", "Where it leads",
];
const IDS = ["major-00-fool", "major-01-magician", "major-17-star", "cups-01", "cups-03", "wands-02", "swords-05", "pentacles-10", "wands-14", "major-21-world"];
/** /api/tarot/draw's answer for the deep spread: the Korean position keys in the template's order, the third card reversed. */
const DEALT = TEMPLATES["deep-tarot"].positions.map((position, i) => ({ position, cardId: IDS[i]!, orientation: i === 2 ? "reversed" : "upright" }));

function server(answer: () => Response) {
  const calls: Array<[string, unknown]> = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    calls.push([url, init?.body ? JSON.parse(String(init.body)) : undefined]);
    return answer();
  });
  return calls;
}

const view = (onDrawn = vi.fn()) => ({ onDrawn, ...render(<EnDeepDraw copy={copy} errors={api} onDrawn={onDrawn} />) });

const pickTen = () => {
  const table = screen.getByRole("group", { name: copy.table });
  for (let n = 1; n <= 11; n++) fireEvent.click(within(table).getByRole("button", { name: `Card ${n}` }));
};

describe("EnDeepDraw, the English ten-card Celtic Cross draw", () => {
  it("deals ten picked places through /api/tarot/draw as `deep-tarot`, and hands back the signed token and the cards with English positions", async () => {
    const calls = server(() => Response.json({ cards: DEALT, drawToken: "signed.deep.token" }));
    const { onDrawn, container } = view();
    expect(screen.getByRole("status").textContent).toBe(copy.pick);
    pickTen(); // the eleventh tap is ignored
    await waitFor(() => expect(onDrawn).toHaveBeenCalledTimes(1));
    expect(calls).toEqual([["/api/tarot/draw", { templateId: "deep-tarot", picks: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] }]]);
    const drawn = onDrawn.mock.calls[0]?.[0] as EnDeepDrawResult;
    expect(drawn.templateId).toBe("deep-tarot");
    expect(drawn.drawToken).toBe("signed.deep.token");
    expect(drawn.cards.map((c) => [c.positionEn, c.cardId, c.orientation, c.reversed])).toEqual(
      POSITIONS_EN.map((position, i) => [position, IDS[i], i === 2 ? "reversed" : "upright", i === 2]),
    );
    expect(drawn.cards.map((c) => c.position)).toEqual(TEMPLATES["deep-tarot"].positions);
    // Shown face up on the English Starlog faces, under the English positions; the reversed one named so.
    const spread = screen.getByRole("region", { name: copy.dealt });
    expect([...spread.querySelectorAll("img")].map((img) => img.getAttribute("src"))).toEqual(IDS.map((id) => `/cards/starlog-en/${id}-sm.webp`));
    for (const position of POSITIONS_EN) expect(within(spread).getByText(position)).toBeTruthy();
    expect(within(spread).getByText("The Star (reversed)")).toBeTruthy();
    expect(container.innerHTML).not.toMatch(HANGUL);
    expect(container.querySelectorAll("a")).toHaveLength(0);
  });

  it("counts the picks as they are made", () => {
    server(() => Response.json({}));
    view();
    const table = screen.getByRole("group", { name: copy.table });
    fireEvent.click(within(table).getByRole("button", { name: "Card 4" }));
    fireEvent.click(within(table).getByRole("button", { name: "Card 4" }));
    expect(screen.getByRole("status").textContent).toBe("1 of 10 picked.");
  });

  it("words an error by its code from api.json, never the server's Korean message, calls nothing back, and lets the reader pick again", async () => {
    for (const [status, body, line] of [
      [400, { code: "BAD_REQUEST", message: KOREAN_MESSAGE }, api.BAD_REQUEST],
      [503, { code: "AI_UNAVAILABLE", message: KOREAN_MESSAGE }, api.AI_UNAVAILABLE],
      [200, { cards: DEALT.slice(0, 3), drawToken: "short" }, api.default],
    ] as const) {
      server(() => Response.json(body, { status }));
      const { onDrawn, container } = view();
      pickTen();
      expect((await screen.findByRole("alert")).textContent).toBe(line);
      expect(container.innerHTML).not.toContain(KOREAN_MESSAGE);
      expect(onDrawn).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole("button", { name: copy.retry }));
      expect(screen.queryByRole("alert")).toBeNull();
      expect(screen.getByRole("status").textContent).toBe(copy.pick);
      cleanup();
    }
  });

  it("keeps its copy free of Hangul, predictions, scores, urgency and gender guesses", () => {
    const text = Object.values(copy).join("\n");
    expect(text).not.toMatch(HANGUL);
    expect(text).not.toMatch(/\byou(?:'ll|’ll|\s+will)\b|\bguarantee|\bdestin|\bpredict|\bforecast|\bfortune/i);
    expect(text).not.toMatch(/\bscores?\b|\brating\b|\d\s?%|\bhurry\b|\bcountdown\b/i);
    expect(text).not.toMatch(/\b(?:he|she|him|his|her|hers)\b/i);
    // A client file takes its copy as props: only a type import of an English catalog (lib/i18n/clientImports.test.ts).
    // jsdom tests have no file: import.meta.url; vitest runs from the repo root or from apps/web.
    const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
    const source = readFileSync(join(web, "components/tarot-en/EnDeepDraw.tsx"), "utf8");
    expect(source).not.toMatch(/^\s*import\s+(?!type\b)[^;]*messages\/en\//m);
  });
});
