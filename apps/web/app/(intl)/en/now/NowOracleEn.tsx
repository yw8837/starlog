"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { DEFAULT_REVERSAL_RATE, cardNameIn, createDeck, getCard, type DeckState } from "@starlog/core";
import { Cat } from "@/components/characters/Cat";
import { useT } from "@/components/i18n/LocaleProvider";
import { Button } from "@/components/ui/Button";
import { CrisisContactsEn } from "@/components/ui/CrisisContacts.en";
// The English 지금의 한 장 DB, written by scripts/check-decision-db.mjs --locale en. This file is its only importer, so no
// Korean page carries it; and nothing here imports lib/decision.ts or lib/tarotType.ts, so no Korean DB comes along.
import data from "@/lib/decision.en.generated.json";
import { resultEntryEn, trackEn, trackEnWhenReady } from "@/lib/analytics.en";
import { drawNowFrom, type DecisionDb, type NowDraw } from "@/lib/decisionDraw";
import { backImage, faceImage, useDeckPrefs } from "@/lib/deck";
import { hrefIn, inScope } from "@/lib/i18n/scope";
import { nowTypeOf } from "@/lib/nowTypeOf";
import { nowToneIntl } from "@/lib/voice/toneIntl";
import { EnNowShare } from "./EnNowShare";
import s from "./now.module.css";

const DB: DecisionDb = data;

/** English needs about twice the Korean page's 40 characters for the same question. */
const QUESTION_MAX = 80;
/** Face-down cards on the table, each a different card of the shuffled 78 (CardFan's 21). */
const SPREAD = 21;
/** The picked card stays raised on the table for a moment before the answer opens. */
const HOLD_MS = 450;
const BIRTH_CARD_PATH = "/birth-card";
const CHART_PATH = "/saju/chart";

function randomSeed(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
}

const newDeck = () => createDeck(randomSeed(), DEFAULT_REVERSAL_RATE);

const Chevron = () => (
  <svg className={s.chevron} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    <path d="m6 9 6 6 6-6" />
  </svg>
);

/** Corner flourish of the answer page, drawn for the top-left corner and mirrored for the others. */
const Corner = ({ at }: { at: "tl" | "tr" | "bl" | "br" }) => (
  <svg className={s.corner} data-at={at} viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true" focusable="false">
    <path d="M3 37V11a8 8 0 0 1 8-8h26" />
    <path d="M8 30c0-11 6-19 19-22" />
    <path d="M14 20c0-4 3-6 6-6 2.5 0 4 1.6 4 3.6 0 1.8-1.3 3-3 3-1.4 0-2.4-1-2.4-2.3" />
    <circle cx="3" cy="3" r="1.6" fill="currentColor" stroke="none" />
  </svg>
);

/** Crescent moon and a four-point star between two short rules. */
const Emblem = () => (
  <svg className={s.emblem} viewBox="0 0 72 32" aria-hidden="true" focusable="false">
    <path d="M3 16h9M60 16h9" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    <path d="M32 4A12 12 0 0 0 32 28A15 15 0 0 1 32 4Z" fill="currentColor" />
    <path d="M45 9l1.5 4.5L51 15l-4.5 1.5L45 21l-1.5-4.5L39 15l4.5-1.5Z" fill="currentColor" />
  </svg>
);

/**
 * 지금의 한 장 in English (plan 2026-12-02 Stage 3.5), the English page's own component (controller decision 2026-12-06:
 * the Korean NowOracle, its CSS and app/(ko)/now stay untouched). Think of one question (typing it is optional), pick one
 * of 21 face-down cards of a fresh 78-card deck, and the card turns to one line of the English DB with why, on the Starlog
 * deck in its English lettering. The typed question's tone (lib/voice/toneIntl.ts) decides what else shows: Taronyang's nickname for a playful one,
 * the facts only for a heavy one, and for crisis words the card's plain name and the English helplines instead of the
 * line (and no share). Then Share (Stage 6.3, EnNowShare: the draw only goes to /api/share/now), Draw again, and the birth
 * card and chart pages once they are English. Everything else happens in the browser; the question is sent nowhere. `lock`: the
 * page's one lock (components/pay/EnLock, server-rendered), shown under the result only, never before a card is drawn and never on
 * the care screen (plan 2026-12-07 task 8.6, design 4, review N5).
 */
export function NowOracleEn({ instant = false, lock = null, pricing = null }: { instant?: boolean; lock?: ReactNode; /** EnPricingCta, under the result */ pricing?: ReactNode }) {
  const t = useT("now");
  const { back } = useDeckPrefs();
  const [question, setQuestion] = useState("");
  const [deck, setDeck] = useState<DeckState | null>(null);
  const [picked, setPicked] = useState<number | null>(null);
  const [draw, setDraw] = useState<NowDraw | null>(null);
  const [revealed, setRevealed] = useState(false);
  const answerRef = useRef<HTMLHeadingElement>(null);

  // A fresh random deck per visit, made in the browser only.
  useEffect(() => {
    setDeck(newDeck());
  }, []);

  // Picked: hold the raised card a moment, then open the answer.
  useEffect(() => {
    if (!draw || revealed) return;
    const timer = window.setTimeout(() => setRevealed(true), instant ? 0 : HOLD_MS);
    return () => window.clearTimeout(timer);
  }, [draw, revealed, instant]);

  // The answer takes focus once it is there, so it is read out and in view.
  useEffect(() => {
    if (revealed) answerRef.current?.focus();
  }, [revealed]);

  // One free_result_view per answer opened (each draw again opens a new one; only with the visitor's consent).
  useEffect(() => (revealed ? trackEnWhenReady("free_result_view", { tool: "now", entry: resultEntryEn("now") }) : undefined), [revealed]);

  const pick = (index: number) => {
    if (!deck || picked !== null) return;
    setPicked(index);
    setDraw(drawNowFrom(DB, deck, index, Math.random(), "starlog"));
    trackEn("tool_start", { tool: "now" });
  };

  const again = () => {
    setDeck(newDeck());
    setPicked(null);
    setDraw(null);
    setRevealed(false);
    window.scrollTo({ top: 0 });
  };

  const tone = nowToneIntl(question);
  // Crisis words of any tier, or a wish to end one's life or vanish: no line or why, the card's plain name and the helplines.
  const careOnly = tone.tone === "crisis" || tone.tone === "care";
  const nickShown = tone.tone === "spicy";
  const card = draw ? getCard(draw.cardId) : null;
  const name = draw ? cardNameIn(draw.cardId, "en") : "";
  const reversed = draw?.orientation === "reversed";
  const cardLabel = reversed ? t("page.cardReversed", { card: name }) : name;
  // The card as the share text names it: "The Star (reversed)".
  const shareCard = reversed ? t("share.reversed", { card: name }) : name;
  const slug = draw && card ? nowTypeOf(card.element, draw.lean) : null;
  const facts = (polite: boolean) => (card && draw ? t(polite ? "factsPolite" : "facts", { element: t(`element.${card.element}`), lean: t(`lean.${draw.lean}`) }) : "");

  return (
    <div className={s.screen}>
      <header className={s.top}>
        <Link href={hrefIn("en", "/")} className={s.back} aria-label={t("page.back")}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d="M15 5.5 8.5 12l6.5 6.5" />
          </svg>
        </Link>
      </header>

      <div className={s.intro}>
        <h1 className={s.heading}>
          <span className={s.title}>{t("page.title")}</span> <span className={s.sub}>{t("page.sub")}</span>
        </h1>
      </div>

      {!revealed ? (
        <>
          <div className={s.ask}>
            <div className={s.askHead}>
              <label htmlFor="now-question" className={s.label}>
                {t("page.question")}
              </label>
              <span className={s.count} aria-hidden="true">
                {question.length}/{QUESTION_MAX}
              </span>
            </div>
            <input
              id="now-question"
              className={s.input}
              value={question}
              maxLength={QUESTION_MAX}
              onChange={(e) => setQuestion(e.target.value.slice(0, QUESTION_MAX))}
              placeholder={t("page.placeholder")}
              autoComplete="off"
              enterKeyHint="done"
              aria-describedby="now-question-hint"
            />
            <p id="now-question-hint" className={s.hint}>
              {t("page.hint")}
            </p>
          </div>

          <p className={s.status} role="status">
            {deck ? (picked === null ? t("page.pick") : t("page.turning")) : ""}
          </p>

          <div className={s.table} role="group" aria-label={t("page.table", { max: 1, count: SPREAD })}>
            {deck
              ? Array.from({ length: SPREAD }, (_, index) => (
                  <button
                    key={`${deck.seed}-${index}`}
                    type="button"
                    className={s.slot}
                    data-card={index}
                    data-picked={picked === index ? "" : undefined}
                    aria-label={t("page.card", { n: index + 1 })}
                    onClick={() => pick(index)}
                  >
                    <img src={backImage(back, "sm")} alt="" width={600} height={1040} draggable={false} />
                  </button>
                ))
              : null}
          </div>
        </>
      ) : draw && card ? (
        <section className={s.result} aria-label={t("page.result")} data-lean={draw.lean}>
          <p className={s.asked}>
            {question.trim() ? (
              <>
                <span className={s.askedLabel}>{t("page.asked")}</span>
                <span className={s.askedText}>{question.trim()}</span>
              </>
            ) : (
              <span className={s.askedLabel}>{t("page.askedNone")}</span>
            )}
          </p>

          <div className={s.page}>
            <Corner at="tl" />
            <Corner at="tr" />
            <Corner at="bl" />
            <Corner at="br" />
            <Emblem />
            <h2 ref={answerRef} tabIndex={-1} className={s.answer}>
              {careOnly ? cardLabel : draw.answer}
            </h2>
          </div>

          <div className={s.drawn}>
            <div className={s.face} role="img" aria-label={cardLabel}>
              <img
                src={faceImage(draw.cardId, "sm", "starlog-en")}
                srcSet={`${faceImage(draw.cardId, "sm", "starlog-en")} 240w, ${faceImage(draw.cardId, "lg", "starlog-en")} 600w`}
                sizes="112px"
                alt=""
                width={600}
                height={1040}
                draggable={false}
                decoding="async"
                className={reversed ? s.upsideDown : undefined}
              />
            </div>
            {careOnly ? null : (
              <div className={s.reading}>
                <p className={s.cardName}>{cardLabel}</p>
                <p className={s.why}>{draw.why}</p>
              </div>
            )}
          </div>

          {careOnly ? (
            <CrisisContactsEn urgent={tone.crisis === "urgent"} className={s.care} />
          ) : nickShown && slug ? (
            <section className={s.verdict} aria-labelledby="now-verdict-title">
              <p id="now-verdict-title" className={s.verdictHead}>
                {t("page.verdict")}
              </p>
              <div className={s.verdictBody}>
                <Cat outfit="tarot" action="glow" size={64} reactOnTap={false} label={t("page.cat")} />
                <div className={s.verdictText}>
                  <p className={s.typeName}>{t(`types.${slug}.name`)}</p>
                  <p className={s.typeLine}>{t(`types.${slug}.line`)}</p>
                </div>
              </div>
              <p className={s.typeFacts}>{facts(false)}</p>
              <p className={s.typeSource}>{t("page.verdictSource")}</p>
            </section>
          ) : (
            <p className={s.factsOnly}>{facts(true)}</p>
          )}

          {/* Share (Stage 6.3): never on the care screen; the nickname goes only where it showed. */}
          {careOnly ? null : (
            <EnNowShare
              draw={draw}
              nick={nickShown && slug !== null}
              text={nickShown && slug ? t("share.nickname", { name: t(`types.${slug}.name`), card: shareCard }) : t("share.cardOnly", { card: shareCard })}
            />
          )}

          <div className={s.actions}>
            <Button block onClick={again}>
              {t("page.again")}
            </Button>
            {inScope("en", BIRTH_CARD_PATH) ? (
              <Button variant="secondary" block href={hrefIn("en", BIRTH_CARD_PATH)} trailing="→">
                {t("page.birthCard")}
              </Button>
            ) : null}
            {inScope("en", CHART_PATH) ? (
              <Button variant="secondary" block href={hrefIn("en", CHART_PATH)} trailing="→">
                {t("page.chart")}
              </Button>
            ) : null}
          </div>

          {careOnly ? null : lock}
        </section>
      ) : null}
      {/* The way to /en/pricing (EnPricingCta), right under the result; the lock stays the result's last part. */}
      {draw && card && revealed && !careOnly ? pricing : null}

      <details className={s.about}>
        <summary className={s.aboutToggle}>
          <span>{t("about.title")}</span>
          <Chevron />
        </summary>
        <ul className={s.aboutList}>
          <li>{t("about.lines")}</li>
          <li>{t("about.pick")}</li>
          <li>{t("about.lean")}</li>
          <li>{t("about.free")}</li>
          <li>{t("about.expert")}</li>
        </ul>
      </details>
    </div>
  );
}
