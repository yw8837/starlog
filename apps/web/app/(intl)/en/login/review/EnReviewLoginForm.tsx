"use client";

import { useState, type FormEvent } from "react";
import { Rabbit } from "@/components/characters/Rabbit";
import { Stepper } from "@/components/tarot/Stepper";
import { Button } from "@/components/ui/Button";
import { hrefIn } from "@/lib/i18n/scope";
import type copy from "@/lib/i18n/messages/en/reviewLogin.json";
import s from "../../../../(ko)/login/LoginPanel.module.css";
import f from "./EnReviewLoginForm.module.css";

type EnReviewLoginFormProps = {
  copy: typeof copy;
  /** tests: replaces the browser navigation */
  navigate?: (url: string) => void;
};

/**
 * The English review sign-in: the Korean form's look and POST /api/auth/review, in English. The server's own text is
 * Korean, so a refusal is said by its code and never by its message. The ID and password travel only in the POST body.
 */
export function EnReviewLoginForm({ copy: t, navigate = (url) => window.location.assign(url) }: EnReviewLoginFormProps) {
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const home = hrefIn("en", "/");

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!id.trim() || !password.trim()) {
      setError(t.missing);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/review", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, password }) });
      if (res.ok) return navigate(home);
      const data = (await res.json().catch(() => ({}))) as { code?: unknown };
      setError(data.code === "BAD_TOKEN" ? t.wrong : data.code === "RATE_LIMIT" ? t.tooMany : t.failed);
    } catch {
      setError(t.network);
    }
    setBusy(false);
  };

  return (
    <div className={s.screen}>
      <Stepper label={t.label} backHref={home} backLabel={t.back} />

      <div className={s.intro}>
        <div className={s.hero}>
          <Rabbit outfit="tarot" action="write" size={168} reactOnTap={false} label={t.rabbit} />
        </div>
        <h1 className={s.title}>{t.title}</h1>
        <p className={s.consent}>{t.note}</p>
      </div>

      <form className={s.form} onSubmit={submit} noValidate>
        <label className={f.label} htmlFor="review-id">
          {t.id}
        </label>
        <input id="review-id" className={f.input} autoComplete="username" value={id} onChange={(e) => setId(e.target.value)} />
        <label className={f.label} htmlFor="review-password">
          {t.password}
        </label>
        <input id="review-password" className={f.input} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        {error ? (
          <p className={s.error} role="alert">
            {error}
          </p>
        ) : null}
        <Button type="submit" block disabled={busy}>
          {t.submit}
        </Button>
      </form>
    </div>
  );
}
