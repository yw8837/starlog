"use client";

import Link from "next/link";
import { useId, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/Button";
import { trackEn } from "@/lib/analytics.en";
import { apiLine } from "@/lib/i18n/apiLine.en";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type notifyCopy from "@/lib/i18n/messages/en/notify.json";
import { hrefIn } from "@/lib/i18n/scope";
import { BOT_TOKEN_HEADER } from "@/lib/reading/api";
import { enTurnstileToken } from "@/lib/reading/turnstile.en";

/** A reading the visitor may ask to hear about: the catalog's id and its English name (messages/en/products.json). */
export interface NotifyProduct {
  id: string;
  name: string;
}

/** An address of the usual shape; the server checks it again (app/api/notify/route.ts). */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * The site key /api/notify answered BOT_CHECK with on this page, "" while it has not asked (the check may be off). Once
 * known, each submit brings a fresh token from the start (tokens are single use), as lib/reading/api.ts botSiteKeys does.
 */
let botSiteKey = "";

/** Tests: forget the site key. */
export function resetNotifyBotCheck(): void {
  botSiteKey = "";
}

/** POST /api/notify, or null when the request never got an answer. */
async function post(body: unknown, botToken?: string): Promise<Response | null> {
  try {
    return await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", ...(botToken ? { [BOT_TOKEN_HEADER]: botToken } : {}) },
      body: JSON.stringify(body),
      credentials: "same-origin",
    });
  } catch {
    return null;
  }
}

/** An answer's outcome: taken, or the error code ("" for none), the Turnstile site key a BOT_CHECK carries, and the body. */
async function outcome(response: Response | null): Promise<{ ok: true } | { ok: false; code: string; siteKey: string; body: unknown }> {
  if (response?.ok) return { ok: true };
  const body: unknown = await response?.json().catch(() => null);
  const field = (name: string) => (body !== null && typeof body === "object" && typeof (body as Record<string, unknown>)[name] === "string" ? String((body as Record<string, unknown>)[name]) : "");
  return { ok: false, code: field("code"), siteKey: field("siteKey"), body };
}

/**
 * The English launch-notify form (plan 2026-12-07 task 1.6, design 4.6): one email, the reading of interest (or the one the
 * spot names, `productId`), the consent box, then POST /api/notify with { email, productId, locale, sourcePath, consent: true }.
 * A 403 BOT_CHECK runs the Turnstile challenge once and sends again with its token, as lib/reading/api.ts postGeneration does,
 * through the English copy of the challenge (lib/reading/turnstile.en.ts) with the note `copy.botCheckNote`.
 * A refusal is worded by its code from messages/en/api.json (`errors`), never the server's Korean message (design B12);
 * any other answer, or none, by its default line. Its copy is handed in by a server page: a client file may not import an
 * English catalog (lib/i18n/clientImports.test.ts). The address stays in this form's state and the request body only.
 */
export function EnNotifyForm({
  copy,
  errors,
  products = [],
  productId,
  sourcePath,
}: {
  /** consentDeleteRequest: the notice's line on asking for deletion, absent until there is a support email to write to (plan Q8). */
  copy: typeof notifyCopy & { consentDeleteRequest?: string };
  errors: typeof apiCopy;
  products?: readonly NotifyProduct[];
  productId?: string;
  sourcePath: string;
}) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [picked, setPicked] = useState("");
  const [consent, setConsent] = useState(false);
  const [error, setError] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const sending = useRef(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending.current) return;
    const address = email.trim();
    const reading = productId ?? picked;
    const problem = !EMAIL.test(address) || address.length > 254 ? copy.errors.email : !reading ? copy.errors.product : !consent ? copy.errors.consent : "";
    setError(problem);
    if (problem) return;
    sending.current = true;
    setState("sending");
    const body = { email: address, productId: reading, locale: "en", sourcePath, consent: true };
    const known = botSiteKey;
    let result = await outcome(await post(body, known ? ((await enTurnstileToken(known, copy.botCheckNote)) ?? undefined) : undefined));
    if (!result.ok && result.code === "BOT_CHECK" && result.siteKey) {
      botSiteKey = result.siteKey;
      const token = await enTurnstileToken(result.siteKey, copy.botCheckNote);
      if (token) result = await outcome(await post(body, token));
    }
    sending.current = false;
    if (result.ok) {
      // design 11: the reading and the page only, never the address
      trackEn("notify_submit", { item_id: reading, source_path: sourcePath });
      return setState("done");
    }
    setState("idle");
    // The rest of the body is this form's own, so a refused body is the address the server's stricter check turned down.
    setError(result.code === "BAD_REQUEST" ? copy.errors.email : apiLine(errors, result.code, result.body));
  };

  if (state === "done") return <p role="status">{copy.done}</p>;
  return (
    <form onSubmit={submit} noValidate aria-label={copy.title}>
      <p>
        <label htmlFor={`${id}-email`}>{copy.email}</label>{" "}
        <input
          id={`${id}-email`}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-describedby={`${id}-hint`}
        />
      </p>
      <p id={`${id}-hint`}>{copy.emailHint}</p>
      {productId ? null : (
        <p>
          <label htmlFor={`${id}-product`}>{copy.product}</label>{" "}
          <select id={`${id}-product`} name="productId" value={picked} onChange={(e) => setPicked(e.target.value)}>
            <option value="" disabled>
              {copy.choose}
            </option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name}
              </option>
            ))}
          </select>
        </p>
      )}
      <p>
        <label>
          <input
            type="checkbox"
            name="consent"
            checked={consent}
            onChange={(e) => setConsent(e.target.checked)}
            aria-describedby={`${id}-consent`}
          />{" "}
          {copy.consent}
        </label>
      </p>
      <p id={`${id}-consent`}>
        {copy.consentNotice}
        {copy.consentDeleteRequest ? ` ${copy.consentDeleteRequest}` : null}{" "}
        <Link href={hrefIn("en", "/privacy")}>{copy.consentPrivacy}</Link>
      </p>
      {error ? <p role="alert">{error}</p> : null}
      <Button type="submit" disabled={state === "sending"}>
        {state === "sending" ? copy.sending : copy.submit}
      </Button>
    </form>
  );
}
