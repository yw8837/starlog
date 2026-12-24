import type { Metadata } from "next";
import { BackLink } from "@/app/(ko)/birth-card/BackLink";
import { Footer } from "@/components/layout/Footer";
import { ManseryeokGuide } from "@/components/seo/toolGuides";
import { NightSky } from "@/components/sky/NightSky";
import { InAppNotice } from "@/components/ui/InAppNotice";
import { pagePreview } from "@/lib/og/pages";
import { pageMetadata } from "@/lib/seo";
import { ManseryeokView } from "./ManseryeokView";
import s from "./manseryeok.module.css";

export const metadata: Metadata = pageMetadata({
  title: "무료 만세력 · 내 사주 여덟 글자 보기",
  description: "생일과 태어난 시를 넣으면 사주 여덟 글자, 십성, 지장간, 오행, 대운을 바로 보여 드려요. 태어난 곳의 경도와 서머타임, 절기 시각까지 계산하고 로그인 없이 무료예요.",
  path: "/manseryeok",
  image: pagePreview("manseryeok"),
});

/** 무료 만세력: the chart is computed in the browser (ManseryeokView); the server's HTML is the title, the fields and the guide. */
export default function ManseryeokPage() {
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={28} />
      <main className={`page-col ${s.screen}`}>
        <InAppNotice />
        <BackLink href="/" label="홈으로" />
        <header className={s.intro}>
          <h1 className={s.title}>무료 만세력</h1>
          <p className={s.lead}>로그인 없이 내 사주 여덟 글자를 바로 봐요. 태어난 곳과 그때의 표준시까지 맞춰 계산해요.</p>
        </header>
        <ManseryeokView />
        <ManseryeokGuide />
      </main>
      <Footer />
    </div>
  );
}
