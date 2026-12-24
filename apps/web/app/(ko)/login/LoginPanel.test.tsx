// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PREMIUM_IDS } from "@/lib/premium/products";
import { resetPremiumStatusForTests } from "@/lib/premium/status";
import { assertVoice } from "@/lib/voice/banned";
import { LoginPanel } from "./LoginPanel";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetPremiumStatusForTests();
});

/** GET /api/premium/status: 2027 신년운세 on sale here, or not. */
const stubStatus = (selling: boolean) => {
  const fetchMock = vi.fn(async () => Response.json({ products: PREMIUM_IDS.map((id) => ({ id, visible: true, open: selling && id === "newyear-2027", opensAt: null })) }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
};

const START = "/api/auth/kakao/start?returnTo=%2Ftarot%2Fresult&age=signed-token";
const GOOGLE_START = "/api/auth/google/start?returnTo=%2Ftarot%2Fresult&age=signed-token";

describe("LoginPanel", () => {
  it("goes to Kakao only after the 만 14세 check, with the token the server signs for it", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json({ url: START });
    });
    const navigate = vi.fn();
    render(<LoginPanel next="/tarot/result" status={null} navigate={navigate} />);
    fireEvent.click(screen.getByRole("button", { name: "카카오로 계속하기" }));
    expect(calls).toEqual([]);
    expect(navigate).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("만 14세 이상인지 먼저 확인해 주세요");
    fireEvent.click(screen.getByRole("checkbox", { name: "만 14세 이상이에요" }));
    fireEvent.click(screen.getByRole("button", { name: "카카오로 계속하기" }));
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(START));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/auth/age");
    expect(calls[0]!.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ ageConfirmed: true, returnTo: "/tarot/result" });
  });

  it("offers Google under Kakao (white, the G mark), and goes there the same way: after the 만 14세 check, through the server", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return Response.json({ url: GOOGLE_START });
    });
    const navigate = vi.fn();
    render(<LoginPanel next="/tarot/result" status={null} navigate={navigate} />);
    const kakao = screen.getByRole("button", { name: "카카오로 계속하기" });
    const google = screen.getByRole("button", { name: "Google로 계속하기" });
    expect(kakao.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(google.querySelector("svg[aria-hidden='true']")?.querySelectorAll("path[fill]")).toHaveLength(4);
    fireEvent.click(google);
    expect(calls).toEqual([]);
    expect(screen.getByRole("alert").textContent).toBe("만 14세 이상인지 먼저 확인해 주세요");
    fireEvent.click(screen.getByRole("checkbox", { name: "만 14세 이상이에요" }));
    fireEvent.click(google);
    await waitFor(() => expect(navigate).toHaveBeenCalledWith(GOOGLE_START));
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe("/api/auth/age");
    expect(JSON.parse(String(calls[0]!.init?.body))).toEqual({ ageConfirmed: true, returnTo: "/tarot/result", provider: "google" });
  });

  it("stays on the page and says so when the check cannot be sent", async () => {
    vi.stubGlobal("fetch", async () => Response.json({ code: "RATE_LIMIT" }, { status: 429 }));
    const navigate = vi.fn();
    render(<LoginPanel next="/" status={null} navigate={navigate} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "만 14세 이상이에요" }));
    fireEvent.click(screen.getByRole("button", { name: "카카오로 계속하기" }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("요청이 잠깐 많았어요. 1분 뒤에 다시 시도해 주세요."));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("says what happened on the way back", () => {
    render(<LoginPanel next="/" status="cancel" navigate={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("로그인을 취소했어요");
    cleanup();
    render(<LoginPanel next="/" status="in-app" navigate={() => {}} />);
    expect(screen.getByRole("status").textContent).toBe("Google 로그인은 앱 안 브라우저에서는 안 돼요. Safari·Chrome에서 열어 주세요. 카카오 로그인은 여기서도 돼요.");
  });

  // The Kakao and Google callbacks send a login they cannot match to this browser here, with no page to come back to.
  it.each([
    ["failed", "로그인하지 못했어요. 다시 시도해 주세요."],
    ["unavailable", "지금은 로그인할 수 없어요. 잠시 뒤에 다시 시도해 주세요."],
    ["busy", "요청이 잠깐 많았어요. 1분 뒤에 다시 시도해 주세요."],
    ["cancel", "로그인을 취소했어요"],
    ["closed", "지금은 새로 가입할 수 없어요"],
  ])("shows why a login that lost its way back ended here (login=%s), and promises no reading", (status, note) => {
    stubStatus(false);
    render(<LoginPanel next="/" status={status} navigate={() => {}} />);
    expect(screen.getAllByText(note)).toHaveLength(2);
    expect(screen.getByRole("heading", { level: 1, name: "다시 로그인하기" })).toBeTruthy();
    expect(screen.getByText("로그인하면 홈에서 다시 시작해요")).toBeTruthy();
    assertVoice("로그인하면 홈에서 다시 시작해요");
    assertVoice("다시 로그인하기");
    cleanup();
    // with a page to come back to, it still says what that login is for
    render(<LoginPanel next="/premium/newyear-2027/preview" status={status} navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "로그인하고 내 2027년 무료로 미리 보기" })).toBeTruthy();
  });

  it("after a failed login with no page to come back to, says in one line what another browser does not have, as an if, and links 2027 신년운세 under the sign-in, for whoever was on it, only while it is on sale", async () => {
    const LOST = "다른 브라우저로 넘어왔다면 하던 풀이는 처음부터 다시 넣어야 해요.";
    const LINK = "신년운세 보던 중이면 생일 다시 넣기";
    assertVoice(LOST);
    assertVoice(LINK);
    stubStatus(true);
    render(<LoginPanel next="/" status="failed" navigate={() => {}} />);
    expect(screen.getByText(LOST)).toBeTruthy();
    const link = await screen.findByRole("link", { name: LINK });
    expect(link.getAttribute("href")).toBe("/premium/newyear-2027/new");
    // under the age box and both sign-in buttons, never in their way
    for (const above of [screen.getByRole("checkbox", { name: "만 14세 이상이에요" }), screen.getByRole("button", { name: "카카오로 계속하기" }), screen.getByRole("button", { name: "Google로 계속하기" })]) {
      expect(above.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    cleanup();
    resetPremiumStatusForTests();
    const closed = stubStatus(false);
    render(<LoginPanel next="/" status="failed" navigate={() => {}} />);
    await waitFor(() => expect(closed).toHaveBeenCalled());
    await closed.mock.results[0]!.value;
    await waitFor(() => expect(screen.getByText(LOST)).toBeTruthy());
    expect(screen.queryByRole("link", { name: LINK })).toBeNull();
    cleanup();
    resetPremiumStatusForTests();
    // Any other reason, a page to come back to, or no failure: neither, and nothing is asked.
    const quiet = stubStatus(true);
    for (const [next, status] of [["/", "cancel"], ["/", null], ["/premium/newyear-2027/preview", "failed"]] as const) {
      render(<LoginPanel next={next} status={status} navigate={() => {}} />);
      expect(screen.queryByText(LOST)).toBeNull();
      cleanup();
    }
    expect(quiet).not.toHaveBeenCalled();
  });

  // Spec 2026-11-11 entry funnel renewal 3.9: the title and the bubble say why the visitor came (a 맛보기, 오늘의 카드, an
  // invite, the 오픈 기념 무료, a paid reading), in 해요체; the copy passes the banned list (spec 2.4).
  it.each([
    ["/tarot/result?resume=0123456789abcdef01234567", "고른 카드와 질문은 그대로 둘게요", "로그인하고 맛보기 이어 보기"],
    ["/tarot/result?instant=1&resume=0123456789abcdef01234567", "고른 카드와 질문은 그대로 둘게요", "로그인하고 맛보기 이어 보기"],
    ["/saju/chart", "명식과 입력한 정보는 그대로 있어요", "로그인하고 사주 맛보기 보기"],
    ["/saju/chart?topic=love", "명식과 입력한 정보는 그대로 있어요", "로그인하고 사주 맛보기 보기"],
    ["/today", "고른 카드는 그대로 기억해 둘게요", "로그인하고 오늘의 카드 펼치기"],
    ["/today?pick=1", "고른 카드는 그대로 기억해 둘게요", "로그인하고 오늘의 카드 펼치기"],
    ["/b/AbC123?resume=0123456789abcdef01234567", "적은 닉네임과 카드는 그대로 있어요", "로그인하고 별 되기"],
    ["/saju/grade", "등급 카드는 그대로 있어요", "로그인하고 등급 풀이 열기"],
    ["/saju/grade/s-full-moon", "등급 카드는 그대로 있어요", "로그인하고 등급 풀이 열기"],
    // Premium previews: what the login opens is free (the title and summary, the charts and summary, the keywords and 지금의 나).
    ["/premium/newyear-2027/preview", "넣은 생일은 그대로 있어요", "로그인하고 내 2027년 무료로 미리 보기"],
    ["/premium/match/preview", "입력한 내용은 그대로 있어요", "로그인하고 궁합 무료로 미리 보기"],
    ["/premium/deep-tarot/result?instant=1", "고른 카드와 질문은 그대로 있어요", "로그인하고 카드 풀이 무료로 미리 보기"],
    // Back from a payment (PaySuccess, ?unlock=paid) it is the reading they paid for, never a free preview.
    ["/premium/newyear-2027/preview?unlock=paid", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    ["/premium/match/preview?unlock=paid", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    ["/premium/deep-tarot/result?unlock=paid", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    // From the preview's 로그인하고 결제하기 and a cut-off 결제한 풀이 열기 (PremiumUnlock, usePremiumOpen): the full reading too.
    ["/premium/newyear-2027/preview?for=full", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    ["/premium/match/preview?for=full", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    ["/premium/deep-tarot/result?for=full", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    ["/pay/checkout?product=tarot&returnTo=%2Ftarot%2Fresult", "로그인하면 결제 화면으로 바로 이어져요", "로그인하고 결제 이어 하기"],
    // The unlock sheet's 로그인하고 전체 풀이 보기 (no ?resume=): the full reading, as before.
    ["/tarot/result", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    // 사주's own lock sheet marks its login ?for=full (review 2026-11-11 #7a), so it is not taken for the 맛보기's.
    ["/saju/chart?for=full", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    ["/saju/chart?topic=money&for=full", `이 풀이를 스타로그에 적어둘게요`, "로그인하고 전체 풀이 보기"],
    // No page to come back to: no reading to promise either.
    ["/", "연 풀이를 계정에 적어둘게요", "로그인하고 시작하기"],
  ])("names why the visitor came from %s", (next, bubble, title) => {
    render(<LoginPanel next={next} status={null} navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeTruthy();
    expect(screen.getByText(bubble)).toBeTruthy();
    assertVoice(bubble);
    assertVoice(title);
  });

  it("names the 오픈 기념 무료 only while it runs (the server's clock, app/login/page.tsx), the full reading after it", () => {
    render(<LoginPanel next="/tarot/result?unlock=opening" status={null} opening navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "로그인하고 오픈 기념 무료 확인하기" })).toBeTruthy();
    // True for an account or a device that already had it too (review 2026-11-11 #6): no promise of opening it.
    expect(screen.getByText("계정마다 한 번, 로그인하면 바로 확인해 줄게요")).toBeTruthy();
    expect(screen.queryByText(/열어 둘게요|적어 둘게요/)).toBeNull();
    assertVoice("계정마다 한 번, 로그인하면 바로 확인해 줄게요");
    assertVoice("로그인하고 오픈 기념 무료 확인하기");
    cleanup();
    render(<LoginPanel next="/tarot/result?unlock=opening&instant=1" status={null} opening navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "로그인하고 오픈 기념 무료 확인하기" })).toBeTruthy();
    cleanup();
    render(<LoginPanel next="/tarot/result?unlock=opening" status={null} opening={false} navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "로그인하고 전체 풀이 보기" })).toBeTruthy();
  });

  it("keeps 내 별자리 from /bonds and 내 기록 from /me", () => {
    render(<LoginPanel next="/bonds" status={null} navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "로그인하고 내 별자리 만들기" })).toBeTruthy();
    expect(screen.getByText("내 별자리를 계정에 적어둘게요")).toBeTruthy();
    cleanup();
    render(<LoginPanel next="/me" status={null} navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "로그인하고 내 기록 이어 보기" })).toBeTruthy();
  });

  it("tells a visitor in an app's browser (Instagram, Threads, KakaoTalk…) up front that Kakao is the way there", () => {
    vi.stubGlobal("navigator", { ...navigator, userAgent: "Mozilla/5.0 (iPhone) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0" });
    render(<LoginPanel next="/" status={null} navigate={() => {}} />);
    expect(screen.getByText("앱 안에서는 카카오로 로그인해 주세요. Google로 가입했다면 Safari·Chrome에서 열어 주세요.")).toBeTruthy();
    cleanup();
    // back from Google's refusal: the status line says it, once
    render(<LoginPanel next="/" status="in-app" navigate={() => {}} />);
    expect(screen.queryByText(/앱 안에서는 카카오로/)).toBeNull();
    cleanup();
    vi.unstubAllGlobals();
    render(<LoginPanel next="/" status={null} navigate={() => {}} />);
    expect(screen.queryByText(/앱 안에서는/)).toBeNull();
  });

  it("promises no signup gift (removed, owner 2026-10-14 evening)", () => {
    const { container } = render(<LoginPanel next="/" status={null} navigate={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "로그인하고 시작하기" })).toBeTruthy();
    // What is kept of the two logins, said before the buttons' consent line (kakao.ts, google.ts, googleIdToken.ts).
    expect(container.textContent).toContain("카카오는 회원번호와 닉네임만, Google은 계정 구분 번호만 저장해요. 이메일과 전화번호는 저장하지 않아요.");
    expect(container.textContent).not.toMatch(/선물|무료로 드려요|별조각|달빛|\d+개/);
  });

  it("goes back to where a payment started, not to the checkout that sent here (QA-09)", () => {
    render(<LoginPanel next="/pay/checkout?product=tarot&returnTo=%2Ftarot%2Fresult" status={null} />);
    expect(screen.getByRole("link", { name: "돌아가기" }).getAttribute("href")).toBe("/tarot/result");
  });

  // Google Play review (11/12): reviewers cannot use Kakao or Google, so the app links the ID/password review login. It is
  // drawn only while review login is on (app/login/page.tsx), and only the app shows it (.app-only, app/globals.css).
  it("links Reviewer sign-in to /login/review only while review login is on, inside an app-only element", () => {
    render(<LoginPanel next="/tarot/result" status={null} navigate={() => {}} />);
    expect(screen.queryByRole("link", { name: "Reviewer sign-in" })).toBeNull();
    cleanup();
    render(<LoginPanel next="/tarot/result" status={null} reviewLoginOn={false} navigate={() => {}} />);
    expect(screen.queryByRole("link", { name: "Reviewer sign-in" })).toBeNull();
    cleanup();
    render(<LoginPanel next="/tarot/result" status={null} reviewLoginOn navigate={() => {}} />);
    const link = screen.getByRole("link", { name: "Reviewer sign-in" });
    // /login/review takes no ?next= (it always goes home after the login), so none is passed.
    expect(link.getAttribute("href")).toBe("/login/review");
    expect(link.closest(".app-only")).toBeTruthy();
  });

  it("goes home from a checkout without a page to return to, and back to `next` otherwise", () => {
    render(<LoginPanel next="/pay/checkout?product=tarot" status={null} />);
    expect(screen.getByRole("link", { name: "돌아가기" }).getAttribute("href")).toBe("/");
    cleanup();
    render(<LoginPanel next="/tarot/result" status={null} />);
    expect(screen.getByRole("link", { name: "돌아가기" }).getAttribute("href")).toBe("/tarot/result");
  });
});
