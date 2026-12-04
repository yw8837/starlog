"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { loginStatusKey } from "./login/loginStatus";

/**
 * What a sign-in that came back to the English home says (/en?login=<flag>, review L1): the sign-in's own line
 * (messages/en/login.json) for cancel, failed, closed, unavailable, busy and in-app; nothing for ok or anything else, and
 * never the server's text. The flag is read in the browser, so the home stays a static page; the live region is there
 * from the first render, hidden while it says nothing.
 */
export function LoginNotice({ className }: { className: string }) {
  const t = useT("login");
  const [flag, setFlag] = useState<string | null>(null);
  useEffect(() => setFlag(new URLSearchParams(window.location.search).get("login")), []);
  const key = loginStatusKey(flag);
  return (
    <p className={key ? className : "sr-only"} role="status">
      {key ? t(key) : ""}
    </p>
  );
}
