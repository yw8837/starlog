import { afterEach, describe, expect, it, vi } from "vitest";
import { openingFreeOn } from "@/lib/config";
import {
  appRevisionNoticeShown,
  bondLoginNoticeShown,
  keptRuleNoticeShown,
  loginRuleNoticeShown,
  metaNoticeShown,
  premiumChangeNoticeShown,
  setRuleNoticeShown,
} from "@/lib/legal";

// The two policy pages stand in as one block each: this checks the instant and the clock, not the policies' text, so the
// default suite does not render them (scripts/i18n/units/stageT.ts loads the real inventory in the i18n jobs).
const rendered = vi.hoisted(() => [] as number[]);
vi.mock("@/app/(ko)/privacy/page", () => ({
  default: () => {
    rendered.push(Date.now());
    return (
      <article>
        <h1>개인정보처리방침</h1>
      </article>
    );
  },
}));
vi.mock("@/app/(ko)/terms/page", () => ({
  default: () => {
    rendered.push(Date.now());
    return (
      <article>
        <h1>이용약관</h1>
      </article>
    );
  },
}));

/** A fresh copy of the module: legalUnits keeps its first result. */
const freshLegalUnits = async () => {
  vi.resetModules();
  return (await import("../../../../scripts/i18n/units/legal")).legalUnits;
};

afterEach(() => {
  rendered.length = 0;
  vi.useRealTimers();
});

describe("legalUnits, the policies' Stage T inventory (scripts/i18n/units/legal.ts)", () => {
  it("renders the policies after every notice shown only for a limited period has ended, so none is in the inventory", async () => {
    (await freshLegalUnits())();
    expect(rendered).toHaveLength(2);
    for (const at of rendered) {
      const shown = { appRevisionNoticeShown, bondLoginNoticeShown, keptRuleNoticeShown, loginRuleNoticeShown, metaNoticeShown, premiumChangeNoticeShown, setRuleNoticeShown, openingFreeOn };
      expect(Object.entries(shown).filter(([, on]) => on(at)).map(([name]) => name), new Date(at).toISOString()).toEqual([]);
    }
  });

  it("gives a caller that uses fake timers its fake timers back, at the time they had", async () => {
    const legalUnits = await freshLegalUnits();
    const before = Date.parse("2026-06-01T12:00:00+09:00");
    vi.useFakeTimers();
    vi.setSystemTime(before);
    legalUnits();
    expect(rendered).toHaveLength(2);
    expect(rendered[0]).toBe(Date.parse("2027-01-01T00:00:00+09:00"));
    expect(vi.isFakeTimers()).toBe(true);
    expect(Date.now()).toBe(before);
  });

  it("and a caller on real timers the real clock", async () => {
    const legalUnits = await freshLegalUnits();
    const before = Date.now();
    legalUnits();
    expect(rendered).toHaveLength(2);
    expect(vi.isFakeTimers()).toBe(false);
    expect(Math.abs(Date.now() - before)).toBeLessThan(60_000);
  });
});
