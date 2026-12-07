/**
 * Cloudflare Turnstile in the browser for the English pages: a copy of lib/reading/turnstile.ts whose status line is the
 * caller's (`note`, from an English catalog), because that module, which the Korean screens share, shows a Korean one and
 * stays as it is (plan 2026-12-07 review fix). Same behaviour: the script loads once, at the first ask, from
 * challenges.cloudflare.com (explicit rendering); one managed widget, appearance "interaction-only", at the bottom of the
 * screen, a fresh challenge per request (tokens are single use), reset after each; when a person has to take part, the
 * note says so. Resolves null when the script cannot load, the challenge fails or times out, or the caller leaves.
 * Not copied: the page event for waiting screens' clocks (lib/reading/botCheckEvent.ts); no English screen listens for it.
 * window.turnstile is typed by lib/reading/turnstile.ts.
 */

const TURNSTILE_SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
/** The script loads within this, or the check fails (the next request tries again). */
const LOAD_MS = 15_000;
/** A challenge that asked the person to take part answers within this, or it fails. */
const SOLVE_MS = 120_000;
/** An invisible one answers within this, or it fails. */
const QUIET_MS = 25_000;
const BOX_STYLE = "position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483000;max-width:calc(100vw - 32px)";
const NOTE_STYLE = "margin:0 0 8px;padding:8px 12px;border-radius:8px;background:#fff;color:#1b1b1f;font-size:15px;line-height:1.5";

type TurnstileApi = NonNullable<Window["turnstile"]>;

interface Widget {
  id: string;
  note: HTMLElement;
  /** The line shown while a person has to take part: the current request's. */
  text: string;
  /** Set while a request waits for this widget's answer. */
  settle: ((token: string | null) => void) | null;
  /** Set while a request waits: the challenge now needs the person, so it gets the longer wait. */
  interactive: (() => void) | null;
}

let loading: Promise<TurnstileApi | null> | null = null;
let widget: Widget | null = null;
let queue: Promise<unknown> = Promise.resolve();

function loadScript(): Promise<TurnstileApi | null> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  loading ??= new Promise((resolve) => {
    const script = document.createElement("script");
    const done = () => {
      clearTimeout(timer);
      if (!window.turnstile) {
        loading = null;
        script.remove();
      }
      resolve(window.turnstile ?? null);
    };
    const timer = setTimeout(done, LOAD_MS);
    script.src = TURNSTILE_SCRIPT_URL;
    script.async = true;
    script.onload = done;
    script.onerror = done;
    document.head.append(script);
  });
  return loading;
}

function showNote(current: Pick<Widget, "note" | "text">, on: boolean): void {
  current.note.textContent = on ? current.text : "";
  current.note.setAttribute("style", on ? NOTE_STYLE : "margin:0");
}

/** The page's one widget, rendered on first use; null when Turnstile refuses to render it. */
function widgetFor(api: TurnstileApi, siteKey: string, text: string): Widget | null {
  if (widget) {
    widget.text = text;
    return widget;
  }
  const box = document.createElement("div");
  box.setAttribute("style", BOX_STYLE);
  const note = document.createElement("p");
  note.setAttribute("role", "status");
  const slot = document.createElement("div");
  box.append(note, slot);
  document.body.append(box);
  const current: Widget = { id: "", note, text, settle: null, interactive: null };
  showNote(current, false);
  const settle = (token: string | null) => current.settle?.(token);
  try {
    current.id =
      api.render(slot, {
        sitekey: siteKey,
        appearance: "interaction-only",
        execution: "execute",
        callback: (token: string) => settle(token),
        "error-callback": () => {
          settle(null);
          return true; // handled here: the page shows its own error
        },
        "timeout-callback": () => settle(null),
        "unsupported-callback": () => settle(null),
        "before-interactive-callback": () => {
          showNote(current, true);
          current.interactive?.();
        },
        "after-interactive-callback": () => showNote(current, false),
      }) ?? "";
  } catch {
    current.id = "";
  }
  if (!current.id) {
    box.remove();
    return null;
  }
  widget = current;
  return current;
}

async function solve(siteKey: string, text: string, signal?: AbortSignal): Promise<string | null> {
  const api = signal?.aborted ? null : await loadScript();
  const current = api && !signal?.aborted ? widgetFor(api, siteKey, text) : null;
  if (!api || !current) return null;
  return new Promise<string | null>((resolve) => {
    const finish = (token: string | null) => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", give);
      current.settle = null;
      current.interactive = null;
      showNote(current, false);
      try {
        api.reset(current.id); // ready for the next request's challenge
      } catch {
        // the next execute still runs
      }
      resolve(token);
    };
    const give = () => finish(null);
    let timer = setTimeout(give, QUIET_MS);
    current.interactive = () => {
      clearTimeout(timer);
      timer = setTimeout(give, SOLVE_MS);
    };
    signal?.addEventListener("abort", give, { once: true });
    current.settle = finish;
    try {
      api.execute(current.id);
    } catch {
      finish(null);
    }
  });
}

/** A fresh Turnstile token for `siteKey`, or null; `note` is the line shown while a person has to take part. One challenge at a time. */
export function enTurnstileToken(siteKey: string, note: string, signal?: AbortSignal): Promise<string | null> {
  const run = queue.then(() => solve(siteKey, note, signal)).catch(() => null);
  queue = run;
  return run;
}

/** Tests: forget the script, the widget and the queue. */
export function resetEnTurnstile(): void {
  loading = null;
  widget = null;
  queue = Promise.resolve();
}
