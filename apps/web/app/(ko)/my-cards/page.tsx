import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { BackLink } from "@/app/(ko)/birth-card/BackLink";
import { DeckNewsLine } from "@/components/deckNews/DeckNewsLine";
import { Footer } from "@/components/layout/Footer";
import { CardNoteView } from "@/components/own-cards/CardNoteView";
import { MyCardsGuide } from "@/components/own-cards/MyCardsGuide";
import { TarotCard } from "@/components/tarot/TarotCard";
import { InAppNotice } from "@/components/ui/InAppNotice";
import { NightSky } from "@/components/sky/NightSky";
import { SITE } from "@/lib/config";
import { evidenceHighlights, evidenceHref } from "@/lib/evidence";
import { MY_CARDS_PATH } from "@/lib/freshStart";
import { CARD_NOTES } from "@/lib/ownCards/notes";
import { pageMetadata } from "@/lib/seo";
import Link from "next/link";
import { TryScan } from "./TryScan";
import s from "./my-cards.module.css";

export const metadata: Metadata = pageMetadata({
  title: "내 타로 카드로 보기 · 카메라로 비추면 읽어 드려요",
  description:
    "집에 있는 라이더 웨이트 타로 카드를 휴대폰 카메라로 비추면 카드 위에 이름이 뜨고, 뜻과 그림에서 먼저 볼 곳도 바로 볼 수 있어요. 직접 뽑은 카드 3장이나 10장으로 내 질문의 풀이까지 볼 수 있어요.",
  path: MY_CARDS_PATH,
});

/** The card of the example: one everybody knows, with two things to look at far apart. */
const EXAMPLE = "major-00-fool";

/** 내 카드로 보기's public page: what the camera does, tried at once without a login, then the way to a full reading. */
export default function MyCardsPage() {
  if (!SITE.features.ownCards) redirect("/tarot/start");
  const note = CARD_NOTES[EXAMPLE]!;
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={17} />
      <main className={`page-col ${s.screen}`}>
        <BackLink href="/" label="홈으로" />
        <InAppNotice note="여기서는 카메라가 막힐 수도 있어요. 사진이나 카드 이름으로는 볼 수 있어요." />
        <header className={s.intro}>
          <h1 className={s.title}>내 타로 카드를 비추면 바로 읽어 드려요</h1>
          <p className={s.lead}>직접 섞고 뽑은 카드에 카메라를 대 보세요. 카드 위에 이름과 먼저 볼 곳이 표시되고, 뜻은 바로 아래에서 읽을 수 있어요.</p>
        </header>

        <TryScan notes={CARD_NOTES} />

        <figure className={s.example}>
          <div className={s.table}>
            <div className={s.card}>
              <TarotCard cardId={EXAMPLE} faceUp size="lg" deck="rws1909" alt="바보 타로 카드. 카메라가 알아본 모습" className={s.face} />
              <span className={s.corners} aria-hidden="true" />
              {note.look.map(({ see, at }, i) => (
                <span key={see} className={s.pin} style={{ left: `${at![0] * 100}%`, top: `${at![1] * 100}%` }} aria-hidden="true">
                  {i + 1}
                </span>
              ))}
            </div>
          </div>
          <figcaption className={s.note}>
            <p className={s.noteName}>바보 · 정방향</p>
            <CardNoteView orientation="upright" note={note} numbered />
          </figcaption>
        </figure>

        <section className={s.basis} aria-labelledby="my-cards-basis">
          <h2 id="my-cards-basis" className={s.h2}>
            무엇을 근거로 읽나요
          </h2>
          <ul className={s.facts}>
            {evidenceHighlights()
              .slice(0, 2)
              .map((fact) => (
                <li key={fact.label}>
                  <strong>{fact.value}</strong>
                  <span>{fact.label}</span>
                </li>
              ))}
          </ul>
          <p>카드마다 이 덱을 만든 웨이트가 1910년에 쓴 해설서의 문장과 쪽수를 함께 보여 드려요. 쪽수는 1922년 재쇄본 기준이고, 원전 스캔에서 직접 찾아볼 수 있어요.</p>
          <Link href={evidenceHref("tarot")} className={s.more}>
            근거 전체 보기
          </Link>
        </section>

        <MyCardsGuide />
        <DeckNewsLine />
      </main>
      <Footer />
    </div>
  );
}
