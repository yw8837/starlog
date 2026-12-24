import { describe, expect, it } from "vitest";
import { SITE } from "./config";
import {
  DECK_NEWS_DATE, OPINIONS_DATE, deckNewsNoticeShown, deckNewsOpen, koPrivacyEffectiveDate, opinionsNoticeShown, opinionsOpen,
  APP_REVISION_DATE, APP_REVISION_NOTICED_ON, BOND_LOGIN_DATE, GA_REVISION_DATE, LEGAL_EFFECTIVE_DATE, LEGAL_LINKS, KEPT_RULE_DATE, LOGIN_RULE_DATE, PRIVACY_REVISION_DATE, SYNC_REVISION_DATE, appRevisionNoticeShown, appRevisionTitle, contactChannels, gaRevisionInForce,
  keptRuleNoticeShown, koreanDate, legalEffectiveDate, bondLoginNoticeShown, loginRuleNoticeShown, privacyEffectiveDate, privacyPageEffectiveDate, privacyRevisionInForce, syncRevisionInForce, termsEffectiveDate,
} from "./legal";

describe("legal helpers", () => {
  it("takes effect on 2026-10-15", () => {
    expect(LEGAL_EFFECTIVE_DATE).toBe("2026-10-15");
    expect(koreanDate(LEGAL_EFFECTIVE_DATE)).toBe("2026년 10월 15일");
  });

  it("emphasizes only the privacy policy link", () => {
    expect(LEGAL_LINKS.filter((link) => "emphasis" in link).map((link) => link.href)).toEqual(["/privacy"]);
  });

  it("lists contact channels only once they are filled", () => {
    expect(contactChannels()).toEqual([["이메일", SITE.business.email], ["전화", SITE.business.phone]]);
    expect(contactChannels({ ...SITE.business, email: "  ", phone: "" })).toEqual([]);
    expect(contactChannels({ ...SITE.business, email: " hello@example.com ", phone: "" })).toEqual([["이메일", "hello@example.com"]]);
  });

  it("dates the Google Analytics revision 2026-10-30 00:00 KST, apart from the 10/28 one, and the privacy policy's 시행일 follows whichever is in force", () => {
    expect(PRIVACY_REVISION_DATE).toBe("2026-10-28");
    expect(GA_REVISION_DATE).toBe("2026-10-30");
    const at = Date.parse("2026-10-30T00:00:00+09:00");
    expect(gaRevisionInForce(at - 1)).toBe(false);
    expect(gaRevisionInForce(at)).toBe(true);
    // The 10/28 revision is in force two days before; its own switch is unchanged.
    expect(privacyRevisionInForce(at - 1)).toBe(true);
    expect(privacyRevisionInForce(Date.parse("2026-10-28T00:00:00+09:00") - 1)).toBe(false);
    expect(privacyEffectiveDate(Date.parse("2026-10-27T12:00:00+09:00"))).toBe("2026-10-20");
    expect(privacyEffectiveDate(Date.parse("2026-10-29T12:00:00+09:00"))).toBe("2026-10-28");
    expect(privacyEffectiveDate(at)).toBe("2026-10-30");
  });

  it("dates the account-sync revision 2026-10-31 00:00 KST (7 days' notice from 10/24 at the latest), after which the 시행일 is its own", () => {
    expect(SYNC_REVISION_DATE).toBe("2026-10-31");
    const at = Date.parse("2026-10-31T00:00:00+09:00");
    expect(syncRevisionInForce(at - 1)).toBe(false);
    expect(syncRevisionInForce(at)).toBe(true);
    expect(privacyEffectiveDate(at - 1)).toBe("2026-10-30");
    expect(privacyEffectiveDate(at)).toBe("2026-10-31");
  });

  it("the 시행일 the privacy page shows, the Korean and the English one alike: the Meta revision's while the pixel is on, else privacyEffectiveDate (review M2)", () => {
    const now = Date.parse("2026-12-05T12:00:00+09:00");
    expect(privacyPageEffectiveDate(true, now)).toBe("2026-11-17");
    expect(privacyPageEffectiveDate(false, now)).toBe("2026-10-31");
    const before = Date.parse("2026-10-30T12:00:00+09:00");
    expect(privacyPageEffectiveDate(false, before)).toBe(privacyEffectiveDate(before));
  });

  it("opens 의견 칸 on 2027-01-02 and 덱 소식 신청 on 2027-01-15, 00:00 KST, each said on top until 30 days after it; only the Korean page's 시행일 follows them", () => {
    const [opinions, deck] = [OPINIONS_DATE, DECK_NEWS_DATE].map((date) => Date.parse(`${date}T00:00:00+09:00`)) as [number, number];
    const month = 30 * 24 * 60 * 60 * 1000;
    expect([opinionsOpen(opinions - 1), opinionsOpen(opinions), deckNewsOpen(deck - 1), deckNewsOpen(deck)]).toEqual([false, true, false, true]);
    expect([opinionsNoticeShown(opinions + month - 1), opinionsNoticeShown(opinions + month), deckNewsNoticeShown(deck + month - 1), deckNewsNoticeShown(deck + month)]).toEqual([true, false, true, false]);
    expect([opinions - 1, opinions, deck - 1, deck].map((now) => koPrivacyEffectiveDate(true, now))).toEqual(["2026-11-17", "2027-01-02", "2027-01-02", "2027-01-15"]);
    expect(privacyPageEffectiveDate(true, deck)).toBe("2026-11-17");
    // The policy promises 7 days' notice: a deploy after 12월 26일 (1월 8일) has to move the date.
    expect([OPINIONS_DATE, DECK_NEWS_DATE]).toEqual(["2027-01-02", "2027-01-15"]);
  });

  it("says what changed on the deploy day 2026-11-05 (AI 풀이 needs a login, counted per account) on top of the terms and the privacy policy for 30 days, as the 30 days' notice it skipped", () => {
    expect(LOGIN_RULE_DATE).toBe("2026-11-05");
    expect(loginRuleNoticeShown(Date.parse("2026-11-05T09:00:00+09:00"))).toBe(true);
    expect(loginRuleNoticeShown(Date.parse("2026-12-05T00:00:00+09:00") - 1)).toBe(true);
    expect(loginRuleNoticeShown(Date.parse("2026-12-05T00:00:00+09:00"))).toBe(false);
    // The 시행일 shown stays as it was, as with the 오픈 기념 무료 change of 2026-10-27.
    expect(termsEffectiveDate(Date.parse("2026-11-05T09:00:00+09:00"))).toBe("2026-10-31");
    expect(privacyEffectiveDate(Date.parse("2026-11-05T09:00:00+09:00"))).toBe("2026-10-31");
  });

  it("says what changed on what a device keeps (it shows only with a session) on top of the terms and the privacy policy for 30 days from its deploy day", () => {
    expect(KEPT_RULE_DATE).toBe("2026-11-06");
    expect(keptRuleNoticeShown(Date.parse("2026-11-06T09:00:00+09:00"))).toBe(true);
    expect(keptRuleNoticeShown(Date.parse("2026-12-06T00:00:00+09:00") - 1)).toBe(true);
    expect(keptRuleNoticeShown(Date.parse("2026-12-06T00:00:00+09:00"))).toBe(false);
  });

  it("says that a friend logs in to join 별자리 인연 (owner 2026-11-10) on top of the terms and the privacy policy for 30 days from its deploy day", () => {
    expect(BOND_LOGIN_DATE).toBe("2026-11-11");
    expect(bondLoginNoticeShown(Date.parse("2026-11-11T09:00:00+09:00"))).toBe(true);
    expect(bondLoginNoticeShown(Date.parse("2026-12-11T00:00:00+09:00") - 1)).toBe(true);
    expect(bondLoginNoticeShown(Date.parse("2026-12-11T00:00:00+09:00"))).toBe(false);
  });

  it("says what the Android app changed (owner 2026-11-13) on top of the terms, the refund policy and the privacy policy for 30 days from its deploy day; the 시행일 shown stays", () => {
    expect(APP_REVISION_NOTICED_ON).toBe("2026-11-13");
    expect(APP_REVISION_DATE).toBe("2026-11-25");
    expect(appRevisionTitle(Date.parse("2026-11-24T23:59:59+09:00"))).toBe("2026년 11월 25일부터 바뀌는 내용 (2026년 11월 13일 공지)");
    expect(appRevisionTitle(Date.parse("2026-11-25T00:00:00+09:00"))).toBe("2026년 11월 25일 바뀐 내용");
    const deploy = Date.parse("2026-11-13T09:00:00+09:00");
    expect(appRevisionNoticeShown(deploy)).toBe(true);
    expect(appRevisionNoticeShown(Date.parse("2026-12-25T00:00:00+09:00") - 1)).toBe(true);
    expect(appRevisionNoticeShown(Date.parse("2026-12-25T00:00:00+09:00"))).toBe(false);
    // As with LOGIN_RULE_DATE, KEPT_RULE_DATE and BOND_LOGIN_DATE.
    expect(termsEffectiveDate(deploy)).toBe("2026-10-31");
    expect(privacyEffectiveDate(deploy)).toBe("2026-10-31");
    expect(legalEffectiveDate(deploy)).toBe("2026-10-20");
  });

  it("shows the terms' own 시행일: 2026-10-20 until the 2026-10-31 00:00 KST revision, 2026-10-31 from it (the refund policy keeps legalEffectiveDate)", () => {
    const at = Date.parse("2026-10-31T00:00:00+09:00");
    expect(termsEffectiveDate(at - 1)).toBe("2026-10-20");
    expect(termsEffectiveDate(at)).toBe("2026-10-31");
    expect(legalEffectiveDate(at)).toBe("2026-10-20");
  });
});
