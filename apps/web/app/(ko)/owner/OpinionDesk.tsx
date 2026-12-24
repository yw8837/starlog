"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import r from "@/components/reviews/reviews.module.css";
import { useAccount } from "@/lib/account/client";
import { OPINION_PLACES, OPINION_REASONS, OPINION_REASON_LABEL, type OpinionPlace, type OwnerOpinions } from "@/lib/opinions/shared";
import { getJson, postJson } from "@/lib/reading/api";
import { DECK_FORM_SEEN, opinionSeenName } from "@/lib/seen";
import s from "./ReviewDesk.module.css";
import o from "./OpinionDesk.module.css";

const PLACE_LABEL: Record<OpinionPlace, string> = {
  tarot: "타로 맛보기",
  saju: "사주 맛보기",
  "tarot-deep": "켈틱 크로스 미리보기",
  match: "궁합 미리보기",
  "newyear-2027": "2027 신년운세 미리보기",
};

type Note = OwnerOpinions["notes"][number];

function NoteRow({ note, onRemoved }: { note: Note; onRemoved: () => void }) {
  const [step, setStep] = useState<"idle" | "sure" | "busy" | "failed">("idle");
  const remove = async () => {
    setStep("busy");
    const result = await postJson<{ ok: boolean }>("/api/owner/opinions", { id: note.id });
    if (result.ok) onRemoved();
    else setStep("failed");
  };
  return (
    <li className={r.card}>
      <div className={r.cardTop}>
        <span>{note.day}</span>
        <span>{PLACE_LABEL[note.place]}</span>
      </div>
      <p className={r.body}>{note.note}</p>
      <p className={r.note}>고른 답: {OPINION_REASON_LABEL[note.reason]}</p>
      <div className={s.actions}>
        {step === "sure" ? (
          <>
            <Button variant="secondary" size="md" onClick={() => void remove()}>
              정말 지우기
            </Button>
            <Button variant="ghost" size="md" onClick={() => setStep("idle")}>
              그대로 두기
            </Button>
          </>
        ) : (
          <Button variant="ghost" size="md" onClick={() => setStep("sure")} disabled={step === "busy"}>
            지우기
          </Button>
        )}
      </div>
      {step === "failed" ? (
        <p className={s.error} role="alert">
          지우지 못했어요. 잠시 뒤에 다시 시도해 주세요.
        </p>
      ) : null}
    </li>
  );
}

/**
 * 의견과 덱 소식 on /owner (owner 2026-12-25): how often each reason was picked on each preview and how many devices saw the
 * question, the lines readers wrote, and how many saw and signed up for 덱 소식. Never an address. For a device with the owner
 * pass; the API checks the pass again.
 */
export function OpinionDesk() {
  const owner = Boolean(useAccount()?.owner);
  // undefined: loading; null: could not be read
  const [data, setData] = useState<OwnerOpinions | null | undefined>(undefined);

  useEffect(() => {
    if (!owner) return;
    let live = true;
    void getJson<OwnerOpinions>("/api/owner/opinions").then((result) => {
      if (live) setData(result.ok ? result.data : null);
    });
    return () => {
      live = false;
    };
  }, [owner]);

  if (!owner) return null;

  const count = (place: OpinionPlace, reason: string) => data?.counts.find((row) => row.place === place && row.reason === reason)?.n ?? 0;
  const answers = (place: OpinionPlace) => OPINION_REASONS.reduce((sum, reason) => sum + count(place, reason), 0);
  // One number for all five: a device is counted on the first preview it meets that day, wherever it then answers.
  const seen = OPINION_PLACES.reduce((sum, place) => sum + (data?.seen[opinionSeenName(place)] ?? 0), 0);
  const removed = (note: Note) =>
    setData((now) =>
      now
        ? {
            ...now,
            notes: now.notes.filter((item) => item.id !== note.id),
            counts: now.counts.map((row) => (row.place === note.place && row.reason === note.reason ? { ...row, n: row.n - 1 } : row)),
          }
        : now,
    );

  return (
    <section className={s.desk} aria-labelledby="opinion-desk-title">
      <h2 id="opinion-desk-title" className={s.title}>
        의견과 덱 소식
      </h2>
      {data === undefined ? <p className={r.note}>불러오는 중…</p> : null}
      {data === null ? <p className={s.error}>의견을 불러오지 못했어요. 새로 고쳐 주세요.</p> : null}
      {data ? (
        <>
          <p>
            덱 소식 신청 <strong>{data.deckNews}명</strong> · 신청 칸을 본 기기 <strong>{data.seen[DECK_FORM_SEEN] ?? 0}대</strong>
          </p>
          <p>
            전체 풀이를 열지 않는 이유 <strong>{OPINION_PLACES.reduce((sum, place) => sum + answers(place), 0)}개</strong> · 질문이 보인 횟수 <strong>{seen}번</strong>
          </p>
          <p className={s.lead}>답이 100개쯤 모이기 전에는 비율보다 아래 한 줄 글을 봐 주세요. 보인 횟수는 화면 다섯 곳을 합쳐 기기마다 하루 한 번만 세요. 이 기기에서 눌러 본 답은 저장하지 않아요. 의견은 1년이 지나면 지워져요.</p>
          <ul className={s.list}>
            {OPINION_PLACES.map((place) => (
              <li key={place} className={r.card}>
                <div className={r.cardTop}>
                  <strong>{PLACE_LABEL[place]}</strong>
                  <span>{`답 ${answers(place)}개`}</span>
                </div>
                {answers(place) > 0 ? (
                  <dl className={o.counts}>
                    {OPINION_REASONS.filter((reason) => count(place, reason) > 0).map((reason) => (
                      <div key={reason}>
                        <dt>{OPINION_REASON_LABEL[reason]}</dt>
                        <dd>{count(place, reason)}</dd>
                      </div>
                    ))}
                  </dl>
                ) : null}
              </li>
            ))}
          </ul>
          <h3 className={o.sub}>한 줄 글</h3>
          {data.notes.length === 0 ? <p className={r.note}>아직 남긴 글이 없어요.</p> : null}
          <ul className={s.list}>
            {data.notes.map((note) => (
              <NoteRow key={note.id} note={note} onRemoved={() => removed(note)} />
            ))}
          </ul>
          {data.moreNotes ? <p className={r.note}>최근 200개만 보여요.</p> : null}
        </>
      ) : null}
    </section>
  );
}
