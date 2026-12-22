// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import type { Locale } from "@/lib/i18n/locales";
import pricing from "@/lib/i18n/messages/en/pricing.json";
import sajuFormCopy from "@/lib/i18n/messages/en/sajuForm.json";
import { pickMessages } from "@/lib/i18n/translate";
import { SAJU_PROFILE_KEY } from "@/lib/sajuFlow";
import type { SajuForm } from "@/lib/sajuForm";

/**
 * The English free tools' funnel events (lib/analytics.en.ts, mocked: what is sent and when is its own test's) and the way to
 * /en/pricing on each result (EnPricingCta), present only with the commerce pages on.
 */
const trackEn = vi.hoisted(() => vi.fn((_event: string, _params?: Record<string, unknown>) => true));
const trackEnWhenReady = vi.hoisted(() => vi.fn((_event: string, _params?: Record<string, unknown>) => () => {}));
/** free_result_view's entry (resultEntryEn, its own test's): whatever it answers goes along. */
const resultEntryEn = vi.hoisted(() => vi.fn((_tool: string) => "landing"));
vi.mock("@/lib/analytics.en", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/analytics.en")>()), trackEn, trackEnWhenReady, resultEntryEn }));

const nav = vi.hoisted(() => ({ push: vi.fn(), pathname: "/en/birth-card" }));
vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: nav.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
}));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch: _prefetch, ...rest }: { href: string; prefetch?: boolean; children?: ReactNode } & Record<string, unknown>) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
/** /saju/new, /saju/chart and /saju/grade in the English scope, as their own tests add them. */
const scope = vi.hoisted(() => ({ more: ["/saju/new", "/saju/chart", "/saju/grade", "/saju/grade/how"] as string[] }));
vi.mock("@/lib/i18n/scope", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/i18n/scope")>();
  const { localizeHref } = await import("@/lib/i18n/paths");
  const added = (locale: Locale, path: string) => locale === "en" && scope.more.includes(path);
  return {
    ...actual,
    inScope: (locale: Locale, path: string) => actual.inScope(locale, path) || added(locale, path),
    hrefIn: (locale: Locale, href: string) => (added(locale, href.split(/[?#]/)[0] ?? "") ? localizeHref(locale, href) : actual.hrefIn(locale, href)),
  };
});

const { NowOracleEn } = await import("./now/NowOracleEn");
const { EnBirthCardForm } = await import("./birth-card/EnBirthCardForm");
const { default: EnBirthCardResultPage } = await import("./birth-card/[card]/page");
const { EnSajuForm } = await import("./saju/new/EnSajuForm");
const { default: EnSajuChartPage } = await import("./saju/chart/page");
const { default: EnGradePage } = await import("./saju/grade/page");

const SINGAPORE: SajuForm = { calendar: "solar", year: 1990, month: 6, day: 15, isLeapMonth: false, timeKnown: true, hour: 12, minute: 0, gender: "female", placeId: "sg-singapore" };
const save = (form: SajuForm) => localStorage.setItem(SAJU_PROFILE_KEY, JSON.stringify(form));
const ctas = (container: HTMLElement) => [...container.querySelectorAll("[data-en-pricing-cta]")].map((el) => el.getAttribute("data-en-pricing-cta"));
const commerce = (on: boolean) => vi.stubEnv("NEXT_PUBLIC_EN_COMMERCE_PAGES", on ? "1" : "");

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv("NEXT_PUBLIC_SPLIT_HOSTS", "");
  vi.stubEnv("NEXT_PUBLIC_SAJU_ABROAD", "1");
  vi.stubEnv("NEXT_PUBLIC_LOCALES", undefined);
  vi.stubEnv("NEXT_PUBLIC_LOCALES_PREVIEW", "en");
  commerce(false);
  // the grade card's percentile and anything else asked: nothing to answer
  vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 404 })));
  vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  trackEn.mockClear();
  trackEnWhenReady.mockClear();
  resultEntryEn.mockClear();
  nav.push.mockClear();
  localStorage.clear();
});

describe("/en/now", () => {
  it("tool_start on the pick, free_result_view once the answer opens, and the pricing slot under the result", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0.5);
    render(
      <LocaleProvider locale="en" messages={pickMessages("en", ["now"])}>
        <NowOracleEn instant pricing={<p data-testid="pricing">pricing</p>} />
      </LocaleProvider>,
    );
    expect(screen.queryByTestId("pricing")).toBeNull();
    fireEvent.click(screen.getAllByRole("button", { name: /^Card \d+$/ })[2]!);
    expect(trackEn.mock.calls).toEqual([["tool_start", { tool: "now" }]]);
    await screen.findByTestId("pricing");
    // The answer opens in a timer: the event follows it, so wait for it rather than race the pricing slot.
    await waitFor(() => expect(trackEnWhenReady.mock.calls).toEqual([["free_result_view", { tool: "now", entry: "landing" }]]));
    expect(resultEntryEn).toHaveBeenCalledWith("now");
  });
});

describe("/en/birth-card", () => {
  it("tool_start on a complete date's submit, with the tool only", () => {
    render(
      <LocaleProvider locale="en" messages={pickMessages("en", ["birthCard"])}>
        <EnBirthCardForm id="birth-card" />
      </LocaleProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Find my card" }));
    expect(trackEn).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Year of birth"), { target: { value: "1985" } });
    fireEvent.change(screen.getByLabelText("Month of birth"), { target: { value: "7" } });
    fireEvent.change(screen.getByLabelText("Day of birth"), { target: { value: "23" } });
    fireEvent.click(screen.getByRole("button", { name: "Find my card" }));
    expect(trackEn.mock.calls).toEqual([["tool_start", { tool: "birth_card" }]]);
  });

  it("a card's page: free_result_view as it mounts; the pricing CTA only with the commerce pages on", async () => {
    const off = render(await EnBirthCardResultPage({ params: Promise.resolve({ card: "hermit" }) } as never));
    expect(trackEnWhenReady).toHaveBeenCalledWith("free_result_view", { tool: "birth_card", entry: "landing" });
    expect(ctas(off.container)).toEqual([]);
    cleanup();
    commerce(true);
    const on = render(await EnBirthCardResultPage({ params: Promise.resolve({ card: "hermit" }) } as never));
    expect(ctas(on.container)).toEqual(["birth_card"]);
    const link = screen.getByRole("link", { name: pricing.toolCta.link });
    expect(link.getAttribute("href")).toBe("/en/pricing");
    fireEvent.click(link);
    expect(trackEn).toHaveBeenCalledWith("paid_cta_click", { tool: "birth_card", item_id: "pricing" });
  });
});

describe("/en/saju/new and /en/saju/chart", () => {
  it("no saju_chart start when the form was opened from the grade's Find my grade (?next=grade): that visit started as saju_grade", () => {
    window.history.replaceState(null, "", "/en/saju/new?next=grade");
    render(
      <LocaleProvider locale="en" messages={{}}>
        <EnSajuForm copy={sajuFormCopy} />
      </LocaleProvider>,
    );
    fireEvent.change(screen.getByLabelText("Year of birth"), { target: { value: "1990" } });
    fireEvent.change(screen.getByLabelText("Month of birth"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Day of birth"), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Female" }));
    fireEvent.change(screen.getByLabelText("Country of birth"), { target: { value: "SG" } });
    fireEvent.click(screen.getByRole("checkbox", { name: sajuFormCopy.consent }));
    fireEvent.click(screen.getByRole("button", { name: "See my chart" }));
    expect(nav.push).toHaveBeenCalledWith("/en/saju/chart", undefined);
    expect(trackEn).not.toHaveBeenCalled();
    window.history.replaceState(null, "", "/");
  });

  it("tool_start saju_chart when the form saves the birth and goes to the chart", () => {
    render(
      <LocaleProvider locale="en" messages={{}}>
        <EnSajuForm copy={sajuFormCopy} />
      </LocaleProvider>,
    );
    fireEvent.change(screen.getByLabelText("Year of birth"), { target: { value: "1990" } });
    fireEvent.change(screen.getByLabelText("Month of birth"), { target: { value: "5" } });
    fireEvent.change(screen.getByLabelText("Day of birth"), { target: { value: "15" } });
    fireEvent.click(screen.getByRole("button", { name: "Female" }));
    fireEvent.change(screen.getByLabelText("Country of birth"), { target: { value: "SG" } });
    fireEvent.click(screen.getByRole("checkbox", { name: sajuFormCopy.consent }));
    expect(trackEn).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "See my chart" }));
    expect(nav.push).toHaveBeenCalledWith("/en/saju/chart", undefined);
    expect(trackEn.mock.calls).toEqual([["tool_start", { tool: "saju_chart" }]]);
  });

  it("the chart: free_result_view for the visitor's own chart only (not the example); the pricing CTA only under the visitor's own chart, with the commerce pages on", async () => {
    commerce(true);
    const example = render(<EnSajuChartPage />);
    await act(async () => {});
    expect(trackEnWhenReady).not.toHaveBeenCalled();
    expect(ctas(example.container)).toEqual([]);
    cleanup();
    save(SINGAPORE);
    commerce(false);
    const off = render(<EnSajuChartPage />);
    await waitFor(() => expect(trackEnWhenReady).toHaveBeenCalledWith("free_result_view", { tool: "saju_chart", entry: "landing" }));
    expect(ctas(off.container)).toEqual([]);
    cleanup();
    commerce(true);
    const own = render(<EnSajuChartPage />);
    await waitFor(() => expect(ctas(own.container)).toEqual(["saju_chart"]));
  });
});

describe("/en/saju/grade", () => {
  it("free_result_view for the visitor's own grade card only (not the example); the pricing CTA only with the commerce pages on", async () => {
    const example = render(<EnGradePage />);
    await act(async () => {});
    expect(trackEnWhenReady).not.toHaveBeenCalled();
    expect(ctas(example.container)).toEqual([]);
    cleanup();
    save(SINGAPORE);
    commerce(true);
    const own = render(<EnGradePage />);
    await waitFor(() => expect(trackEnWhenReady).toHaveBeenCalledWith("free_result_view", { tool: "saju_grade", entry: "landing" }));
    expect(ctas(own.container)).toEqual(["saju_grade"]);
  });

  it("tool_start saju_grade when the example's Find my grade is followed (the grade has no form of its own)", async () => {
    render(<EnGradePage />);
    await waitFor(() => expect(document.getElementById("find")).not.toBeNull());
    const link = within(document.getElementById("find")!).getByRole("link", { name: /Find my grade/ });
    expect(link.getAttribute("href")).toBe("/en/saju/new?next=grade");
    expect(trackEn).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(trackEn.mock.calls).toEqual([["tool_start", { tool: "saju_grade" }]]);
  });
});
