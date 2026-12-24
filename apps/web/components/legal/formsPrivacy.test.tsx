// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PrivacyPage from "@/app/(ko)/privacy/page";

/** 의견 칸 and 덱 소식 신청 in the privacy policy (owner 2026-12-25): announced from the deploy, in the text from each date. */

const textAt = (when: string) => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(Date.parse(`${when}+09:00`));
  const { container } = render(createElement(PrivacyPage));
  return { all: container.textContent!, notices: [...container.querySelectorAll("aside")].map((aside) => aside.textContent!), policy: [...container.querySelectorAll("section")].map((section) => section.textContent!).join("\n") };
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const OPINION_LINES = ["의견을 남길 때", "남겨 주신 의견을 읽고 서비스를 고치기", "의견은 1년 동안 보관한 뒤 파기합니다", "의견 칸을 본 날의 수", "의견은 누가 남겼는지 알 수 없게"];
const DECK_LINES = [
  "덱 소식을 신청할 때(동의를 받아 처리)", "이메일 주소, 동의한 시각과 동의 문구 버전, 취소에 쓰는 무작위 값", "신청한 분에게 타로 덱 소식(광고성 정보)을 이메일로 보내고",
  "신청한 날부터 최장 1년 동안 보관하고, 취소하면 지체 없이 파기", "덱 소식 신청 정보(이메일 주소, 동의 기록)와 의견의 저장(D1)", "그리고 신청한 덱 소식을 보내는 데 필요한", "덱 소식을 신청하면 자동화된 접근을",
  "로그인 없이 취소할 수 있습니다", "덱 소식을 신청할 때도 만 14세 이상",
];

describe("the privacy policy and the two forms", () => {
  it("before their dates: a dated notice of each, and none of it in the text", { timeout: 30_000 }, () => {
    const { all, notices, policy } = textAt("2026-12-26T12:00:00");
    expect(notices.find((notice) => notice.includes("2027년 1월 2일부터 바뀌는 내용"))).toContain("계정이나 IP 주소, 기기 식별값은 의견과 함께 저장하지 않아요");
    expect(notices.find((notice) => notice.includes("2027년 1월 15일부터 바뀌는 내용"))).toContain("Cloudflare, Inc.(미국)");
    for (const line of [...OPINION_LINES, ...DECK_LINES]) expect(policy, line).not.toContain(line);
    expect(all).toContain("로그인하지 않으면 이름이나 연락처를 받지 않고,");
    expect(all).toContain("회원·결제 기록과 계정에 보관한 풀이를 담는 데이터베이스(Cloudflare D1)는 장애에 대비해");
  });

  it("from 1월 2일: the opinions' lines and its 시행일, with nothing yet of the deck's", { timeout: 30_000 }, () => {
    const { all, notices } = textAt("2027-01-02T00:00:00");
    for (const line of OPINION_LINES) expect(all, line).toContain(line);
    for (const line of DECK_LINES) expect(all, line).not.toContain(line);
    expect(all).toContain("이 방침은 2027년 1월 2일부터 시행합니다");
    expect(all).toContain("계정에 보관한 풀이, 의견을 담는 데이터베이스");
    expect(notices.some((notice) => notice.includes("2027년 1월 2일 바뀐 내용"))).toBe(true);
  });

  it("from 1월 15일: the deck's lines too, and the promise about contacts names the one exception", { timeout: 30_000 }, () => {
    const { all } = textAt("2027-01-15T00:00:00");
    for (const line of [...OPINION_LINES, ...DECK_LINES]) expect(all, line).toContain(line);
    expect(all).toContain("로그인하지 않으면 덱 소식을 신청할 때 적은 이메일 말고는 이름이나 연락처를 받지 않고,");
    expect(all).toContain("이 방침은 2027년 1월 15일부터 시행합니다");
  });

  it("the notices go 30 days after their dates; the text stays", { timeout: 30_000 }, () => {
    expect(textAt("2027-01-31T23:59:59").notices.some((notice) => notice.includes("1월 2일 바뀐 내용"))).toBe(true);
    cleanup();
    const { all, notices } = textAt("2027-02-14T00:00:00");
    expect(notices.filter((notice) => /1월 (?:2|15)일 바뀐 내용/.test(notice))).toEqual([]);
    for (const line of [...OPINION_LINES, ...DECK_LINES]) expect(all, line).toContain(line);
  });
});
