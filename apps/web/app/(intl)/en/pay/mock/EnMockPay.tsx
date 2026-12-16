"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { payApiLine } from "@/lib/i18n/apiLine.en";
import { enPublicPath } from "@/lib/i18n/enHost";
import type apiCopy from "@/lib/i18n/messages/en/api.json";
import type payCopy from "@/lib/i18n/messages/en/pay.json";
import { postJson } from "@/lib/reading/api";

export interface EnMockPayProps {
  session: string;
  copy: typeof payCopy;
  errors: typeof apiCopy;
  /** tests: replaces the browser navigation */
  navigate?: (url: string) => void;
}

const assign = (url: string) => window.location.assign(url);

/** The two buttons of the local test payment page (plan 2026-12-07 task 7.3): POST /api/pay/dodo/mock, then where it says. */
export function EnMockPay({ session, copy, errors, navigate = assign }: EnMockPayProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const press = async (action: "pay" | "cancel") => {
    setBusy(true);
    setError("");
    const res = await postJson<{ redirectUrl?: unknown }>("/api/pay/dodo/mock", { session, action });
    if (res.ok && typeof res.data.redirectUrl === "string" && res.data.redirectUrl.startsWith(enPublicPath("/pay/"))) return navigate(res.data.redirectUrl);
    setBusy(false);
    setError(res.ok ? errors.default : payApiLine(errors, res.error.code, res.error));
  };
  return (
    <>
      <Button block disabled={busy} onClick={() => void press("pay")}>
        {copy.mock.pay}
      </Button>
      <Button block variant="ghost" disabled={busy} onClick={() => void press("cancel")}>
        {copy.mock.cancel}
      </Button>
      {error ? <p role="alert">{error}</p> : null}
    </>
  );
}
