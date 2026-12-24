"use client";

import { useState, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account/client";
import { isMetaInApp } from "@/lib/inApp";
import s from "./InAppNotice.module.css";

export const IN_APP_NOTICE = "스레드·인스타 앱 안에서는 카카오톡 로그인이 바로 안 열릴 수 있어요. 오른쪽 위 메뉴(⋯)에서 다른 브라우저로 열면 편해요.";

const noSubscribe = () => () => {};
const inMetaApp = () => isMetaInApp(navigator.userAgent);

/**
 * 앱 안 브라우저 안내 (실행안 D1): the first thing on the sales screens (2027 신년운세, its form, 무료 만세력) in Threads,
 * Instagram and Facebook, whose browsers may not open the KakaoTalk app for the Kakao login, with 주소 복사 to take the page
 * to another browser. Never in KakaoTalk (its login rides on the app). The server's HTML holds nothing: the browser decides,
 * after hydration. Not to a member, who would lose the login in another browser; a login that could not be read counts as a
 * visitor. `note`: the screen's own sentence after it.
 */
export function InAppNotice({ note }: { note?: string }) {
  const inApp = useSyncExternalStore(noSubscribe, inMetaApp, () => false);
  // The account is asked for only here, in those apps, not on every visit to the page.
  return inApp ? <VisitorNotice note={note} /> : null;
}

function VisitorNotice({ note }: { note?: string }) {
  const account = useAccount();
  // "manual": the clipboard refused (or there is none), so the address is shown to select by hand.
  const [state, setState] = useState<{ kind: "idle" | "copied" } | { kind: "manual"; url: string }>({ kind: "idle" });
  if (account === undefined || account?.user) return null;

  const copy = async () => {
    const url = window.location.href;
    try {
      await navigator.clipboard.writeText(url);
      setState({ kind: "copied" });
    } catch {
      setState({ kind: "manual", url });
    }
  };

  return (
    <aside className={s.notice} aria-label="앱 안 브라우저 안내">
      <p className={s.text}>{IN_APP_NOTICE}</p>
      {note ? <p className={s.text}>{note}</p> : null}
      <button type="button" className={s.copy} onClick={() => void copy()}>
        {state.kind === "copied" ? "복사했어요" : "주소 복사"}
      </button>
      {state.kind === "manual" ? (
        <label className={s.manual}>
          <span>주소를 길게 눌러 복사해 주세요</span>
          <input className={s.field} type="url" readOnly value={state.url} onFocus={(e) => e.currentTarget.select()} />
        </label>
      ) : null}
    </aside>
  );
}
