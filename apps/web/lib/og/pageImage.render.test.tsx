import { ImageResponse } from "next/og";
import { describe, expect, it } from "vitest";
import { PAGE_OG_SIZE, pageOgImage } from "./pageImage";
import { PAGE_OG, PAGE_OG_IDS } from "./pages";

/** The page previews really drawn (the route's test mocks ImageResponse), in Latin letters so no font is fetched. */
const ART = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

describe("the page link previews", () => {
  it.each(PAGE_OG_IDS)("draws %s", async (id) => {
    const data = { ...PAGE_OG[id], eyebrow: "STARLOG", title: ["2027", "STARLOG"] as const, line: "STARLOG", art: ART, host: "starlog.yeolmaeapps.kr" };
    const bytes = new Uint8Array(await new ImageResponse(pageOgImage(data), PAGE_OG_SIZE).arrayBuffer());
    expect(String.fromCharCode(...bytes.slice(1, 4))).toBe("PNG");
  });
});
