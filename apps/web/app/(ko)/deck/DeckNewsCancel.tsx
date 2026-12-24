"use client";

import { useId, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { kstDate } from "@/lib/kst";
import { koreanDate } from "@/lib/legal";
import { postJson } from "@/lib/reading/api";
import { EMAIL, NOT_DONE } from "./DeckNewsForm";
import s from "./deck.module.css";

/** 신청 취소 without a login, by the address alone (정보통신망법 제50조 제5항). The answer repeats the address, so a typo shows, and never says whether it was on the list. */
export function DeckNewsCancel() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "bad" | "failed" | "done">("idle");

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (state === "busy") return;
    const address = email.trim();
    if (!EMAIL.test(address)) return setState("bad");
    setState("busy");
    const result = await postJson("/api/deck-news/cancel", { email: address });
    setSent(address);
    setState(result.ok ? "done" : result.error.code === "BAD_REQUEST" ? "bad" : "failed");
  };

  return (
    <section id="cancel" className={s.cancel} aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={s.h2}>
        신청을 취소할 때
      </h2>
      <p className={s.sub}>신청한 이메일 주소를 적어 주세요. 로그인하지 않아도 바로 취소돼요.</p>
      <form onSubmit={(event) => void submit(event)} noValidate>
        <div className={s.fieldRow}>
          <label htmlFor={`${id}-email`}>신청한 이메일</label>
          <input
            id={`${id}-email`}
            className={s.field}
            type="email"
            autoComplete="email"
            inputMode="email"
            maxLength={254}
            value={email}
            onChange={(event) => {
              setEmail(event.target.value);
              if (state === "bad") setState("idle");
            }}
            aria-invalid={state === "bad"}
            aria-describedby={`${id}-answer`}
          />
        </div>
        <Button type="submit" variant="secondary" size="md" disabled={state === "busy"}>
          신청 취소하기
        </Button>
      </form>
      <p id={`${id}-answer`} role="status" className={state === "bad" || state === "failed" ? s.problem : s.answer}>
        {state === "bad" ? "이메일 주소를 다시 확인해 주세요." : null}
        {state === "failed" ? NOT_DONE : null}
        {state === "done" ? `${sent} 주소로는 이제 덱 소식을 보내지 않아요. 이 주소로 받은 신청이 있었다면 ${koreanDate(kstDate(Date.now()))}에 스타로그의 광고성 정보(타로 덱 소식) 이메일 수신 동의를 철회한 것으로 처리하고 주소를 지웠어요. 신청할 때 적은 주소와 다르면 다시 적어 주세요.` : null}
      </p>
    </section>
  );
}
