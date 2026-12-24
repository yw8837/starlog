"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { CrisisContacts } from "@/components/ui/CrisisContacts";
import { useOnScreen } from "@/components/ui/useOnScreen";
import { SITE } from "@/lib/config";
import { kstDate } from "@/lib/kst";
import { OPINIONS_DATE, koreanDate, opinionsOpen } from "@/lib/legal";
import { opinionDue, opinionSeen, opinionStore } from "@/lib/opinions/mark";
import { OPINION_NOTE_MAX, OPINION_REASONS, OPINION_REASON_LABEL, type OpinionPlace, type OpinionReason } from "@/lib/opinions/shared";
import { careStore } from "@/lib/reading/careStore";
import { postJson } from "@/lib/reading/api";
import { opinionSeenName } from "@/lib/seen";
import s from "./OpinionBox.module.css";

const NOT_SENT = "보내지 못했어요. 잠시 뒤에 다시 시도해 주세요.";

/** The reasons in an order of their own for each visitor (the first in a list is picked more), 다른 이유 last. */
function shuffled(): OpinionReason[] {
  const reasons = OPINION_REASONS.filter((reason) => reason !== "other");
  for (let i = reasons.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [reasons[i], reasons[j]] = [reasons[j]!, reasons[i]!];
  }
  return [...reasons, "other"];
}

type OpinionBoxProps = {
  place: OpinionPlace;
  /** The owner's device: shown before OPINIONS_DATE too, and every time. */
  owner?: boolean;
};

/**
 * 의견 칸 under a preview's pay box (owner 2026-12-25): what keeps the reader from opening the full reading. One tap sends the
 * reason; a line may follow. Only the operator reads it, and nothing says who wrote it (app/api/opinions). Shown from
 * OPINIONS_DATE, on three days at most, and not again for 90 days after an answer (lib/opinions/mark.ts).
 */
export function OpinionBox({ place, owner = false }: OpinionBoxProps) {
  // undefined on the server and while hydrating: the box is a browser's own decision
  const mark = opinionStore.useValue();
  const now = Date.now();
  // Answered here: the box stays for its thanks and the line, whatever the mark says now.
  const [answered, setAnswered] = useState(false);
  // 돌봄 모드 came up in this tab: no questions about paying.
  const care = careStore.useValue();
  if (mark === undefined || !SITE.features.opinions || !(owner || opinionsOpen(now)) || care) return null;
  if (!answered && !owner && !opinionDue(mark, kstDate(now))) return null;
  return <Ask place={place} owner={owner} onAnswer={() => setAnswered(true)} />;
}

function Ask({ place, owner, onAnswer }: { place: OpinionPlace; owner: boolean; onAnswer: () => void }) {
  const id = useId();
  const [reasons] = useState(shuffled);
  const [step, setStep] = useState<"ask" | "note" | "done" | "care">("ask");
  const [opinionId, setOpinionId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [urgent, setUrgent] = useState(false);
  const thanks = useRef<HTMLParagraphElement>(null);

  const countOnce = () => {
    const mark = opinionStore.read();
    const next = opinionSeen(mark, kstDate(Date.now()));
    if (owner || next === mark) return;
    opinionStore.save(next);
    void postJson("/api/seen", { name: opinionSeenName(place) });
  };
  const box = useOnScreen<HTMLElement>(countOnce);

  // The button that was tapped is gone: the words that took its place are read next.
  useEffect(() => {
    if (step !== "ask") thanks.current?.focus();
  }, [step]);

  const pick = async (reason: OpinionReason) => {
    if (busy) return;
    setBusy(true);
    setProblem("");
    const result = await postJson<{ id: string }>("/api/opinions", { place, reason });
    setBusy(false);
    if (!result.ok) return setProblem(NOT_SENT);
    onAnswer();
    // Tapped before half of the box was on screen: it was seen all the same.
    countOnce();
    opinionStore.save({ ...opinionSeen(opinionStore.read(), kstDate(Date.now())), answered: true });
    setOpinionId(result.data.id);
    setStep("note");
  };

  const send = async () => {
    if (busy || !note.trim()) return;
    setBusy(true);
    setProblem("");
    const result = await postJson<{ care?: boolean }>("/api/opinions", { id: opinionId, note: note.trim() });
    setBusy(false);
    if (result.ok ? result.data.care : result.error.care) {
      setUrgent(!result.ok && result.error.urgent === true);
      return setStep("care");
    }
    if (result.ok) return setStep("done");
    setProblem(result.error.reason === "contact" && result.error.message ? result.error.message : NOT_SENT);
  };

  return (
    <section ref={box} className={s.box} {...(step === "care" ? { "aria-label": "마음 돌봄 안내" } : { "aria-labelledby": `${id}-title` })}>
      {owner && !opinionsOpen() ? <p className={s.owner}>{`운영자 기기에만 보여요. 모두에게는 ${koreanDate(OPINIONS_DATE)}부터 보여요.`}</p> : null}
      {/* not over the helplines */}
      {step === "care" ? null : (
        <h2 id={`${id}-title`} className={s.title}>
          전체 풀이를 열지 않는다면, 가장 큰 이유는 뭐예요?
        </h2>
      )}
      {step === "ask" ? (
        <>
          <p className={s.note}>운영자만 읽어요. 계정이나 IP 주소를 의견과 함께 저장하지 않아요. 하나만 누르면 바로 보내져요.</p>
          <ul className={s.reasons}>
            {reasons.map((reason) => (
              <li key={reason}>
                <button type="button" className={s.reason} onClick={() => void pick(reason)} disabled={busy}>
                  {OPINION_REASON_LABEL[reason]}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {step === "note" ? (
        <form
          className={s.form}
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <p ref={thanks} className={s.thanks} tabIndex={-1}>
            골라 줘서 고마워요.
          </p>
          <label className={s.label} htmlFor={`${id}-line`}>
            한 줄 더 남겨 주세요 (선택)
          </label>
          <textarea
            id={`${id}-line`}
            className={s.line}
            rows={2}
            maxLength={OPINION_NOTE_MAX}
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setProblem("");
            }}
            aria-describedby={problem ? `${id}-problem ${id}-help` : `${id}-help`}
          />
          <p id={`${id}-help`} className={s.note}>
            이름, 연락처, 고민 내용은 적지 말아 주세요.
          </p>
          <div>
            <Button type="submit" variant="secondary" size="md" disabled={busy || !note.trim()}>
              보내기
            </Button>
          </div>
        </form>
      ) : null}
      {step === "done" ? (
        <p ref={thanks} className={s.thanks} tabIndex={-1}>
          잘 받았어요. 풀이와 안내를 고칠 때 참고할게요. 답장은 드리지 못해요. 답이 필요하면 <Link href="/contact">문의</Link>해 주세요.
        </p>
      ) : null}
      {step === "care" ? (
        <div ref={thanks} tabIndex={-1} className={s.care}>
          <CrisisContacts compact urgent={urgent} />
        </div>
      ) : null}
      {problem ? (
        <p id={`${id}-problem`} className={s.problem} role="alert">
          {problem}
        </p>
      ) : null}
    </section>
  );
}
