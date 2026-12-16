import { describe, expect, it } from "vitest";
import { BRANCHES, HAKDANG, STAGE_KEYS, STAGE_START, STEMS, twelveStageOf } from "../src";

// 12운성: 장생 starts at STAGE_START[stem], then the branches are counted on for a yang stem and back for a yin one.
describe("12운성 table", () => {
  it("HAKDANG (학당귀인) is the 장생 table, key for key and value for value", () => {
    expect(HAKDANG).toEqual(STAGE_START);
    expect(JSON.stringify(HAKDANG)).toBe('{"甲":"亥","乙":"午","丙":"寅","丁":"酉","戊":"寅","己":"酉","庚":"巳","辛":"子","壬":"申","癸":"卯"}');
    expect(Object.keys(STAGE_START)).toEqual([...STEMS]);
  });

  it("every stem passes through all twelve stages once, 장생 on its own start branch", () => {
    for (const stem of STEMS) {
      expect(twelveStageOf(stem, STAGE_START[stem]!)).toBe("장생");
      expect(new Set(BRANCHES.map((branch) => twelveStageOf(stem, branch))).size).toBe(12);
    }
  });

  it("yang stems count forward, yin stems backward (the 12운성 guide's examples)", () => {
    // 갑: 해 장생, 자 목욕, 축 관대, 인 건록, 묘 제왕 … 술 양
    expect(["亥", "子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌"].map((b) => twelveStageOf("甲", b))).toEqual([...STAGE_KEYS]);
    // 을: 오 장생, 사 목욕, 진 관대, 묘 건록, 인 제왕
    expect(["午", "巳", "辰", "卯", "寅"].map((b) => twelveStageOf("乙", b))).toEqual(["장생", "목욕", "관대", "건록", "제왕"]);
    // 계 on 1995-08-20: 해 제왕, 신 사, 미 묘, 오 절
    expect(["亥", "申", "未", "午"].map((b) => twelveStageOf("癸", b))).toEqual(["제왕", "사", "묘", "절"]);
  });

  it("refuses a letter that is not a stem or branch", () => {
    expect(() => twelveStageOf("갑", "亥")).toThrow();
    expect(() => twelveStageOf("甲", "해")).toThrow();
  });
});
