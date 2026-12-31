"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { Button } from "@/components/ui/Button";
import { SITE } from "@/lib/config";
import type { NowDraw } from "@/lib/decisionDraw";
import { enPublicPath } from "@/lib/i18n/enHost";
import { useCopy } from "@/lib/useCopy";
import s from "./EnNowShare.module.css";

/** What app/api/share/now answers for an English draw: /en/s/<12 characters>, or /s/<12 characters> on the English host (lib/i18n/enHost.ts). */
const enSharePath = (path: string) => path.startsWith(`${enPublicPath("/s")}/`) && /^[a-z0-9]{12}$/.test(path.slice(enPublicPath("/s").length + 1));

const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
    <path d="M12 15V3.5" />
    <path d="m7.5 8 4.5-4.5L16.5 8" />
    <path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16" />
  </svg>
);

/**
 * Makes (or finds) the English draw's public link (app/api/share/now with locale en): only the card, its side, which line,
 * the Starlog design and whether Taronyang's nickname was shown go; never the question. The full address, or null when it could not
 * be made (the route's own message is Korean, so the page says its own).
 */
async function makeLink(draw: NowDraw, nick: boolean): Promise<string | null> {
  try {
    const res = await fetch("/api/share/now", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ cardId: draw.cardId, orientation: draw.orientation, pick: draw.pick, deck: "starlog", ...(nick ? { nick: true } : {}), locale: "en" }),
    });
    if (!res.ok) return null;
    const { path } = ((await res.json()) ?? {}) as { path?: unknown };
    return typeof path === "string" && enSharePath(path) ? new URL(path, window.location.origin).toString() : null;
  } catch {
    return null;
  }
}

/**
 * Share on the English 지금의 한 장 (plan 2026-12-02 6.3; controller decision: the English page's own control, not the Korean
 * ShareResultButton, lib/share/client.ts or Kakao). The first tap makes the link, then the system share sheet with `text`
 * where there is one, otherwise the link is copied; when the copy is refused too, the link in a field to copy by hand (the
 * English birth card's EnShareButton). The link is made once per draw (a new draw mounts a new control).
 */
export function EnNowShare({ draw, nick, text }: { draw: NowDraw; nick: boolean; text: string }) {
  const t = useT("now");
  const { state, copy } = useCopy();
  const [url, setUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  // The link to copy by hand, once the clipboard refused it (stays until the next try).
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (state === "failed") setManual(true);
  }, [state]);

  const share = async () => {
    setManual(false);
    setError(false);
    let link = url;
    if (!link) {
      setBusy(true);
      link = await makeLink(draw, nick);
      setBusy(false);
      if (!link) {
        setError(true);
        return;
      }
      setUrl(link);
    }
    const data: ShareData = { title: SITE.name, text, url: link };
    if (typeof navigator.share === "function" && (typeof navigator.canShare !== "function" || navigator.canShare(data))) {
      try {
        await navigator.share(data);
        return;
      } catch (failure) {
        // Closing the share sheet is not an error; anything else falls back to copying the link.
        if ((failure as { name?: unknown } | null)?.name === "AbortError") return;
      }
    }
    await copy(link);
  };

  const status = busy ? t("share.making") : error ? t("share.error") : state === "copied" ? t("share.copied") : state === "failed" ? t("share.failed") : "";

  return (
    <div className={s.share}>
      <Button variant="secondary" block onClick={share} disabled={busy} trailing={<ShareIcon />}>
        {t("share.button")}
      </Button>
      <p className={s.note}>{t("share.note")}</p>
      <p className={s.status} role="status">
        {status}
      </p>
      {manual && url ? (
        <label className={s.manual}>
          <span className={s.manualLabel}>{t("share.manual")}</span>
          <input className={s.manualField} type="url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        </label>
      ) : null}
    </div>
  );
}
