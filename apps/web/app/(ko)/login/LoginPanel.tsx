"use client";

import Link from "next/link";
import { Rabbit } from "@/components/characters/Rabbit";
import { Stepper } from "@/components/tarot/Stepper";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { loginMessage } from "@/lib/account/client";
import { safeReturnTo } from "@/lib/account/returnTo";
import { useLoginStart } from "@/lib/account/useLoginStart";
import { SITE } from "@/lib/config";
import { premiumPath } from "@/lib/premium/products";
import { usePremiumStatus } from "@/lib/premium/status";
import s from "./LoginPanel.module.css";

type LoginPanelProps = {
  /** where to come back after Kakao or Google (already a safe same-site path) */
  next: string;
  /** the ?login= flag a previous attempt brought back */
  status: string | null;
  /** 오픈 기념 무료 still runs, by the server's clock (app/login/page.tsx): only then does its login say so. */
  opening?: boolean;
  /** Review login (lib/account/review.ts) is on now, decided on the server as /login/review decides its 404 (app/login/page.tsx). */
  reviewLoginOn?: boolean;
  /** tests: replaces the browser navigation */
  navigate?: (url: string) => void;
};

/**
 * Where 돌아가기 goes: `next`, except the checkout, which only sends a visitor who is not logged in
 * here again (QA-09): the page the payment started from, else home.
 */
function backTarget(next: string): string {
  const [path, search = ""] = next.split("?");
  return path === "/pay/checkout" ? safeReturnTo(new URLSearchParams(search).get("returnTo")) : next;
}

/** The ?login= flags of a login that did not happen, which the Kakao and Google callbacks bring here instead of the home. */
const NOT_IN = new Set(["cancel", "failed", "closed", "unavailable", "busy"]);

const under = (path: string, base: string) => path === base || path.startsWith(`${base}/`);

/**
 * What the login is for, from where it comes back to (spec 2026-11-11 entry funnel renewal 3.9): the reason the visitor came,
 * in 해요체. The tarot 맛보기's login carries its one-time ?resume= mark (FreeResult); the unlock sheet's 로그인하고 전체 풀이
 * 보기 does not, so that one keeps the full reading's title. A premium preview is free, except back from a payment
 * (?unlock=paid) and from its pay or open button (?for=full: PremiumUnlock, usePremiumOpen): those are the full reading.
 */
function purpose(next: string, opening: boolean, status: string | null): { bubble: string; title: string } {
  const [path = "", search = ""] = next.split("#")[0]!.split("?");
  const query = new URLSearchParams(search);
  if (under(path, "/bonds")) return { bubble: "내 별자리를 계정에 적어둘게요", title: "로그인하고 내 별자리 만들기" };
  if (under(path, "/me")) return { bubble: "내 기록을 계정에 적어둘게요", title: "로그인하고 내 기록 이어 보기" };
  if (path === "/tarot/result" && opening && query.get("unlock") === "opening") return { bubble: "계정마다 한 번, 로그인하면 바로 확인해 줄게요", title: "로그인하고 오픈 기념 무료 확인하기" };
  if (path === "/tarot/result" && query.has("resume")) return { bubble: "고른 카드와 질문은 그대로 둘게요", title: "로그인하고 맛보기 이어 보기" };
  // 사주's lock sheet marks its login ?for=full (SajuChartView): that one keeps the full reading's title.
  if (path === "/saju/chart" && query.get("for") !== "full") return { bubble: "명식과 입력한 정보는 그대로 있어요", title: "로그인하고 사주 맛보기 보기" };
  if (path === "/today") return { bubble: "고른 카드는 그대로 기억해 둘게요", title: "로그인하고 오늘의 카드 펼치기" };
  if (path.startsWith("/b/")) return { bubble: "적은 닉네임과 카드는 그대로 있어요", title: "로그인하고 별 되기" };
  if (under(path, "/saju/grade")) return { bubble: "등급 카드는 그대로 있어요", title: "로그인하고 등급 풀이 열기" };
  if (query.get("unlock") !== "paid" && query.get("for") !== "full") {
    if (path === "/premium/newyear-2027/preview") return { bubble: "넣은 생일은 그대로 있어요", title: "로그인하고 내 2027년 무료로 미리 보기" };
    if (path === "/premium/match/preview") return { bubble: "입력한 내용은 그대로 있어요", title: "로그인하고 궁합 무료로 미리 보기" };
    if (path === "/premium/deep-tarot/result") return { bubble: "고른 카드와 질문은 그대로 있어요", title: "로그인하고 카드 풀이 무료로 미리 보기" };
  }
  if (path === "/pay/checkout") return { bubble: "로그인하면 결제 화면으로 바로 이어져요", title: "로그인하고 결제 이어 하기" };
  // A login with no page to come back to (the Kakao and Google callbacks): there is no reading to promise.
  if (path === "/") {
    if (status && NOT_IN.has(status)) return { bubble: "로그인하면 홈에서 다시 시작해요", title: "다시 로그인하기" };
    return { bubble: "연 풀이를 계정에 적어둘게요", title: "로그인하고 시작하기" };
  }
  return { bubble: `이 풀이를 ${SITE.nameKo}에 적어둘게요`, title: "로그인하고 전체 풀이 보기" };
}

/**
 * Under a failed login with no page to come back to, after the sign-in buttons and their consent line: a way back to 2027 신년운세
 * for whoever was on it (the server cannot tell where the login started, so it says "if"), only while it is on sale here
 * (/api/premium/status).
 */
function NewYearAgain() {
  const selling = usePremiumStatus()?.["newyear-2027"].open === true;
  return selling ? (
    <Button href={`${premiumPath("newyear-2027")}/new`} variant="secondary" block>
      신년운세 보던 중이면 생일 다시 넣기
    </Button>
  ) : null;
}

/**
 * Sign-in right before paying (spec 5.1; no signup gift any more, owner 2026-10-14 evening): Kakao, and Google under it (Google's
 * sign-in branding: white, the standard G mark). The 만 14세 box must be ticked first; a same-origin
 * POST (/api/auth/age) then hands back that provider's start URL with a signed 5-minute token for it,
 * and the check is recorded on the account.
 */
export function LoginPanel({ next, status, opening = false, reviewLoginOn = false, navigate = (url) => window.location.assign(url) }: LoginPanelProps) {
  // The age check, the start and the app's own Google sign-in: lib/account/useLoginStart.ts (shared with the English panel).
  const { adult, confirmAge, showError, failure, checkbox, inApp, start } = useLoginStart(next, navigate);
  const note = loginMessage(failure ?? status);
  const copy = purpose(next, opening, status);
  // A failed login with no page to come back to may have moved to another browser (an app's browser → KakaoTalk → Safari), where
  // nothing entered before is kept; the server cannot tell, so the line is an "if".
  const lost = next === "/" && status === "failed";

  return (
    <div className={s.screen}>
      <Stepper label="로그인" backHref={backTarget(next)} backLabel="돌아가기" />

      <div className={s.intro}>
        <div className={s.hero}>
          <p className={s.bubble}>{copy.bubble}</p>
          <Rabbit outfit="tarot" action="write" size={168} />
        </div>
        <h1 className={s.title}>{copy.title}</h1>
      </div>

      <div className={s.form}>
        <p className="sr-only" role="status">
          {note ?? ""}
        </p>
        {note ? <p className={s.error}>{note}</p> : null}
        {lost ? <p className={s.consent}>다른 브라우저로 넘어왔다면 하던 풀이는 처음부터 다시 넣어야 해요.</p> : null}
        <Checkbox
          ref={checkbox}
          checked={adult}
          onChange={confirmAge}
          invalid={showError}
          describedBy={showError ? "age-error" : undefined}
        >
          만 14세 이상이에요
        </Checkbox>
        {showError ? (
          <p id="age-error" className={s.error} role="alert">
            만 14세 이상인지 먼저 확인해 주세요
          </p>
        ) : null}

        <button type="button" className={`${s.provider} ${s.kakao}`} onClick={() => void start("kakao")}>
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path fill="currentColor" d="M12 3.5c-5.2 0-9.4 3.3-9.4 7.4 0 2.6 1.7 4.9 4.3 6.2l-1 3.6c-.1.4.3.7.6.5l4.3-2.8c.4 0 .8.1 1.2.1 5.2 0 9.4-3.3 9.4-7.4S17.2 3.5 12 3.5z" />
          </svg>
          카카오로 계속하기
        </button>

        <button type="button" className={`${s.provider} ${s.google}`} onClick={() => void start("google")}>
          {/* Google's standard-colour G, as in its sign-in buttons: never recoloured. */}
          <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          Google로 계속하기
        </button>
        {inApp && status !== "in-app" ? <p className={s.consent}>앱 안에서는 카카오로 로그인해 주세요. Google로 가입했다면 Safari·Chrome에서 열어 주세요.</p> : null}

        {/* What is kept of the two logins (lib/account/kakao.ts, google.ts), where the visitor decides, not only in the policy. Kept, not received: the Android app's Google token may carry the email, which is dropped (googleIdToken.ts). */}
        <p className={s.consent}>
          카카오는 회원번호와 닉네임만, Google은 계정 구분 번호만 저장해요. 이메일과 전화번호는 저장하지 않아요.
        </p>
        <p className={s.consent}>
          계속하면 <Link href="/terms">이용약관</Link>과 <Link href="/privacy">개인정보처리방침</Link>에 동의하게 돼요
        </p>
        {lost ? <NewYearAgain /> : null}
        {/*
          Google Play 심사자는 카카오·Google 로그인을 쓸 수 없어서 아이디·비밀번호 심사용 로그인(/login/review)으로 들어간다
          (apps/android/store/reviewer-access.md). 심사자는 영어로 안내를 읽으니 문구는 일부러 영어다. 심사용 로그인이 켜져 있을
          때만 그리고(page.tsx), .app-only라 Starlog 앱에서만 보인다. 일반 브라우저의 HTML에도 들어가지만 CSS로 숨고 이 페이지는
          noindex라 괜찮다. /login/review는 next=를 받지 않고 로그인 뒤 홈으로 가므로 next를 넘기지 않는다.
        */}
        {reviewLoginOn ? (
          <p className={`app-only ${s.consent}`}>
            <Link href="/login/review">Reviewer sign-in</Link>
          </p>
        ) : null}
      </div>
    </div>
  );
}
