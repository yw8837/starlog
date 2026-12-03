import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * owner 2026-10-23: 풀이 화면 AI 안내 제거, 약관에만 유지. No reading screen (tarot, saju, premium, the free first
 * reading, 지금의 한 장, 오늘의 한 장, the shared pages, the PDF's head and foot) carries the AI line any more; the terms keep it.
 */
const WEB = resolve(__dirname, "../..");
const SCREENS = [
  "app/(ko)/chapter",
  "app/(ko)/tarot",
  "app/(ko)/saju",
  "app/(ko)/now",
  "app/(ko)/today",
  "app/(ko)/s",
  "app/(ko)/premium",
  "app/(ko)/b",
  "app/(ko)/bonds",
  "app/(intl)",
  "components/share",
  "components/premium",
  "components/tarot",
  "components/reading",
  "components/bonds",
];
const AI_LINE = /AI가 만든|AI로 만든|AI가 쓴|재미와 자기|자기 성찰을 위한/;
/** The same line in English, for the screens under app/(intl) and the shared components they render. */
const AI_LINE_EN = /\bAI[- ]generated\b|\b(?:[Mm]ade|[Ww]ritten|[Gg]enerated|[Cc]reated) (?:by|with) AI\b|\b[Ff]or fun and self|\b[Ss]elf-reflection\b/;

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

describe("the AI line on reading screens (owner 2026-10-23)", () => {
  it("is gone from every reading screen and the PDF's head and foot", () => {
    const hits = SCREENS.flatMap((dir) => sources(join(WEB, dir)))
      .filter((path) => {
        const text = readFileSync(path, "utf8");
        return AI_LINE.test(text) || AI_LINE_EN.test(text);
      })
      .map((path) => relative(WEB, path).split(sep).join("/"));
    expect(hits).toEqual([]);
  });

  it("knows the English line (a fixture)", () => {
    for (const line of ["AI-generated reading", "Made with AI", "This reading was written by AI.", "For fun and self-reflection only"]) {
      expect(AI_LINE_EN.test(line), line).toBe(true);
    }
    for (const line of ["Your card for today", "Said again, plainly", "Ready when you are"]) expect(AI_LINE_EN.test(line), line).toBe(false);
  });

  it("stays in the terms", () => {
    expect(readFileSync(join(WEB, "app/(ko)/terms/page.tsx"), "utf8")).toMatch(/AI가 만든 콘텐츠의 표시/);
  });
});
