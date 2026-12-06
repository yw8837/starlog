"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { Button } from "@/components/ui/Button";
import { useCopy } from "@/lib/useCopy";
import s from "./birthCard.module.css";

const ShareIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" focusable="false">
    <path d="M12 15V3.5" />
    <path d="m7.5 8 4.5-4.5L16.5 8" />
    <path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v6A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5v-6a1.5 1.5 0 0 0-1.5-1.5H16" />
  </svg>
);

/**
 * Share on the English birth card page: components/ui/ShareButton.tsx without Kakao (it imports lib/kakaoShare, which no
 * English page may reach: lib/i18n/enLinks.test.tsx) and with English words. The system share sheet where there is one,
 * otherwise the link is copied and a toast says so; when the copy is refused too, the link in a field to copy by hand.
 * The sheet gets the title, the text and the link, the link once (Android Chrome joins text and url) and never a file.
 */
export function EnShareButton({ title, text, url }: { title: string; text: string; url: string }) {
  const t = useT("birthCard");
  const { state, copy } = useCopy();
  // The link to copy by hand, once the clipboard refused it (stays until the next try).
  const [manual, setManual] = useState(false);

  useEffect(() => {
    if (state === "failed") setManual(true);
  }, [state]);

  const share = async () => {
    setManual(false);
    const data: ShareData = { title, text, url };
    if (typeof navigator.share === "function" && (typeof navigator.canShare !== "function" || navigator.canShare(data))) {
      try {
        await navigator.share(data);
        return;
      } catch (error) {
        // Closing the share sheet is not an error; anything else falls back to copying the link.
        if ((error as { name?: unknown } | null)?.name === "AbortError") return;
      }
    }
    await copy(url);
  };

  const toast = state === "copied" ? t("share.copied") : state === "failed" ? t("share.failed") : "";

  return (
    <>
      <Button variant="secondary" size="md" onClick={share} trailing={<ShareIcon />}>
        {t("share.label")}
      </Button>
      <p className={s.toast} role="status" data-shown={toast ? "" : undefined}>
        {toast}
      </p>
      {manual ? (
        <label className={s.manual}>
          <span className={s.manualLabel}>{t("share.manual")}</span>
          <input className={s.manualField} type="url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        </label>
      ) : null}
    </>
  );
}
