// @vitest-environment jsdom
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chooseAnalytics } from "@/lib/analyticsConsent";
import api from "@/lib/i18n/messages/en/api.json";
import notify from "@/lib/i18n/messages/en/notify.json";
import { expectScopedLinks } from "@/lib/testing/enLinks";
import { EnNotifyForm, resetNotifyBotCheck } from "./NotifyForm.en";

/** The English Turnstile challenge (lib/reading/turnstile.en.ts), which loads a script in a real browser: a token here. */
const turnstile = vi.hoisted(() => ({ token: vi.fn<(siteKey: string, note: string) => Promise<string | null>>() }));
vi.mock("@/lib/reading/turnstile.en", () => ({ enTurnstileToken: turnstile.token }));

/** next/link, tagged: jsdom renders it as the same <a> a plain link is. */
vi.mock("next/link", async () => {
  const { createElement } = await import("react");
  return {
    default: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => createElement("a", { ...rest, href, "data-next-link": "" }, children),
  };
});

const PRODUCTS = [
  { id: "tarot", name: "Tarot reading" },
  { id: "saju", name: "Four Pillars (Saju) reading" },
] as const;
const ADDRESS = "reader@example.com";

const answer = (status: number, body?: unknown) =>
  body === undefined ? new Response("Not found", { status }) : new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const fetchMock = vi.fn<(input: string, init?: RequestInit) => Promise<Response>>();
beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => answer(200, { ok: true }));
  vi.stubGlobal("fetch", fetchMock);
  turnstile.token.mockReset();
  resetNotifyBotCheck();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function fill({ email = ADDRESS, reading = "saju", consent = true }: { email?: string; reading?: string; consent?: boolean } = {}) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: email } });
  const select = screen.queryByRole("combobox");
  if (select) fireEvent.change(select, { target: { value: reading } });
  if (consent) fireEvent.click(screen.getByRole("checkbox"));
}
const submit = () => fireEvent.submit(screen.getByRole("form"));
const sentBodies = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(String(init?.body)) as unknown);

describe("the English launch-notify form (plan 2026-12-07 task 1.6, design 4.6)", () => {
  it("posts { email, productId, locale, sourcePath, consent: true } to /api/notify as JSON, then thanks the reader in place of the form", async () => {
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill({ email: `  ${ADDRESS} ` });
    submit();
    await screen.findByText(notify.done);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [path, init] = fetchMock.mock.calls[0]!;
    expect([path, init?.method, new Headers(init?.headers).get("content-type")]).toEqual(["/api/notify", "POST", "application/json"]);
    expect(sentBodies()).toEqual([{ email: ADDRESS, productId: "saju", locale: "en", sourcePath: "/en/pricing", consent: true }]);
    expect(screen.queryByRole("form")).toBeNull();
    expect(screen.getByRole("status").textContent).toBe(notify.done);
  });

  it("sends notify_submit to analytics with the reading and the page, never the address, and only with consent (plan 9.2)", async () => {
    const gtag = vi.fn();
    window.gtag = gtag as unknown as typeof window.gtag;
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill();
    submit();
    await screen.findByText(notify.done);
    expect(gtag).not.toHaveBeenCalled();
    cleanup();
    chooseAnalytics("granted", false);
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill();
    submit();
    await screen.findByText(notify.done);
    expect(gtag.mock.calls).toEqual([["event", "notify_submit", { locale: "en", item_id: "saju", source_path: "/en/pricing" }]]);
    expect(JSON.stringify(gtag.mock.calls)).not.toContain("example.com");
    delete window.gtag;
    window.localStorage.clear();
  });

  it("sends a fixed reading without asking, when the spot names one", async () => {
    render(<EnNotifyForm copy={notify} errors={api} productId="newyear-2027" sourcePath="/en/birth-card/hermit" />);
    expect(screen.queryByRole("combobox")).toBeNull();
    fill();
    submit();
    await screen.findByText(notify.done);
    expect(sentBodies()).toEqual([{ email: ADDRESS, productId: "newyear-2027", locale: "en", sourcePath: "/en/birth-card/hermit", consent: true }]);
  });

  it("sends nothing and says what is missing: a valid email, a reading, then the consent box", () => {
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    for (const [input, line] of [
      [{ email: "not-an-address" }, notify.errors.email],
      [{ reading: "" }, notify.errors.product],
      [{ consent: false }, notify.errors.consent],
    ] as const) {
      fill(input);
      submit();
      expect(screen.getByRole("alert").textContent, line).toBe(line);
      cleanup();
      render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("words a refusal by its code from api.json, never the server's Korean message; anything else by the default line", async () => {
    for (const [response, line] of [
      [answer(429, { code: "RATE_LIMIT", message: "요청이 잠깐 많았어요." }), api.RATE_LIMIT],
      [answer(400, { code: "BAD_REQUEST", message: "요청을 읽지 못했어요." }), notify.errors.email],
      [answer(404), api.default],
      [answer(500, { code: "constructor" }), api.default],
    ] as const) {
      fetchMock.mockResolvedValueOnce(response);
      render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
      fill();
      submit();
      expect((await screen.findByRole("alert")).textContent).toBe(line);
      expect(document.body.textContent).not.toMatch(/\p{Script=Hangul}/u);
      expect(screen.getByRole("form")).toBeTruthy();
      cleanup();
    }
  });

  it("words the server's BAD_REQUEST as the email line: addresses its own check lets through and the server refuses (app/api/notify/notify.int.test.ts)", async () => {
    for (const email of ["a@b.c", "a..b@example.com", "josé@example.com", "first.last.@example.com", "a@b_c.com"]) {
      fetchMock.mockResolvedValueOnce(answer(400, { code: "BAD_REQUEST", message: "요청을 읽지 못했어요." }));
      render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
      fill({ email });
      submit();
      expect((await screen.findByRole("alert")).textContent, email).toBe(notify.errors.email);
      expect(JSON.parse(String(fetchMock.mock.lastCall?.[1]?.body)), email).toMatchObject({ email });
      cleanup();
    }
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it("words a network failure by the default line", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("offline"));
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill();
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe(api.default);
  });

  it("runs the Turnstile challenge once when the server asks (403 BOT_CHECK with its site key) and sends again with the token", async () => {
    fetchMock.mockResolvedValueOnce(answer(403, { code: "BOT_CHECK", siteKey: "site-key-for-test" }));
    turnstile.token.mockResolvedValueOnce("token-for-test");
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill();
    submit();
    await screen.findByText(notify.done);
    expect(turnstile.token.mock.calls).toEqual([["site-key-for-test", notify.botCheckNote]]);
    expect(fetchMock.mock.calls.map(([, init]) => new Headers(init?.headers).get("x-turnstile-token"))).toEqual([null, "token-for-test"]);
    expect(sentBodies()).toHaveLength(2);
  });

  it("hands the challenge its English note (messages/en/notify.json botCheckNote), never the Korean screens' one", () => {
    expect(notify.botCheckNote).toMatch(/\w/);
    expect(notify.botCheckNote).not.toMatch(/\p{Script=Hangul}/u);
  });

  it("remembers the site key after the first BOT_CHECK: a later submit on this page brings a token from the start and sends once", async () => {
    fetchMock.mockResolvedValueOnce(answer(403, { code: "BOT_CHECK", siteKey: "site-key-for-test" }));
    turnstile.token.mockResolvedValueOnce("token-1").mockResolvedValueOnce("token-2");
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill();
    submit();
    await screen.findByText(notify.done);
    cleanup();
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill({ reading: "tarot" });
    submit();
    await screen.findByText(notify.done);
    expect(turnstile.token.mock.calls).toEqual([
      ["site-key-for-test", notify.botCheckNote],
      ["site-key-for-test", notify.botCheckNote],
    ]);
    expect(fetchMock.mock.calls.map(([, init]) => new Headers(init?.headers).get("x-turnstile-token"))).toEqual([null, "token-1", "token-2"]);
  });

  it("shows the bot-check line when the challenge cannot be passed, and sends no second time", async () => {
    fetchMock.mockResolvedValueOnce(answer(403, { code: "BOT_CHECK", siteKey: "site-key-for-test" }));
    turnstile.token.mockResolvedValueOnce(null);
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill();
    submit();
    expect((await screen.findByRole("alert")).textContent).toBe(api.BOT_CHECK);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("sends once while a request is out: a second submit waits", async () => {
    let release: (response: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => (release = resolve)));
    render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    fill();
    submit();
    await waitFor(() => expect(screen.getByRole("button").textContent).toBe(notify.sending));
    submit();
    release(answer(200, { ok: true }));
    await screen.findByText(notify.done);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("shows the consent box's label and, right under it, the notice of what is kept and for how long, ending with a link to the Privacy Policy", () => {
    const { container } = render(<EnNotifyForm copy={notify} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    expect(notify.consent).toBe("Email me once when the reading I chose goes on sale.");
    const box = screen.getByRole("checkbox", { name: notify.consent });
    expect((box as HTMLInputElement).checked).toBe(false);
    const notice = box.closest("p")!.nextElementSibling!;
    expect(notice.tagName).toBe("P");
    expect(notice.id).not.toBe("");
    expect(box.getAttribute("aria-describedby")).toBe(notice.id);
    expect(notice.textContent).toBe(`${notify.consentNotice} ${notify.consentPrivacy}`);
    const link = within(notice as HTMLElement).getByRole("link", { name: notify.consentPrivacy });
    expect(link.getAttribute("href")).toBe("/en/privacy");
    expectScopedLinks(container);
  });

  it("says the retention and the unsubscribe link in the notice, with none of the draft's review markers", () => {
    expect(notify.consentNotice).toMatch(/^Agreeing is optional, but without it we cannot send you this email\. /);
    expect(notify.consentNotice).toContain("If you sign up for more than one reading, you get one email for each.");
    expect(notify.consentNotice).toContain("We delete them 30 days after we send that email, 30 days after you unsubscribe, or 12 months after you sign up, whichever comes first.");
    expect(notify.consentNotice).toMatch(/To stop the email, use the unsubscribe link; we then delete your details within 30 days\.$/);
    expect(notify.consentPrivacy).toBe("See our Privacy Policy.");
    for (const text of [notify.consent, notify.consentNotice, notify.consentPrivacy]) expect(text).not.toMatch(/[[\]]/);
  });

  it("adds the deletion-request line before the Privacy Policy link only once the copy has one (no support email yet, plan Q8)", () => {
    expect(Object.hasOwn(notify, "consentDeleteRequest")).toBe(false);
    const line = "To have them deleted without delay, write to help@example.com.";
    render(<EnNotifyForm copy={{ ...notify, consentDeleteRequest: line }} errors={api} products={PRODUCTS} sourcePath="/en/pricing" />);
    const notice = document.getElementById(screen.getByRole("checkbox").getAttribute("aria-describedby")!)!;
    expect(notice.textContent).toBe(`${notify.consentNotice} ${line} ${notify.consentPrivacy}`);
  });

  it("thanks the reader without promising a single email in all", () => {
    expect(notify.done).toBe("Thank you. We will write to you when it goes on sale.");
  });

  it("is a client island that imports no English catalog (its copy is handed in) and logs nothing", () => {
    const web = existsSync(join(process.cwd(), "apps/web/app")) ? join(process.cwd(), "apps/web") : process.cwd();
    const source = readFileSync(join(web, "components/notify/NotifyForm.en.tsx"), "utf8");
    expect(source).toMatch(/^\s*["']use client["']/);
    expect(source).not.toMatch(/^\s*import\s+(?!type\b)[^;]*messages\/en\//m);
    expect(source).not.toMatch(/\bconsole\./);
    // The Korean screens' Turnstile module shows a Korean note; the English copy takes the note it is given.
    expect(source).toMatch(/from\s+["']@\/lib\/reading\/turnstile\.en["']/);
    expect(source).not.toMatch(/from\s+["']@\/lib\/reading\/turnstile["']/);
  });
});
