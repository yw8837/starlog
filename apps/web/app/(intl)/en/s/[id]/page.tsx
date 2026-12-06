import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { EnFooter } from "@/components/layout/Footer.en";
import { NightSky } from "@/components/sky/NightSky";
import { Button } from "@/components/ui/Button";
import { accountDb } from "@/lib/db";
import { faceImage } from "@/lib/deck";
import { assertEnglishRouted, unroutedEnglishMetadata } from "@/lib/i18n/enRouted";
import { hrefIn } from "@/lib/i18n/scope";
import { getT } from "@/lib/i18n/server";
import { NOINDEX } from "@/lib/seoMeta";
import { enCardLabel, enNickname, findEnNowShare, nowSharePreviewEn } from "@/lib/share/now.en";
import s from "../../now/now.module.css";

/** One lookup per request, shared by the metadata and the page: an English 지금의 한 장 share, or null for anything else. */
const load = cache(async (id: string) => {
  const db = accountDb();
  return db ? findEnNowShare(db, id) : null;
});

/** lib/og/cardsImage.tsx SHARE_OG, the picture /api/og/share/<id> draws (written out: that module draws, this page links). */
const SHARE_IMAGE = { width: 1200, height: 600 } as const;

/**
 * The share's English title (Taroro's call with the nickname, or the card) and its line; out of search like every shared
 * reading, while its link preview still shows (robots noindex only). Anything but an English share: the English 404's title.
 */
export async function generateMetadata({ params }: PageProps<"/en/s/[id]">): Promise<Metadata> {
  const unrouted = unroutedEnglishMetadata();
  if (unrouted) return unrouted;
  const share = await load((await params).id);
  if (!share) {
    const t = getT("en", "common");
    return { title: `${t("notFound.title")} · ${t("site.name")}`, robots: NOINDEX };
  }
  const { title, description } = nowSharePreviewEn(share.payload);
  const image = { url: `/api/og/share/${share.id}`, ...SHARE_IMAGE, alt: title };
  return {
    title,
    description,
    robots: { index: false, follow: false },
    openGraph: { type: "website", url: hrefIn("en", `/s/${share.id}`), title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image.url] },
  };
}

/**
 * A friend's 지금의 한 장 in English (plan 2026-12-02 6.2), app/(ko)/s/[id]'s SharedNowView in English on the English /now
 * page's CSS: the line as the title, that the question stays with the friend, Taroro's nickname when the share carries it,
 * the card on the 1909 face with its English name and why, then Draw yours (/en/now) and home. Only an English share
 * (locale en, lib/share/now.en.ts findEnNowShare): a Korean one, another kind or an unknown address is the English 404.
 * The guard first, like every page here.
 */
export default async function EnSharedPage({ params }: PageProps<"/en/s/[id]">) {
  assertEnglishRouted();
  const share = await load((await params).id);
  if (!share) notFound();
  const { payload } = share;
  const t = getT("en", "now");
  const label = enCardLabel(payload.card);
  const nickname = enNickname(payload);
  const face = faceImage(payload.card.cardId, "sm", "rws1909");
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} />
      <main className="page-col">
        <article className={s.result} aria-labelledby="shared-now-title" data-lean={payload.lean}>
          <p className={`${s.intro} ${s.sub}`}>{t("shared.eyebrow")}</p>
          <div className={s.page}>
            <h1 id="shared-now-title" className={s.answer}>
              {payload.answer}
            </h1>
          </div>
          <p className={s.asked}>{t("shared.note")}</p>
          {nickname ? (
            <section className={s.verdict} aria-labelledby="shared-nick-title">
              <p id="shared-nick-title" className={s.verdictHead}>
                {t("shared.nick")}
              </p>
              <p className={s.typeName}>{nickname}</p>
            </section>
          ) : null}
          <div className={s.drawn}>
            <div className={s.face} role="img" aria-label={label}>
              <img
                src={face}
                srcSet={`${face} 240w, ${faceImage(payload.card.cardId, "lg", "rws1909")} 600w`}
                sizes="112px"
                alt=""
                width={600}
                height={1040}
                draggable={false}
                decoding="async"
                className={payload.card.orientation === "reversed" ? s.upsideDown : undefined}
              />
            </div>
            <div className={s.reading}>
              <p className={s.cardName}>{label}</p>
              <p className={s.why}>{payload.why}</p>
            </div>
          </div>
          <section className={s.verdict} aria-labelledby="shared-try-title">
            <h2 id="shared-try-title" className={s.typeName}>
              {t("shared.tryTitle")}
            </h2>
            <p className={s.typeLine}>{t("shared.tryText")}</p>
            <div className={s.actions}>
              <Button href={hrefIn("en", "/now")} block trailing="→">
                {t("shared.draw")}
              </Button>
              <Button href={hrefIn("en", "/")} variant="ghost" block>
                {t("shared.home")}
              </Button>
            </div>
          </section>
        </article>
      </main>
      {/* The 한국어 link (R7) goes to Korean 지금의 한 장: the Korean /s/<id> would put a Korean page around this English line. */}
      <EnFooter path="/now" />
    </div>
  );
}
