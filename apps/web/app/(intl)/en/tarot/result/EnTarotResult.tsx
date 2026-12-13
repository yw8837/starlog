"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cardNameIn, positionLabel } from "@starlog/core";
import { methodFor, useFreshAccount } from "@/app/(intl)/en/premium/openMethod";
import { askFollowUpEn, type EnAskResult } from "@/components/followup-en/askFollowUpEn";
import { EnFollowUp } from "@/components/followup-en/EnFollowUp";
import { FOLLOW_UP_TTL_MS } from "@/components/followup-en/followupTtl";
import { EnNotifyForm } from "@/components/notify/NotifyForm.en";
import { Button } from "@/components/ui/Button";
import { CrisisContactsEn } from "@/components/ui/CrisisContacts.en";
import { refreshAccount } from "@/lib/account/client";
import { trackEn, trackEnReadingOpen, trackEnWhenReady } from "@/lib/analytics.en";
import { faceImage } from "@/lib/deck";
import { apiLine } from "@/lib/i18n/apiLine.en";
import { formatMessage } from "@/lib/i18n/format";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type followupCopy from "@/lib/i18n/messages/en/followup.json";
import type notifyCopy from "@/lib/i18n/messages/en/notify.json";
import type tarotCopy from "@/lib/i18n/messages/en/tarot.json";
import { hrefIn } from "@/lib/i18n/scope";
import { postGeneration } from "@/lib/reading/api";
import { drawFor, isOpenedAnswer, questionOf, readingIdOf, requestInput, updateFlow, useEnTarotFlow, type EnDraw, type EnOpened } from "../enTarotFlow";
import f from "../flow.module.css";

export interface EnTarotResultProps {
  copy: (typeof tarotCopy)["result"];
  /** messages/en/pay.json's lines this screen shows */
  pay: { oneTime: string; disclaimer: string; notOnSale: string; held: string };
  /** what the full reading holds (messages/en/lock.json contents.tarot, the one list every tarot lock shows) */
  contents: readonly string[];
  errors: typeof apiCopy;
  /** messages/en/followup.json: the follow-up questions under the opened reading */
  followUpCopy: typeof followupCopy;
  /**
   * follow-up questions a reading opens with: SITE.reading.followUps, what the account copy starts with (lib/storage/chapters.ts);
   * neither /api/tarot/reading's answer nor its (opaque) token says. The server's own cap is limits.followupsPerChapter
   * (BETA_FOLLOWUPS_PER_CHAPTER, default 3); after the first answer the count is the server's `remaining`.
   */
  followUps: number;
  /** the lock's sample (design 4): "Sample reading", whose made-up example it is, and one paragraph; null without one */
  sample: { label: string; setup: string; paragraph: string } | null;
  /** the tarot reading's price, formatted as the English pages show it (lib/intlShownPrice.ts: dollars, or won only with Toss) */
  price: string;
  /** NEXT_PUBLIC_EN_SALES: the buy button at the lock, else the not-on-sale line (and the notify form when `notify`) */
  sales: boolean;
  notify: { copy: typeof notifyCopy; sourcePath: string } | null;
  /** the one next offer under the reading (design 4: Deep tarot after a three-card reading), null while its page is not in the scope */
  offer: { name: string; summary: string; href: string } | null;
  links: { question: string; draw: string; checkout: string; signIn: string };
  /** ?unlock=paid, the checkout's way back: open the reading once when there is a purchase to open it with */
  autoUnlock: boolean;
}

type View = { kind: "idle" } | { kind: "running" } | { kind: "error"; code: string; line: string; care: boolean; urgent: boolean };

const reversedName = (copy: EnTarotResultProps["copy"], cardId: string, orientation: string) =>
  orientation === "reversed" ? copy.reversed.replace("{card}", cardNameIn(cardId, "en")) : cardNameIn(cardId, "en");

function Spread({ draw, copy }: { draw: EnDraw; copy: EnTarotResultProps["copy"] }) {
  return (
    <section aria-labelledby="en-tarot-cards">
      <h2 id="en-tarot-cards" className={f.groupLabel}>
        {copy.cards}
      </h2>
      <ul className={f.spread}>
        {draw.cards.map((card) => {
          const name = reversedName(copy, card.cardId, card.orientation);
          return (
            <li key={card.cardId} className={f.spreadCard}>
              <span className={f.position}>{positionLabel("en", card.position)}</span>
              <div className={f.face} role="img" aria-label={name}>
                <img
                  src={faceImage(card.cardId, "sm", "starlog-en")}
                  srcSet={`${faceImage(card.cardId, "sm", "starlog-en")} 240w, ${faceImage(card.cardId, "lg", "starlog-en")} 600w`}
                  sizes="112px"
                  alt=""
                  width={600}
                  height={1040}
                  draggable={false}
                  decoding="async"
                  className={card.orientation === "reversed" ? f.upsideDown : undefined}
                />
              </div>
              <span className={f.cardName}>{name}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Block({ heading, children }: { heading: string; children: ReactNode }) {
  return (
    <section className={f.card}>
      <h2>{heading}</h2>
      {children}
    </section>
  );
}

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * The follow-up questions under an opened reading, as the Korean tarot reading takes them in its chapter
 * (app/(ko)/chapter/[id]/LocalChapter.tsx): a standard chapter's count for 7 days after it opened, its token's lifetime
 * (FOLLOW_UP_TTL_MS.standard). Each answer hands back the chapter to ask the next one with, kept in the flow with the turns.
 */
function TarotFollowUp({ opened, props }: { opened: EnOpened; props: EnTarotResultProps }) {
  const { followUpCopy: copy, errors } = props;
  const [now] = useState(() => Date.now());
  const ttl = FOLLOW_UP_TTL_MS.standard;
  const closedText =
    now - opened.openedAt >= ttl && opened.remaining > 0 ? formatMessage(copy.expired, { days: Math.round(ttl / DAY_MS) }, "en") : undefined;

  const onAsk = async (question: string): Promise<EnAskResult> => {
    const result = await askFollowUpEn(
      { chapterToken: opened.chapterToken, reading: opened.reading, question, ...(opened.readingId ? { readingId: opened.readingId } : {}) },
      errors,
    );
    if (result.ok || result.closed) {
      updateFlow((prev) => {
        if (!prev.opened || prev.opened.chapterToken !== opened.chapterToken) return prev;
        const next = result.ok
          ? { ...prev.opened, chapterToken: result.chapterToken, remaining: result.remaining, turns: [...prev.opened.turns, { question, answer: result.answer }] }
          : { ...prev.opened, remaining: 0 };
        return { ...prev, opened: next };
      });
    }
    return result;
  };

  return (
    <EnFollowUp
      copy={copy}
      turns={opened.turns}
      remaining={opened.remaining}
      suggestions={opened.reading.followUps ?? []}
      closedText={closedText}
      onAsk={onAsk}
    />
  );
}

/** The reading, design 8: At a glance first, each card's evidence, the sections, the follow-up questions, the disclaimer, then one next offer. No score. */
function Reading({ opened, props }: { opened: EnOpened; props: EnTarotResultProps }) {
  const { copy, pay, offer } = props;
  const { reading, care } = opened;
  return (
    <>
      <section className={`${f.card} ${f.glance}`} aria-labelledby="en-tarot-glance">
        <h2 id="en-tarot-glance" className={f.glanceLabel}>
          {copy.glance}
        </h2>
        <p className={f.verdict}>{reading.verdict}</p>
      </section>
      {care ? <CrisisContactsEn /> : null}
      {reading.cards.map((card) => (
        <Block key={card.cardId} heading={card.heading}>
          <p className={f.position}>{card.position}</p>
          <p>{card.body}</p>
        </Block>
      ))}
      <Block heading={reading.connection.heading}>
        <p>{reading.connection.body}</p>
      </Block>
      <Block heading={reading.timing.heading}>
        <p>{reading.timing.body}</p>
      </Block>
      <Block heading={reading.scenarios.heading}>
        {reading.scenarios.items.map((item, i) => (
          <p key={i}>
            <strong>{item.label}</strong> {item.body}
          </p>
        ))}
      </Block>
      <Block heading={reading.messages.heading}>
        <ul>
          {reading.messages.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
        <p className={f.meta}>{reading.messages.hint}</p>
      </Block>
      <Block heading={reading.avoid.heading}>
        <ul>
          {reading.avoid.items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      </Block>
      <Block heading={reading.alternatives.heading}>
        <p>{reading.alternatives.body}</p>
      </Block>
      <Block heading={reading.action.heading}>
        <p>{reading.action.body}</p>
      </Block>
      <Block heading={reading.observation.heading}>
        <p>{reading.observation.body}</p>
      </Block>
      <TarotFollowUp opened={opened} props={props} />
      {opened.readingId ? (
        <p className={f.meta}>
          <Link href={hrefIn("en", `/chapter/${opened.readingId}`)}>{copy.kept}</Link>
        </p>
      ) : null}
      <p className={f.meta}>{pay.disclaimer}</p>
      {offer ? (
        <section className={f.card} aria-labelledby="en-tarot-offer">
          <p className={f.meta}>{copy.offerLead}</p>
          <h2 id="en-tarot-offer">{offer.name}</h2>
          <p>{offer.summary}</p>
          <div className={f.actions}>
            <Button block variant="secondary" href={offer.href} trailing="→" onClick={() => trackEn("next_offer_click", { item_id: "tarot-deep" })}>
              {copy.offerCta}
            </Button>
          </div>
        </section>
      ) : null}
    </>
  );
}

/**
 * The English three-card result (plan 2026-12-07 task 8.2, design 4 and 8), app/(ko)/tarot/result's paid path only: the
 * question and the dealt cards face up on the Starlog deck in English lettering, then one lock: its contents and price, and
 * one button: "Open my reading" with an English tarot purchase (`paid`, /api/me?locale=en lists English orders only) or the
 * owner pass (`owner`); otherwise the checkout while sales are open (NEXT_PUBLIC_EN_SALES), which signs in and comes back to
 * ?unlock=paid; or the not-on-sale line. The reading comes from POST /api/tarot/reading with `locale: "en"`
 * (lib/api/readingsIntl.ts) and is kept in the flow, so a refresh shows it again (the account keeps its own copy). Errors are
 * worded by code from api.json, never the server's Korean message (design B12); a refusal with care shows the helplines.
 */
export function EnTarotResult(props: EnTarotResultProps) {
  const { copy, pay, contents, errors, sample, price, sales, notify, links, autoUnlock } = props;
  const flow = useEnTarotFlow();
  const { ready, account } = useFreshAccount();
  const [view, setView] = useState<View>({ kind: "idle" });
  const tried = useRef(false);
  const question = questionOf(flow);
  const draw = drawFor(flow);
  // As the premium readings decide it (premium/openMethod.ts): an unheld purchase or one being opened opens it, then the owner pass.
  const method = ready && account ? methodFor(account, "tarot") : null;
  // A purchase held for the operator (a dispute, a refund under review) opens nothing and must not be bought again meanwhile.
  const held = ready && !method && account?.user?.unused.some((lot) => lot.productId === "tarot" && lot.held === true) === true;

  const open = async () => {
    if (!flow || !draw || !method || view.kind === "running") return;
    const input = requestInput(flow);
    if (!input) return;
    setView({ kind: "running" });
    const res = await postGeneration("/api/tarot/reading", { locale: "en", drawToken: draw.drawToken, input, unlock: { method } }, { accept: isOpenedAnswer });
    if (res.ok) {
      const readingId = readingIdOf(res.data.readingId);
      const opened: EnOpened = {
        reading: res.data.reading,
        care: res.data.care === true,
        chapterToken: res.data.chapterToken,
        openedAt: Date.now(),
        turns: [],
        remaining: props.followUps,
        ...(readingId ? { readingId } : {}),
      };
      updateFlow((prev) => (prev.draw?.drawToken === draw.drawToken ? { ...prev, opened } : prev));
      setView({ kind: "idle" });
      // once per reading and browser: its chapter page later does not count it again (review S5)
      trackEnReadingOpen(readingId, "tarot");
      void refreshAccount();
      return;
    }
    const { code } = res.error;
    setView({ kind: "error", code, line: apiLine(errors, code, res.error), care: res.error.care === true, urgent: res.error.urgent === true });
    if (code === "NO_CREDIT" || code === "PAYMENT_REQUIRED" || code === "LOGIN_REQUIRED") void refreshAccount();
  };

  // Back from the checkout: open once, as soon as the purchase shows in the account.
  useEffect(() => {
    if (!autoUnlock || tried.current || !method || !draw || flow?.opened) return;
    tried.current = true;
    void open();
    // `open` reads the same values; listing it would re-run this on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoUnlock, method, draw, flow?.opened]);

  // design 11: the lock is on screen (a question, a draw, no opened reading yet). Not while ?unlock=paid is opening the
  // reading bought (review N1): the account not read yet, or a purchase found and being opened; once that finds none, or the
  // opening fails, the buyer does look at the lock.
  const autoUnlocking = autoUnlock && (!ready || (method !== null && view.kind !== "error"));
  const locked = flow !== undefined && Boolean(question) && Boolean(draw) && !flow.opened && !autoUnlocking;
  useEffect(() => (locked ? trackEnWhenReady("lock_view", { item_id: "tarot" }) : undefined), [locked]);

  if (flow === undefined) return null;

  const header = (
    <header className={f.top}>
      <Link href={links.question} className={f.back}>
        {copy.back}
      </Link>
    </header>
  );

  if (!question || !draw) {
    return (
      <div className={f.screen}>
        {header}
        <div className={f.intro}>
          <p>{question ? copy.noDraw : copy.noQuestion}</p>
          <div className={f.actions}>
            <Button block href={question ? links.draw : links.question}>
              {question ? copy.toDraw : copy.toQuestion}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={f.screen}>
      {header}
      <div className={f.result}>
        <p className={f.asked}>
          {copy.asked}
          <span className={f.askedText}>{question}</span>
        </p>
        <Spread draw={draw} copy={copy} />

        {flow.opened ? (
          <Reading opened={flow.opened} props={props} />
        ) : (
          <section className={f.card} aria-labelledby="en-tarot-lock">
            <h2 id="en-tarot-lock">{copy.lockTitle}</h2>
            <p>{copy.lockLead}</p>
            <ul>
              {contents.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
            {sample ? (
              <figure className={f.sample} aria-labelledby="en-tarot-sample">
                <figcaption id="en-tarot-sample" className={f.glanceLabel}>
                  {sample.label}
                </figcaption>
                <p className={f.meta}>{sample.setup}</p>
                <blockquote>
                  <p>{sample.paragraph}</p>
                </blockquote>
              </figure>
            ) : null}
            <div className={f.actions}>
              {view.kind === "running" ? (
                <p role="status">{copy.writing}</p>
              ) : !ready ? (
                <p role="status">{copy.checking}</p>
              ) : method ? (
                <Button block onClick={() => void open()}>
                  {copy.open}
                </Button>
              ) : held ? (
                <p role="status">{pay.held}</p>
              ) : sales ? (
                <>
                  <Button block href={links.checkout}>
                    {copy.buy.replace("{price}", price)}
                  </Button>
                  <p className={f.meta}>{pay.oneTime}</p>
                </>
              ) : (
                <>
                  <p role="status">{pay.notOnSale}</p>
                  {notify ? <EnNotifyForm copy={notify.copy} errors={errors} productId="tarot" sourcePath={notify.sourcePath} /> : null}
                </>
              )}
              {view.kind === "error" ? (
                <>
                  <p role="alert">{view.line}</p>
                  {view.care ? <CrisisContactsEn urgent={view.urgent} /> : null}
                  {view.code === "LOGIN_REQUIRED" ? (
                    <Button block variant="secondary" href={links.signIn}>
                      {copy.signIn}
                    </Button>
                  ) : null}
                  {view.code === "BAD_TOKEN" ? (
                    <Button block variant="secondary" href={links.draw}>
                      {copy.toDraw}
                    </Button>
                  ) : null}
                </>
              ) : null}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
