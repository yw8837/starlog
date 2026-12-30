import type { Metadata } from "next";
import { BackLink } from "@/app/(ko)/birth-card/BackLink";
import { Footer } from "@/components/layout/Footer";
import { NightSky } from "@/components/sky/NightSky";
import { CARD_PATH } from "@/lib/cardPath";
import { CARD_NOTES } from "@/lib/ownCards/notes";
import { pageMetadata } from "@/lib/seo";
import { CardFinder } from "./CardFinder";
import s from "./card.module.css";

export const metadata: Metadata = pageMetadata({
  title: "카드 번호로 뜻 보기 · 타로 카드 78장",
  description: "뽑은 카드의 이름이나 번호를 넣으면 그 카드의 뜻이 나와요. 스타로그 타로 78장의 핵심 낱말, 정방향과 역방향 뜻, 그림에서 볼 곳을 로그인 없이 무료로 볼 수 있어요.",
  path: CARD_PATH,
});

/** Only the other names go to the browser; the rest of a card's note is its own page's. */
const NAMES = Object.fromEntries(Object.entries(CARD_NOTES).map(([id, { aka }]) => [id, { aka }]));

/**
 * 카드 번호로 뜻 보기: the page the QR on the Starlog cards' box and book opens (lib/cardPath.ts). All 78 cards are in the HTML,
 * so it works before any script, and it says nothing of a sale: the cards are not on one.
 */
export default function CardFinderPage() {
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={41} />
      <main className={`page-col ${s.screen}`}>
        <BackLink href="/" label="홈으로" />
        <header className={s.intro}>
          <h1 className={s.title}>카드 번호로 뜻 보기</h1>
          <p className={s.lead}>카드 위쪽 번호나 아래쪽 이름을 넣어 보세요. 아래 그림에서 바로 골라도 돼요.</p>
        </header>
        <CardFinder names={NAMES} />
      </main>
      <Footer />
    </div>
  );
}
