import type { Metadata } from "next";
import { BondsHomeRow } from "@/components/bonds/BondsHomeRow";
import { DeckNewsLine } from "@/components/deckNews/DeckNewsLine";
import { GradeLine, HomeFaq, HomeGuide, HomeHook, HomeIntro, KeywordLine, ManseryeokLine, MyCardsLine, QuickCards, SajuEntry, TarotEntry } from "@/components/home/HomeEntries";
import { HomeTopBar } from "@/components/home/HomeTopBar";
import { HomeSetLine, HomeYearBanner, OpeningNotice } from "@/components/home/HomeYearBanner";
import { JsonLd } from "@/components/seo/JsonLd";
import { Footer } from "@/components/layout/Footer";
import { TabBar } from "@/components/layout/TabBar";
import { NightSky } from "@/components/sky/NightSky";
import { WorryBoard, WorryTools } from "@/components/worries/WorryCards";
import { SITE } from "@/lib/config";
import { websiteJsonLd } from "@/lib/jsonld";
import { HOME_DESCRIPTION, pageMetadata } from "@/lib/seo";
import s from "./page.module.css";

// The layout's default title (HOME_TITLE) with the home's own description, canonical and og:url.
export const metadata: Metadata = pageMetadata({ description: HOME_DESCRIPTION, path: "/" });

/**
 * Home, the same for every visitor, in reading order (spec 2026-11-11 entry funnel renewal 3.1): the one hook (타로로's
 * question, the only gold button, to 지금의 한 장); the 오픈 기념 line and the 2027 line; 타로 보기 and 사주 보기 (ivory and
 * hanji) with their characters; the 사주 등급 line; the 2027 키워드 line; the two free quick cards; who reads what; 별자리 인연 (while
 * SITE.features.bonds is on); the guide; four FAQ questions.
 * Desktop keeps that order: the hook full width, 타로 | 사주 side by side, the rest full width.
 * With the worry catalog on (SITE.features.worries, spec 2026-11-26 §5.4): the hook, the 오픈 기념 line, the 2027 line (above
 * the 고민 판 since 2026-12-22), the 고민 판 in place of the two big cards, the 2027 set line, the 사주 등급 line, the 2027 키워드 line, the quick cards, 도구로 바로 보기 (타로 3장 보기 · 사주 보기),
 * who reads what, 별자리 인연, the guide, the FAQ. Off, the home is the one above.
 */
export default function HomePage() {
  const worries = SITE.features.worries;
  return (
    <div className="page-shell with-tabbar">
      <NightSky constellation />
      <TabBar active="home" />
      <main className={`page-col page-wide ${s.home}`}>
        {/* The site's name for search (스타로그 / Starlog): on the home, where Google reads it. */}
        <JsonLd data={websiteJsonLd()} />
        <HomeTopBar />
        <HomeHook />
        {/* Sales 2026-11-10 item 5: 오픈 기념 무료 until 11월 30일 (by the browser's clock), and the 2027 신년운세 banner where it is on
            sale, as one line under the hook (spec 2026-11-11 Q3 default: still on the first screen). */}
        <OpeningNotice />
        <HomeYearBanner />
        {worries ? <WorryBoard /> : null}
        <HomeSetLine />

        {/* Rows are auto-placed: a row with nothing to show leaves no gap behind. */}
        <div className={s.grid}>
          {worries ? null : (
            <>
              <div className={s.tarot}>
                <TarotEntry />
              </div>
              <div className={s.saju}>
                <SajuEntry />
              </div>
            </>
          )}
          {/* The free 사주 등급 card: right under 사주 보기 where the two big cards show, the first thin line otherwise. */}
          <div className={s.wide}>
            <GradeLine />
          </div>
          <div className={s.wide}>
            <KeywordLine />
          </div>
          <div className={s.wide}>
            <MyCardsLine />
          </div>
          <div className={s.wide}>
            <ManseryeokLine />
          </div>
          {/* 덱 소식 신청, from its opening day (owner 2026-12-25). */}
          <DeckNewsLine className={s.wide} />
          <div className={s.wide}>
            <QuickCards />
          </div>
          {worries ? (
            <div className={s.wide}>
              <WorryTools />
            </div>
          ) : null}
          <div className={s.wide}>
            <HomeIntro />
          </div>
          {/* 지난 풀이 돌아보기 lives in 내 정보 now (owner 2026-10-20). The one premium row is the 2027 line above (owner 2026-11-10); the rest starts from the tarot bridge and the saju list. */}
          {/* Row 4, 별자리 인연: renders nothing until this device's state is loaded (no empty gap). */}
          {SITE.features.bonds ? <BondsHomeRow className={s.wide} /> : null}
        </div>

        <HomeGuide />
        <HomeFaq />
      </main>
      <Footer />
    </div>
  );
}
