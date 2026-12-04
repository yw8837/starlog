import { useEffect, useRef, useState } from "react";
import { isApp } from "@/lib/app/bridge";
import { appGoogleSignIn } from "@/lib/app/googleSignIn";
import { isInAppBrowser } from "@/lib/inApp";
import { withQuery } from "./returnTo";

export type LoginProvider = "kakao" | "google";

/**
 * What a sign-in panel does, whatever it says (the Korean LoginPanel, the English GoogleFirstPanel; plan 2026-12-02
 * Stage 1.6). The age box must be ticked first (`confirmAge`; a tap before it sets `showError` and focuses `checkbox`);
 * a same-origin POST (/api/auth/age) then hands back that provider's start URL with a signed 5-minute token for it, and
 * `start` goes there (the Starlog app signs in to Google natively). `failure`: the ?login= flag of a start that failed
 * here (busy, unavailable, or the app's). `inApp`: an app's browser, where Google refuses to sign in.
 */
export function useLoginStart(next: string, navigate: (url: string) => void) {
  const [adult, setAdult] = useState(false);
  const [showError, setShowError] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const checkbox = useRef<HTMLInputElement>(null);
  // Google refuses apps' browsers (api/auth/google/start): say so before the tap.
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(isInAppBrowser(navigator.userAgent)), []);

  const confirmAge = (checked: boolean) => {
    setAdult(checked);
    if (checked) setShowError(false);
  };

  const start = async (provider: LoginProvider) => {
    if (!adult) {
      setShowError(true);
      checkbox.current?.focus();
      return;
    }
    try {
      const res = await fetch("/api/auth/age", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ageConfirmed: true, returnTo: next, ...(provider === "google" ? { provider } : {}) }),
      });
      const body = res.ok ? ((await res.json()) as { url?: unknown }) : null;
      if (typeof body?.url === "string" && provider === "google" && isApp()) return void signInInApp(body.url);
      if (typeof body?.url === "string") return navigate(body.url);
      setFailure(res.status === 429 ? "busy" : "unavailable");
    } catch {
      setFailure("unavailable");
    }
  };

  /**
   * The Starlog app: Google's web sign-in must not run in a WebView, so the app signs in (lib/app/googleSignIn.ts) with the
   * age token the start URL carries, and comes back as the web flow's redirect does (?login=ok, so a reading resumes).
   */
  const signInInApp = async (startUrl: string) => {
    const age = new URL(startUrl, window.location.origin).searchParams.get("age") ?? "";
    const result = await appGoogleSignIn({ returnTo: next, age });
    if (result.ok) return navigate(withQuery(result.returnTo ?? next, { login: "ok" }));
    if (result.flag) setFailure(result.flag);
  };

  return { adult, confirmAge, showError, failure, checkbox, inApp, start };
}
