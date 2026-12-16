"use client";

import type { GradeLetter } from "@starlog/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { SITE } from "@/lib/config";
import { enOrigin } from "@/lib/i18n/enHost";
import { hrefIn } from "@/lib/i18n/scope";
import { isInAppBrowser } from "@/lib/inApp";
import { GRADE_NICKNAME_EN } from "@/lib/sajuGrade.en";
import { gradeSlug } from "@/lib/sajuGrade";
import { useCopy } from "@/lib/useCopy";
import { GRADE_SCREEN_EN, tEn } from "./gradeCopy.en";
import s from "./grade.en.module.css";

const noSubscribe = () => () => {};

type StoryToast = "" | "saved" | "savedNoCopy" | "failed";

/**
 * Sharing my English card (the Korean ShareGrade without Kakao): the address and the picture hold its year and grade only
 * (/en/saju/grade/2026-s). Share is the system sheet where there is one, otherwise the link is copied (and shown to copy by
 * hand when that is refused), as the English birth card's EnShareButton. The story picture is
 * /api/og/saju-grade/<slug>?lang=en&size=story, shared as a file where the device can, otherwise saved and the link copied
 * (components/ui/ShareImageButton.tsx in English). An in-app browser may not save it, so it says how to open the page outside.
 */
export function EnGradeShare({ year, grade, thisYear, site }: { year: number; grade: GradeLetter; thisYear: boolean; site: string }) {
  const c = GRADE_SCREEN_EN.share;
  const inApp = useSyncExternalStore(noSubscribe, () => isInAppBrowser(navigator.userAgent), () => false);
  const slug = gradeSlug(year, grade);
  // On the English host in a build that has one (lib/i18n/enHost.ts), starlog otherwise.
  const url = `${enOrigin() ?? SITE.url}${hrefIn("en", `/saju/grade/${slug}`)}`;
  const text = tEn(thisYear ? c.textNow : c.text, { year: String(year), grade, nickname: GRADE_NICKNAME_EN[grade] });
  const { state, copy } = useCopy();
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const [story, setStory] = useState<StoryToast>("");

  useEffect(() => {
    if (state === "failed") setManual(true);
  }, [state]);

  const share = async () => {
    setManual(false);
    setStory("");
    const data: ShareData = { title: site, text, url };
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

  const shareStory = async () => {
    setBusy(true);
    setStory("");
    setManual(false);
    try {
      const res = await fetch(`/api/og/saju-grade/${slug}?lang=en&size=story`);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const file = new File([blob], `starlog-saju-grade-${slug}-story-en.png`, { type: "image/png" });
      if (typeof navigator.share === "function" && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({ files: [file], text, url });
          return;
        } catch (error) {
          if ((error as { name?: unknown } | null)?.name === "AbortError") return;
        }
      }
      const href = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = href;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(href), 10_000);
      let copied = false;
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        // the picture is saved either way; the link is shown instead
      }
      setStory(copied ? "saved" : "savedNoCopy");
      if (!copied) setManual(true);
    } catch {
      setStory("failed");
    } finally {
      setBusy(false);
    }
  };

  const toast =
    story === "saved" ? c.storySaved : story === "savedNoCopy" ? c.storySavedNoCopy : story === "failed" ? c.storyFailed : state === "copied" ? c.copied : state === "failed" ? c.failed : "";

  return (
    <section className={s.shareRow} aria-label={c.region}>
      <div className={s.shareButtons}>
        <Button variant="secondary" size="md" onClick={share} trailing="↗">
          {c.label}
        </Button>
      </div>
      <Button variant="secondary" block onClick={shareStory} disabled={busy}>
        {busy ? c.storyBusy : c.story}
      </Button>
      <p className={s.toast} role="status" data-shown={toast ? "" : undefined}>
        {toast}
      </p>
      {manual ? (
        <label className={s.manual}>
          <span className={s.manualLabel}>{c.manual}</span>
          <input className={s.manualField} type="url" readOnly value={url} onFocus={(e) => e.currentTarget.select()} />
        </label>
      ) : null}
      <p className={s.shareNote}>{c.private}</p>
      {inApp ? <p className={s.shareNote}>{c.inApp}</p> : null}
    </section>
  );
}
