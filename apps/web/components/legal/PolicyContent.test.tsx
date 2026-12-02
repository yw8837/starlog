// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import PrivacyPage from "@/app/(ko)/privacy/page";
import RefundPage from "@/app/(ko)/refund/page";
import TermsPage from "@/app/(ko)/terms/page";

const textOf = (Page: () => React.JSX.Element) => render(<Page />).container.textContent ?? "";

describe("policies match what the service does", () => {
  afterEach(() => {
    cleanup();
  });

  it("privacy: names the AI transfer items, retention and legal basis", () => {
    const text = textOf(PrivacyPage);
    expect(text).toContain("제28조의8");
    expect(text).toContain("30일 안에 자동으로 삭제");
    expect(text).toContain("모델 학습에 쓰지 않습니다");
    for (const item of ["메모", "요즘 상황(고른 칩)", "후속 질문", "지난 풀이 요약"]) expect(text).toContain(item);
    expect(text).not.toContain("고민 한 줄");
  });

  it("privacy: lists every cookie, the browser storage, the KV records and Kakao sharing", () => {
    const text = textOf(PrivacyPage);
    for (const cookie of ["sl_q", "sl_first", "sl_daily", "sl_owner"]) expect(text).toContain(cookie);
    expect(text).toContain("이 기기에서 오픈 기념 무료(2026년 11월 30일까지, 로그인한 계정마다 타로 전체 풀이 1회)를 받았는지 기록해, 같은 기기에서는 계정을 바꿔도 한 번만 드리는 데 씁니다. 1년 뒤 만료됩니다.");
    expect(text).toContain("로컬 저장소");
    expect(text).toContain("세션 저장소");
    // What the app does: it drops the ones past 30 days when it opens (RouteTracker), it does not promise they are gone sooner.
    expect(text).toContain("사주 맛보기는 이 기기의 로컬 저장소에 저장되고, 30일이 지난 것은 다음에 스타로그를 열 때 지워집니다");
    expect(text).not.toContain("로컬 저장소에 최대 30일");
    expect(text).toContain("36시간");
    expect(text).toContain("IP 주소 원문은 저장하지 않습니다");
    expect(text).toContain("카카오톡으로 보내기를 누를 때만");
  });

  it("privacy: no beta-era claims that are no longer true", () => {
    const text = textOf(PrivacyPage);
    expect(text).not.toContain("예시 풀이");
    expect(text).not.toContain("Anthropic으로 정보를 보내지 않습니다");
    expect(text).not.toContain("탭이나 창을 닫으면 지워지는 세션 저장소를 씁니다");
  });

  it("privacy: names the chosen 운 among what saju sends while the topics are on (saju-topics owner cut §0)", () => {
    const text = textOf(PrivacyPage);
    expect(text).toContain("고른 운과 요즘 상황(고른 칩)");
    expect(text).toContain("고른 운(연애운·재회운·재물운·직장운)과 요즘 상황(연애·일 상태, 고른 경우)");
  });

  it("terms: says the content is AI-generated, under the AI Basic Act, and lists only live services", () => {
    const text = textOf(TermsPage);
    expect(text).toContain("제4조의2");
    expect(text).toContain("「인공지능 발전과 신뢰 기반 조성 등에 관한 기본법」 제31조");
    expect(text).toContain("생성형 인공지능");
    expect(text).not.toContain("친구 초대와 친구가 남긴 카드");
    expect(text).not.toContain("예시 풀이");
    expect(text).toContain("준비 중으로 표시한 풀이는 판매를 시작하기 전에");
    expect(text).toContain("풀이가 완성되어 저장되지 않으면 결제한 풀이를 쓰지 않습니다");
  });

  it("refund: the digital-content preview duty and the beta note", () => {
    const text = textOf(RefundPage);
    expect(text).toContain("제17조 제6항");
    expect(text).toContain("시행령 제21조의2");
    expect(text).toContain("오픈 기념 무료 풀이는 결제가 없어 환불 대상이 아니에요");
    expect(text).toContain("자동 품질 검사 탈락");
  });
});
