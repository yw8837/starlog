import { getCard } from "@starlog/core";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BackLink } from "@/app/(ko)/birth-card/BackLink";
import { AccordionItem } from "@/components/info/InfoPage";
import { Footer } from "@/components/layout/Footer";
import { NightSky } from "@/components/sky/NightSky";
import { TarotCard } from "@/components/tarot/TarotCard";
import { SITE, won } from "@/lib/config";
import { DECK_DECISION, DECK_HERO, DECK_MORE, DECK_NEWS_PATH, DECK_PRICE_KRW } from "@/lib/deckNews/shared";
import { DECK_NEWS_DATE, deckNewsOpen, koreanDate } from "@/lib/legal";
import { ownerHere } from "@/lib/premium/pageGate";
import { NOINDEX, NOT_FOUND_METADATA, pageMetadata } from "@/lib/seo";
import { DeckNewsCancel } from "./DeckNewsCancel";
import { DeckNewsForm } from "./DeckNewsForm";
import s from "./deck.module.css";

/** Opens at DECK_NEWS_DATE's midnight with no deploy, and to the owner's device before it (lib/legal.ts). */
export const dynamic = "force-dynamic";

const METADATA: Metadata = {
  ...pageMetadata({
    title: "고양이 타로 덱 소식 받기",
    description: "스타로그의 고양이 타로 78장을 실제 카드로 만들지 정하고 있어요. 아직 팔지 않아요. 이메일을 남기면 만들지 말지 정한 결과를 알려 드려요.",
    path: DECK_NEWS_PATH,
  }),
  // A count to decide by, not a page to be found: whoever comes is a visitor of the app or of the owner's posts.
  robots: NOINDEX,
};

export async function generateMetadata(): Promise<Metadata> {
  const now = Date.now();
  return deckNewsOpen(now) || (SITE.features.deckNews && (await ownerHere(now))) ? METADATA : NOT_FOUND_METADATA;
}

const Face = ({ id, className, sizes, lazy = false }: { id: string; className: string; sizes: string; lazy?: boolean }) => (
  <TarotCard cardId={id} faceUp deck="starlog" alt={`${getCard(id).names.ko} 카드 그림`} className={className} imageSizes={sizes} loading={lazy ? "lazy" : undefined} />
);

/** 덱 소식 신청 (owner 2026-12-25): the real art, that it is not on sale, the price in mind, and one address to hear the answer at. */
export default async function DeckNewsPage() {
  const now = Date.now();
  const owner = await ownerHere(now);
  if (!SITE.features.deckNews || !(owner || deckNewsOpen(now))) notFound();
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={29} />
      <main className={`page-col ${s.screen}`}>
        <BackLink href="/" label="홈으로" />
        {deckNewsOpen(now) ? null : <p className={s.owner}>{`운영자 기기에만 보여요. 모두에게는 ${koreanDate(DECK_NEWS_DATE)}에 열려요.`}</p>}

        <figure className={s.hero}>
          <div className={s.fan}>
            {DECK_HERO.map((id, i) => (
              <Face key={id} id={id} className={`${s.fanCard} ${s[`at${i}`]}`} sizes="150px" />
            ))}
          </div>
          <figcaption className={s.ai}>카드 그림은 AI로 만들었어요. 종이 카드로 만들게 되면 몇 장은 고쳐서 다시 만들어요.</figcaption>
        </figure>

        <header className={s.intro}>
          <h1 className={s.title}>고양이 타로 78장, 실제 카드로 나오면 소식 받으실래요?</h1>
          <p className={s.lead}>
            <strong>아직 팔지 않아요.</strong> 예약이나 결제도 받지 않아요. 신청 수를 보고 만들지 정해요.
          </p>
          <p className={s.price}>
            예정 가격 <strong>{won(DECK_PRICE_KRW)}</strong>
            <span>바뀔 수 있고, 배송비는 아직 정하지 않았어요.</span>
          </p>
        </header>

        <DeckNewsForm owner={owner} />
        {/* The app takes no sign-up, so the Google Play data safety form stays as it is; the address in 신청 취소 below is used and not kept (apps/android/store/data-safety.md). */}
        <p className={`app-only ${s.owner}`}>앱에서는 신청을 받지 않아요. 휴대폰 브라우저에서 이 주소를 열면 신청할 수 있어요: starlog.yeolmaeapps.kr/deck</p>

        <section className={s.more} aria-labelledby="deck-more">
          <h2 id="deck-more" className={s.h2}>
            카드 더 보기
          </h2>
          <ul className={s.row} tabIndex={0} aria-label="카드 그림, 옆으로 넘겨 보세요">
            {DECK_MORE.map((id) => (
              <li key={id}>
                <Face id={id} className={s.rowCard!} sizes="132px" lazy />
                <span>{getCard(id).names.ko}</span>
              </li>
            ))}
          </ul>
          <p className={s.sub}>스타로그에서 타로를 볼 때 나오는 그림이에요. 그림은 만드는 동안 달라질 수 있어요.</p>
        </section>

        <section className={s.facts} aria-labelledby="deck-facts">
          <h2 id="deck-facts" className={s.h2}>
            정한 것과 아직 못 정한 것
          </h2>
          <dl>
            <dt>정한 것</dt>
            <dd>메이저 22장과 마이너 56장, 모두 78장. 고양이 타로로와 동물 친구들이 나오는 그림.</dd>
            <dt>아직 못 정한 것</dt>
            <dd>카드 크기와 종이, 뒷면 그림, 상자, 해설서, 배송비, 파는 곳.</dd>
            <dt>만드는 곳</dt>
            <dd>
              스타로그를 운영하는 {SITE.business.name}. 궁금한 점은 <a href={`mailto:${SITE.business.email}`}>{SITE.business.email}</a>
            </dd>
          </dl>
        </section>

        <section className={s.faq} aria-labelledby="deck-faq">
          <h2 id="deck-faq" className={s.h2}>
            자주 묻는 질문
          </h2>
          <AccordionItem title="신청하면 꼭 사야 하나요?">
            <p>아니요. 소식만 받는 신청이에요. 신청할 때 돈을 받지 않고, 나중에 사지 않아도 괜찮아요.</p>
          </AccordionItem>
          <AccordionItem title="만들지 않기로 하면요?">
            <p>{`늦어도 ${DECK_DECISION} 안에 정하고, 만들지 않기로 해도 메일로 알려 드려요. 그 메일을 보낸 뒤 5일 안에 남겨 주신 이메일 주소를 지워요.`}</p>
          </AccordionItem>
          <AccordionItem title="메일은 몇 번 오나요?">
            <p>만들지 정한 결과를 한 번, 만들기로 하면 판매를 시작할 때 한 번 더 보내요. 덱 소식이 아닌 광고는 보내지 않아요.</p>
          </AccordionItem>
        </section>

        <DeckNewsCancel />
      </main>
      <Footer />
    </div>
  );
}
