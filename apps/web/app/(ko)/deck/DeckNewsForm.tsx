"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { flushSync } from "react-dom";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { useOnScreen } from "@/components/ui/useOnScreen";
import { DECK_DECISION } from "@/lib/deckNews/shared";
import { kstDate } from "@/lib/kst";
import { koreanDate } from "@/lib/legal";
import { postChecked, postJson } from "@/lib/reading/api";
import { DECK_FORM_SEEN } from "@/lib/seen";
import { createLocalStore } from "@/lib/sessionStore";
import s from "./deck.module.css";

/** An address of the usual shape; the server checks it again (app/api/deck-news/route.ts). */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const NOT_DONE = "처리하지 못했어요. 잠시 뒤에 다시 시도해 주세요.";
const BAD_EMAIL = "이메일 주소를 다시 확인해 주세요.";

/** This browser had the form on screen before, so /api/seen counts it once. */
const seenStore = createLocalStore<true>("starlog.deck-seen", (value) => (value === true ? true : null));

const CONSENTS = ["age", "privacy", "ads"] as const;
type Consent = (typeof CONSENTS)[number];
const NONE: Record<Consent, boolean> = { age: false, privacy: false, ads: false };
const MISSING: Record<Consent, string> = {
  age: "만 14세 이상인지 확인해 주세요.",
  privacy: "개인정보 수집·이용에 동의해야 소식을 보낼 수 있어요.",
  ads: "광고성 정보 수신에 동의해야 소식을 보낼 수 있어요.",
};

/** What the law has the answer say: who, what was agreed to or withdrawn, on which date (정보통신망법 시행령 제62조의2). */
const today = () => koreanDate(kstDate(Date.now()));

/**
 * 덱 소식 신청: one address and three boxes, none ticked: 만 14세 이상, 개인정보 수집·이용 and 광고성 정보 수신 are separate questions
 * (개인정보 보호법 제22조, 정보통신망법 제50조). The field has no name, so a tap before the script is there puts no address in the URL. Any change to these words is a new DECK_NEWS_FORM (lib/deckNews/shared.ts).
 */
export function DeckNewsForm({ owner }: { owner: boolean }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [ticked, setTicked] = useState(NONE);
  const [problem, setProblem] = useState<{ at: "email" | Consent | "send"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<{ email: string; date: string } | null>(null);
  const [cancelled, setCancelled] = useState("");
  const field = useRef<HTMLInputElement>(null);
  const boxes = useRef<Partial<Record<Consent, HTMLInputElement | null>>>({});
  const answer = useRef<HTMLHeadingElement>(null);

  const card = useOnScreen<HTMLElement>(() => {
    if (owner || seenStore.read()) return;
    seenStore.save(true);
    void postJson("/api/seen", { name: DECK_FORM_SEEN });
  });

  useEffect(() => {
    if (done || cancelled) answer.current?.focus();
  }, [done, cancelled]);

  // What was wrong is being put right: its message goes at once, not at the next tap of the button.
  const fixed = (at: "email" | Consent) => setProblem((now) => (now?.at === at ? null : now));

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const address = email.trim();
    if (!EMAIL.test(address) || address.length > 254) {
      setProblem({ at: "email", text: BAD_EMAIL });
      return field.current?.focus();
    }
    const missing = CONSENTS.find((consent) => !ticked[consent]);
    if (missing) {
      setProblem({ at: missing, text: MISSING[missing] });
      return boxes.current[missing]?.focus();
    }
    setProblem(null);
    setBusy(true);
    const result = await postChecked("/api/deck-news", { email: address, ...ticked });
    setBusy(false);
    if (result.ok) return setDone({ email: address, date: today() });
    if (result.error.code !== "BAD_REQUEST") return setProblem({ at: "send", text: NOT_DONE });
    setProblem({ at: "email", text: BAD_EMAIL });
    field.current?.focus();
  };

  const cancel = async () => {
    if (!done || busy) return;
    setBusy(true);
    setProblem(null);
    const result = await postJson("/api/deck-news/cancel", { email: done.email });
    setBusy(false);
    if (result.ok) return setCancelled(today());
    setProblem({ at: "send", text: NOT_DONE });
  };

  /** Back to the form with the address as it was and every box empty again: the consent was just taken back. */
  const again = () => {
    flushSync(() => {
      setDone(null);
      setCancelled("");
      setProblem(null);
      setTicked(NONE);
    });
    field.current?.focus();
  };

  /** The message sits right under what it is about: a phone's keyboard hides what is further down. */
  const problemAt = (at: "email" | Consent | "send") =>
    problem?.at === at ? (
      <p id={`${id}-problem`} className={s.problem} role="alert">
        {problem.text}
      </p>
    ) : null;

  if (done) {
    return (
      <section ref={card} className={`web-only ${s.form}`} aria-labelledby={`${id}-done`}>
        <h2 id={`${id}-done`} ref={answer} tabIndex={-1} className={s.h2}>
          {cancelled ? "덱 소식 신청을 취소했어요" : "덱 소식 신청이 끝났어요"}
        </h2>
        {cancelled ? (
          <>
            <p>{`${cancelled}에 스타로그의 광고성 정보(타로 덱 소식) 이메일 수신 동의를 철회하셨어요. ${done.email} 주소는 바로 지웠어요.`}</p>
            <div>
              <Button variant="secondary" size="md" onClick={again}>
                다시 신청하기
              </Button>
            </div>
          </>
        ) : (
          <>
            <p>{`${done.date}에 스타로그의 광고성 정보(타로 덱 소식) 이메일 수신에 동의하셨어요.`}</p>
            <p>
              받을 주소: <strong className={s.address}>{done.email}</strong>
            </p>
            <p className={s.sub}>{`만들지 정한 결과를 늦어도 ${DECK_DECISION} 안에 보내 드려요. 확인 메일은 따로 보내지 않아요.`}</p>
            <div>
              <Button variant="secondary" size="md" onClick={() => void cancel()} disabled={busy}>
                신청 취소하기
              </Button>
            </div>
          </>
        )}
        {problemAt("send")}
      </section>
    );
  }

  const box = (consent: Consent) => ({
    checked: ticked[consent],
    onChange: (checked: boolean) => {
      setTicked((all) => ({ ...all, [consent]: checked }));
      fixed(consent);
    },
    required: true,
    invalid: problem?.at === consent,
    ref: (element: HTMLInputElement | null) => {
      boxes.current[consent] = element;
    },
  });

  return (
    <section ref={card} className={`web-only ${s.form}`} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={s.h2}>
        덱 소식을 이메일로 받아 보세요
      </h2>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <div className={s.fieldRow}>
          <label htmlFor={`${id}-email`}>이메일</label>
          <input
            ref={field}
            id={`${id}-email`}
            className={s.field}
            type="email"
            autoComplete="email"
            inputMode="email"
            maxLength={254}
            placeholder="name@example.com"
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              fixed("email");
            }}
            aria-required
            aria-invalid={problem?.at === "email"}
            aria-describedby={problem?.at === "email" ? `${id}-problem` : undefined}
          />
          {problemAt("email")}
        </div>
        <Checkbox {...box("age")} describedBy={problem?.at === "age" ? `${id}-problem` : undefined}>
          (필수) 만 14세 이상이에요
        </Checkbox>
        {problemAt("age")}
        <div className={s.consent}>
          <Checkbox {...box("privacy")} describedBy={problem?.at === "privacy" ? `${id}-problem ${id}-privacy` : `${id}-privacy`}>
            (필수) 개인정보 수집·이용에 동의해요
          </Checkbox>
          {problemAt("privacy")}
          <dl id={`${id}-privacy`} className={s.terms}>
            <div>
              <dt>쓰는 목적</dt>
              <dd>
                <strong>타로 덱 소식(광고성 정보) 메일 보내기</strong>, 신청 수를 세어 덱을 만들지 정하기
              </dd>
            </div>
            <div>
              <dt>받는 정보</dt>
              <dd>이메일 주소, 동의한 시각과 동의 문구 버전, 취소에 쓰는 무작위 값</dd>
            </div>
            <div>
              <dt>보관 기간</dt>
              <dd>
                <strong>신청한 날부터 최장 1년. 취소하면 바로 지워요</strong>
              </dd>
            </div>
            <div>
              <dt>보관하는 곳</dt>
              <dd>미국 회사 Cloudflare의 서버</dd>
            </div>
          </dl>
        </div>
        <Checkbox {...box("ads")} describedBy={problem?.at === "ads" ? `${id}-problem` : undefined}>
          (필수) 스타로그가 이메일로 보내는 광고성 정보(타로 덱 소식) 수신에 동의해요
        </Checkbox>
        {problemAt("ads")}
        <p className={s.sub}>동의하지 않아도 돼요. 덱 소식 메일만 못 받고, 스타로그는 그대로 쓸 수 있어요.</p>
        {problemAt("send")}
        <Button type="submit" block disabled={busy}>
          {busy ? "신청하는 중…" : "덱 소식 메일로 받기"}
        </Button>
      </form>
    </section>
  );
}
