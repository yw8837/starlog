// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { resultEntryEn, trackEn } from "./analytics.en";

/** free_result_view's entry on the English tools: "form" once the tool was started on this page load, else "landing". */
describe("resultEntryEn", () => {
  it("is landing until the tool starts (even without consent: memory only, nothing sent), then form", () => {
    expect(resultEntryEn("birth_card")).toBe("landing");
    expect(trackEn("tool_start", { tool: "birth_card" })).toBe(false);
    expect(resultEntryEn("birth_card")).toBe("form");
    expect(resultEntryEn("saju_grade")).toBe("landing");
  });

  it("counts form once: asked twice in the same moment (React's dev replay) still form, then landing (a paired card's link)", async () => {
    trackEn("tool_start", { tool: "now" });
    expect(resultEntryEn("now")).toBe("form");
    expect(resultEntryEn("now")).toBe("form");
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(resultEntryEn("now")).toBe("landing");
  });
});
