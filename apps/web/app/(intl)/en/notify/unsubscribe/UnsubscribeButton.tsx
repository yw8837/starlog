"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/Button";
import { apiLine } from "@/lib/i18n/apiLine.en";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type notifyCopy from "@/lib/i18n/messages/en/notify.json";

/** The unsubscribe token's shape, as app/api/notify/unsubscribe/route.ts checks it. */
const TOKEN = /^[A-Za-z0-9_-]{16,128}$/;

/** The address never changes under this page: nothing to subscribe to. */
const still = () => () => {};

/** The link's ?t=, or null when it is missing or not a token's shape (a link cut short by the mail program). */
function readToken(): string | null {
  const token = new URLSearchParams(window.location.search).get("t");
  return token !== null && TOKEN.test(token) ? token : null;
}

/**
 * The unsubscribe button of /en/notify/unsubscribe (plan 2026-12-07 task 1.3b). It reads the token from the address in the
 * browser only (the server page never sees it, so it stays static) and POSTs { token } to /api/notify/unsubscribe only
 * when pressed, never on load: mail scanners open links. The result is one neutral line, the same whether or not the
 * address was on the list (the server answers the same); a refusal is worded by its code from messages/en/api.json. No
 * bot check: the route has none. Its copy is handed in by the page (lib/i18n/clientImports.test.ts).
 */
export function EnUnsubscribe({ copy, errors }: { copy: typeof notifyCopy; errors: typeof apiCopy }) {
  // undefined on the server and while hydrating: the button stays off until the address is read.
  const token = useSyncExternalStore(still, readToken, () => undefined);
  const [state, setState] = useState<"idle" | "sending" | "done">("idle");
  const [error, setError] = useState("");
  const sending = useRef(false);

  const press = async () => {
    if (!token || sending.current) return;
    sending.current = true;
    setState("sending");
    setError("");
    let response: Response | null;
    try {
      response = await fetch("/api/notify/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ token }),
        credentials: "same-origin",
      });
    } catch {
      response = null;
    }
    sending.current = false;
    if (response?.ok) return setState("done");
    const body: unknown = await response?.json().catch(() => null);
    const code = body !== null && typeof body === "object" && typeof (body as Record<string, unknown>).code === "string" ? String((body as Record<string, unknown>).code) : "";
    setState("idle");
    setError(apiLine(errors, code, body));
  };

  if (state === "done") return <p role="status">{copy.unsubscribe.done}</p>;
  return (
    <>
      {token === null ? <p>{copy.unsubscribe.incomplete}</p> : null}
      {error ? <p role="alert">{error}</p> : null}
      <Button onClick={() => void press()} disabled={!token || state === "sending"}>
        {state === "sending" ? copy.sending : copy.unsubscribe.button}
      </Button>
    </>
  );
}
