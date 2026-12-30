import { CARDS } from "@starlog/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/app/(ko)/birth-card/BackLink";
import { Footer } from "@/components/layout/Footer";
import { NightSky } from "@/components/sky/NightSky";
import { TarotCard } from "@/components/tarot/TarotCard";
import { Button } from "@/components/ui/Button";
import { cardMeaning, type CardSide } from "@/lib/cardMeaning";
import { CARD_PATH, cardGroup, cardPath } from "@/lib/cardPath";
import { SITE } from "@/lib/config";
import { LOGIN_AHEAD, OWN_STARLOG_HREF } from "@/lib/freshStart";
import { guideHref } from "@/lib/hosts";
import { CARD_GROUPS } from "@/lib/ownCards/search";
import { NOINDEX_FOLLOW, NOT_FOUND_METADATA, pageMetadata } from "@/lib/seo";
import s from "../card.module.css";

/** Built ahead, and rendered on demand when the built copy cannot be read, as /birth-card/<card> is (its note says why). */
export const dynamicParams = true;

export function generateStaticParams() {
  return CARDS.map((card) => ({ id: card.id }));
}

export async function generateMetadata({ params }: PageProps<"/card/[id]">): Promise<Metadata> {
  const found = cardMeaning((await params).id);
  if (!found) return NOT_FOUND_METADATA;
  const { card, words } = found;
  const name = card.names.ko;
  return {
    ...pageMetadata({
      title: `${name} 카드 뜻 · 정방향과 역방향`,
      description: `스타로그 타로 ${name} 카드의 뜻이에요. 핵심 낱말은 ${words.join(", ")}. 정방향과 역방향 뜻, 그림에서 볼 곳을 함께 적었어요.`,
      path: cardPath(card.id),
      image: { url: `/cards/starlog/${card.id}.webp`, width: 600, height: 1040, alt: `${name} 타로 카드` },
    }),
    // One template for 78 cards, whose long articles are the guide's: those are what search lists.
    robots: NOINDEX_FOLLOW,
  };
}

function Side({ id, title, side }: { id: string; title: string; side: CardSide }) {
  return (
    <section className={s.panel} aria-labelledby={id}>
      <h2 id={id} className={s.h2}>
        {title}
      </h2>
      <p className={s.line}>{side.line}</p>
      {side.note ? <p className={s.sub}>{side.note}</p> : null}
      <ul className={s.points}>
        {side.points.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </section>
  );
}

/** One card's meaning, the same for whoever opens it: no login, nothing generated, all from the knowledge base. */
export default async function CardMeaningPage({ params }: PageProps<"/card/[id]">) {
  const found = cardMeaning((await params).id);
  if (!found) notFound();
  const { card, words, upright, reversed, look, guide } = found;
  const name = card.names.ko;
  const group = cardGroup(card);
  const at = CARDS.findIndex((each) => each.id === card.id);
  const beside = [CARDS[at - 1], CARDS[at + 1]];
  return (
    <div className="page-shell">
      <NightSky fixed moon={false} seed={41} />
      <main className={`page-col ${s.screen}`}>
        <BackLink href={`${CARD_PATH}#${group}`} label="카드 찾기로" />

        <header className={s.head}>
          <p className={s.sub}>
            {card.suit ? `마이너 아르카나 · ${CARD_GROUPS.find(({ value }) => value === group)!.label}` : `메이저 아르카나 ${card.number}번 · ${card.roman}`}
          </p>
          <h1 className={s.title}>{name}</h1>
          <TarotCard cardId={card.id} faceUp deck="starlog" size="lg" alt={`${name} 타로 카드`} imageSizes="200px" loading="eager" className={s.big} />
          <h2 className={s.sub}>핵심 낱말</h2>
          <p className={s.words}>{words.join(" · ")}</p>
        </header>

        <div className={s.sides}>
          <Side id="card-upright" title="정방향" side={upright} />
          <Side id="card-reversed" title="역방향" side={reversed} />
        </div>

        <section className={s.panel} aria-labelledby="card-look">
          <h2 id="card-look" className={s.h2}>
            그림에서 볼 곳
          </h2>
          <ul className={s.look}>
            {look.map(({ see, means }) => (
              <li key={see}>
                <span>{see}</span>
                {means ? <span className={s.means}>{means}</span> : null}
              </li>
            ))}
          </ul>
        </section>

        {SITE.features.ownCards ? (
          <div className={s.actions}>
            <Button href={OWN_STARLOG_HREF} block trailing="→">
              뽑은 카드로 내 질문 읽기
            </Button>
            <p className={s.sub}>질문을 고르고 뽑은 카드를 놓으면 그 카드로 읽어요. {LOGIN_AHEAD}</p>
          </div>
        ) : null}

        <a href={guideHref(`/guide/${guide.slug}`)} className={s.guide}>
          가이드에서 더 읽기: {guide.title}
        </a>

        <nav className={s.beside} aria-label="앞뒤 카드">
          {beside.map((other, i) =>
            other ? (
              <Link key={other.id} href={cardPath(other.id)} prefetch={false} rel={i === 0 ? "prev" : "next"}>
                <span className={s.sub}>{i === 0 ? "앞 카드" : "다음 카드"}</span>
                {other.names.ko}
              </Link>
            ) : (
              <span key={i} />
            ),
          )}
        </nav>
      </main>
      <Footer />
    </div>
  );
}
