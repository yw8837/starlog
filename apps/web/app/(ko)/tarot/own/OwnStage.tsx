"use client";

import { getCard, TEMPLATES } from "@starlog/core";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CardNoteView } from "@/components/own-cards/CardNoteView";
import { CardPicker } from "@/components/own-cards/CardPicker";
import { CardScanner } from "@/components/own-cards/CardScanner";
import { SpreadChip, useFlowSpread } from "@/components/tarot/DeepSpreadGate";
import { slotColumns } from "@/components/tarot/DeckDraw";
import { Stepper } from "@/components/tarot/Stepper";
import { TarotCard } from "@/components/tarot/TarotCard";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import { Segmented } from "@/components/ui/Segmented";
import { spreadResultHref, summarizeFlow, useFlowState, type LaidCard } from "@/lib/flowState";
import { builderHref, LOGIN_AHEAD, situationHref } from "@/lib/freshStart";
import type { CardNotes } from "@/lib/ownCards/types";
import { PREMIUM } from "@/lib/premium/products";
import { describeApiError, type ErrorView } from "@/lib/reading/errors";
import { postJson } from "@/lib/reading/api";
import type { DrawResponse } from "@/lib/reading/types";
import f from "../flow.module.css";
import s from "./OwnStage.module.css";

type Open = { kind: "scan" | "pick" | "card"; slot: number } | null;

/**
 * Step 2 of the tarot flow for cards drawn from the visitor's own deck (내 카드로 보기): one place per position of the
 * spread, filled by the camera, a photo or by name, changed as often as they like, then read like any other draw. What
 * was laid stays in the flow, so a refresh or a step back loses nothing.
 */
export function OwnStage({ notes }: { notes: CardNotes }) {
  const router = useRouter();
  const { flow, setFlow } = useFlowState();
  const summary = summarizeFlow(flow);
  const { spread, gate } = useFlowSpread(flow, setFlow);
  const [open, setOpen] = useState<Open>(null);
  const [dealing, setDealing] = useState(false);
  const [error, setError] = useState<ErrorView | null>(null);
  const own = Boolean(flow?.own);
  // The camera knows the 1909 pictures only: Starlog cards are named by hand.
  const byHand = flow?.own === "starlog";
  const fill = byHand ? "pick" : "scan";
  // Where the keyboard goes once a card's window has closed: the place just dealt with, or the way on when all are laid.
  const slots = useRef<HTMLOListElement>(null);
  const footer = useRef<HTMLDivElement>(null);
  const from = useRef<number | null>(null);
  const full = Boolean(flow?.laid?.length) && flow!.laid!.every(Boolean);
  // Left while the cards are on their way: the answer must not pull the visitor to the result.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => void (here.current = false);
  }, []);
  useEffect(() => {
    if (open) return void (from.current = open.slot);
    if (from.current === null) return;
    const place = full ? footer.current?.querySelector("button") : slots.current?.querySelectorAll("button")[from.current];
    from.current = null;
    place?.focus();
  }, [open, full]);

  // A visit without a question goes to the builder; a flow on the screen's own cards draws them there.
  useEffect(() => {
    if (!flow) return;
    if (!summary) router.replace(builderHref({ own: flow.own ?? "rws1909", deep: flow.spread === "deep" }));
    else if (!own) router.replace("/tarot/draw");
  }, [flow, summary, own, router]);

  const stepper = <Stepper step={2} label="내 카드 놓기" backHref={situationHref({ own: flow?.own ?? "rws1909", deep: spread === "deep" })} backLabel="상황 고르기로" />;
  if (!flow || !summary || !own || !spread) {
    return (
      <div className={f.screen}>
        {gate}
        {stepper}
      </div>
    );
  }

  const templateId = spread === "deep" ? "deep-tarot" : summary.template;
  const { positions } = TEMPLATES[templateId];
  // Cards laid for a spread of another size (켈틱 크로스 10장 no longer had, or just chosen) are not this one's.
  const kept = flow.laid?.length === positions.length ? flow.laid : [];
  const laid = positions.map((_, i) => kept[i] ?? null);
  const left = laid.filter((card) => !card).length;
  const taken = laid.flatMap((card) => (card ? [card.cardId] : []));
  const nextEmpty = (cards: (LaidCard | null)[], after: number) => {
    const order = [...cards.keys()].map((i) => (after + 1 + i) % cards.length);
    return order.find((i) => !cards[i]);
  };

  /** Lays (or takes away) a card; the draw made from the earlier cards goes with it. */
  const lay = (slot: number, card: LaidCard | null) => {
    const cards = laid.map((prev, i) => (i === slot ? card : prev));
    setError(null);
    setFlow((prev) => ({ ...prev, laid: cards, draw: undefined }));
    return cards;
  };
  /** The next empty place opens the same way, so ten cards are laid without going back and forth. */
  const layAndGoOn = (slot: number, card: LaidCard, kind: "scan" | "pick") => {
    const next = nextEmpty(lay(slot, card), slot);
    setOpen(next === undefined ? null : { kind, slot: next });
  };

  /** A dialog says it closed after the next one has opened: only the one still asked for is let go. */
  const shut = (kind: "pick" | "card") => setOpen((now) => (now?.kind === kind ? null : now));

  const clear = () => {
    setError(null);
    setFlow((prev) => ({ ...prev, laid: undefined, draw: undefined }));
  };

  const read = async () => {
    if (left > 0 || dealing) return;
    setDealing(true);
    setError(null);
    const result = await postJson<DrawResponse>("/api/tarot/draw", { templateId, own: laid });
    if (!here.current) return;
    setDealing(false);
    if (!result.ok) return setError(describeApiError(result.error, "tarot-draw"));
    const { cards, drawToken } = result.data;
    setFlow((prev) => ({ ...prev, draw: { templateId, drawToken, cards } }));
    router.push(spreadResultHref(spread));
  };

  const start = nextEmpty(laid, laid.length - 1) ?? 0;
  const many = positions.length > 5;
  const shown = open?.kind === "card" ? laid[open.slot] : null;
  const slotOf = (i: number) => (many ? `${i + 1}. ${positions[i]}` : positions[i]!);

  return (
    <div className={f.screen}>
      {gate}
      {stepper}
      <div className={s.head}>
        {spread === "deep" ? <SpreadChip>{PREMIUM["tarot-deep"].name}</SpreadChip> : null}
        <h1 className={s.question}>{summary.question}</h1>
        <p className={s.lead} role="status">
          {left === positions.length
            ? `질문을 떠올리며 카드를 섞고, ${positions.length}장을 뽑아 순서대로 놓아 주세요`
            : left > 0
              ? `${left}장 남았어요`
              : `직접 뽑은 ${positions.length}장을 이 순서와 방향 그대로 읽어 드려요. 카드를 누르면 바꿀 수 있어요`}
        </p>
      </div>

      <ol ref={slots} className={s.slots} data-many={many ? "" : undefined} style={{ gridTemplateColumns: `repeat(${slotColumns(positions.length)}, minmax(0, 1fr))` }}>
        {laid.map((card, i) => {
          const name = card ? getCard(card.cardId).names.ko : null;
          const side = card?.orientation === "reversed" ? "역방향" : "정방향";
          return (
            <li key={positions[i]}>
              <button
                type="button"
                className={s.slot}
                disabled={dealing}
                data-next={!card && i === start ? "" : undefined}
                aria-label={card ? `${slotOf(i)}: ${name} ${side}. 눌러서 보거나 바꾸기` : `${slotOf(i)}: 비어 있음. 카드 ${byHand ? "고르기" : "비추기"}`}
                onClick={() => setOpen({ kind: card ? "card" : fill, slot: i })}
              >
                <span className={s.position}>{slotOf(i)}</span>
                {card ? (
                  <TarotCard cardId={card.cardId} orientation={card.orientation} faceUp size={many ? "sm" : "md"} deck={flow.own} className={s.card} />
                ) : (
                  <span className={s.empty}>
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true" focusable="false">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                )}
                <span className={s.name}>{name}</span>
              </button>
            </li>
          );
        })}
      </ol>

      {left === positions.length ? (
        <ul className={s.tips}>
          {byHand ? (
            <>
              <li>카드는 뽑은 방향 그대로 두세요. 내 쪽에서 봤을 때 그림이 거꾸로면 역방향이에요.</li>
              <li>카드 아래쪽에 적힌 이름이나 위쪽 번호로 찾으면 돼요.</li>
              <li>풀이는 스타로그 카드 그림을 기준으로 해요.</li>
            </>
          ) : (
            <>
              <li>카드는 뽑은 방향 그대로 두고, 휴대폰은 똑바로 세워서 비춰 주세요. 내 쪽에서 봤을 때 그림이 거꾸로면 역방향이에요.</li>
              {many ? <li>켈틱 크로스는 카드가 겹쳐요. 한 장씩 비춘 다음 자리에 놓아 주세요.</li> : null}
              <li>라이더 웨이트 그림의 덱은 카메라가 알아봐요. 그림이 다른 덱은 이름으로 고르면 돼요.</li>
              <li>풀이는 1909년 원판 그림을 기준으로 해요.</li>
            </>
          )}
        </ul>
      ) : null}

      <div ref={footer} className={f.footer}>
        {error ? (
          <div className={s.error} role="alert">
            <p>{error.title}</p>
            {error.body ? <p>{error.body}</p> : null}
          </div>
        ) : null}
        {left === 0 ? (
          <>
            <Button block onClick={() => void read()} disabled={dealing} trailing="→">
              {error ? "다시 시도" : "이 카드로 풀이 보기"}
            </Button>
            <p className={s.sent}>{LOGIN_AHEAD}</p>
            <p className={s.sent}>{byHand ? null : "영상과 사진은 보내지 않아요. "}풀이에는 카드와 방향, 고른 질문과 상황, 메모, 이 기기에 남은 지난 풀이 요약을 써요.</p>
          </>
        ) : byHand ? (
          <Button block onClick={() => setOpen({ kind: "pick", slot: start })}>
            이름으로 고르기
          </Button>
        ) : (
          <>
            <Button block onClick={() => setOpen({ kind: "scan", slot: start })}>
              카메라로 비추기
            </Button>
            <div className={s.other}>
              <Button variant="ghost" size="md" block onClick={() => setOpen({ kind: "pick", slot: start })}>
                이름으로 고르기
              </Button>
            </div>
          </>
        )}
        {left < positions.length ? (
          <div className={s.other}>
            <Button variant="ghost" size="md" block disabled={dealing} onClick={clear}>
              모두 비우고 다시 놓기
            </Button>
          </div>
        ) : null}
      </div>

      {open?.kind === "scan" ? (
        <CardScanner
          notes={notes}
          position={positions[open.slot]}
          progress={`${open.slot + 1}/${positions.length}`}
          taken={taken}
          acceptLabel="이 자리에 놓기"
          onAccept={(card) => layAndGoOn(open.slot, card, "scan")}
          onClose={() => setOpen(null)}
        />
      ) : null}
      <CardPicker
        open={open?.kind === "pick"}
        onClose={() => shut("pick")}
        notes={notes}
        deck={flow.own}
        title={open ? `${positions[open.slot]} · 카드 고르기` : "카드 고르기"}
        taken={taken}
        onPick={(cardId) => {
          if (!open) return;
          // Its sheet opens next: a card named by hand still needs its direction said.
          lay(open.slot, { cardId, orientation: "upright" });
          setOpen({ kind: "card", slot: open.slot });
        }}
      />
      <Modal open={shown !== null && shown !== undefined} onClose={() => shut("card")} labelledBy="laid-card-title">
        {shown && open ? (
          <div className={s.sheet}>
            <p className={s.sheetPosition}>{positions[open.slot]}</p>
            <h2 id="laid-card-title" className={s.sheetName}>
              {getCard(shown.cardId).names.ko}
            </h2>
            <Segmented
              label="카드 방향"
              value={shown.orientation}
              onChange={(orientation) => lay(open.slot, { ...shown, orientation })}
              options={[
                { value: "upright", label: "정방향" },
                { value: "reversed", label: "역방향" },
              ]}
            />
            <CardNoteView orientation={shown.orientation} note={notes[shown.cardId]!} wordsOnly={byHand} />
            <Button
              block
              onClick={() => {
                const next = nextEmpty(laid, open.slot);
                setOpen(next === undefined ? null : { kind: "pick", slot: next });
              }}
            >
              {left > 0 ? "다음 카드" : "확인"}
            </Button>
            <Button
              variant="ghost"
              size="md"
              block
              onClick={() => {
                lay(open.slot, null);
                setOpen({ kind: fill, slot: open.slot });
              }}
            >
              다른 카드로 바꾸기
            </Button>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
