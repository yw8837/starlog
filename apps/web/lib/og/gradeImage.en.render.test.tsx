import { GRADE_LETTERS } from "@starlog/core";
import { ImageResponse } from "next/og";
import { describe, expect, it } from "vitest";
import { GRADE_OG, GRADE_STORY } from "./gradeImage";
import { gradeOgDataEn, gradeOgImageEn } from "./gradeImage.en";

/**
 * The English grade pictures really drawn (the route's tests mock ImageResponse): satori refuses what it cannot draw. With
 * no font given it draws Latin only, so the year's hanja is left out here; the route fetches fonts that cover it.
 */
const ART = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

describe("the English 사주 등급 share pictures", () => {
  it.each(GRADE_LETTERS.flatMap((grade) => [[grade, "og"], [grade, "story"]] as const))("draws %s (%s) with its real nickname and line", async (grade, kind) => {
    const size = kind === "story" ? GRADE_STORY : GRADE_OG;
    const data = { ...gradeOgDataEn({ year: 2026, grade, thisYear: true, art: ART, host: "starlog.yeolmaeapps.kr" }), year: "2026 Byeong-o year" };
    const image = new ImageResponse(gradeOgImageEn(data, size), size);
    const bytes = new Uint8Array(await image.arrayBuffer());
    expect([...bytes.slice(1, 4)].map((b) => String.fromCharCode(b)).join("")).toBe("PNG");
    // The first drawing loads satori and its font: over 5 s on this disk when other test files run.
  }, 30_000);
});
