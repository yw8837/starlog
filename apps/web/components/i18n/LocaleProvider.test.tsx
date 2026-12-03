// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import koCommon from "@/lib/i18n/messages/ko/common.json";
import { pickMessages } from "@/lib/i18n/translate";
import { LocaleProvider, useLocale, useT } from "./LocaleProvider";

function Probe() {
  const t = useT("common");
  return <p data-locale={useLocale()}>{`${t("nav.home")} · ${t("site.homeLabel", { site: t("site.name") })}`}</p>;
}

/** A client component as Korean pages use it: its namespace's Korean JSON is the fallback. */
function FallbackProbe({ fallback }: { fallback?: typeof koCommon }) {
  const t = useT("common", fallback);
  return <p>{t("nav.home")}</p>;
}

describe("LocaleProvider", () => {
  it("reads the provided locale's messages", () => {
    render(
      <LocaleProvider locale="ja" messages={pickMessages("ja", ["common"])}>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByText("ホーム · Starlog ホーム").getAttribute("data-locale")).toBe("ja");
  });

  it("keeps Korean exactly as the components wrote it", () => {
    render(
      <LocaleProvider locale="ko" messages={pickMessages("ko", ["common"])}>
        <Probe />
      </LocaleProvider>,
    );
    expect(screen.getByText("홈 · 스타로그 홈")).toBeTruthy();
  });

  it("merges a nested provider's namespaces over the layout's", () => {
    render(
      <LocaleProvider locale="en" messages={pickMessages("en", ["common"])}>
        <LocaleProvider locale="en" messages={{}}>
          <Probe />
        </LocaleProvider>
      </LocaleProvider>,
    );
    expect(screen.getByText("Home · Starlog home")).toBeTruthy();
  });
});

describe("useT's Korean fallback", () => {
  it("reads the component's own Korean JSON on a Korean page whose providers lack the namespace", () => {
    expect(render(<FallbackProbe fallback={koCommon} />).container.textContent).toBe("홈");
    const nested = render(
      <LocaleProvider locale="ko" messages={{}}>
        <FallbackProbe fallback={koCommon} />
      </LocaleProvider>,
    );
    expect(nested.container.textContent).toBe("홈");
  });

  it("prefers the provider's namespace to the fallback", () => {
    const { container } = render(
      <LocaleProvider locale="en" messages={pickMessages("en", ["common"])}>
        <FallbackProbe fallback={koCommon} />
      </LocaleProvider>,
    );
    expect(container.textContent).toBe("Home");
  });

  it("throws on an English page without the namespace, fallback or not, and on a Korean page without a fallback", () => {
    expect(() =>
      render(
        <LocaleProvider locale="en" messages={{}}>
          <FallbackProbe fallback={koCommon} />
        </LocaleProvider>,
      ),
    ).toThrow(/"common"/);
    expect(() => render(<FallbackProbe />)).toThrow(/"common"/);
  });
});
