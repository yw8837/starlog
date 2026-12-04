// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import Link from "./LocaleLink";
import { LocaleProvider } from "./LocaleProvider";

afterEach(cleanup);

it("prefixes internal links with the page's locale and leaves Korean links unchanged", () => {
  render(
    <>
      <LocaleProvider locale="ja" messages={{}}>
        <Link href="/tarot/new">ja</Link>
        <Link href="/api/version">api</Link>
      </LocaleProvider>
      <LocaleProvider locale="ko" messages={{}}>
        <Link href="/tarot/new">ko</Link>
      </LocaleProvider>
    </>,
  );
  expect(screen.getByText("ja").getAttribute("href")).toBe("/ja/tarot/new");
  expect(screen.getByText("api").getAttribute("href")).toBe("/api/version");
  expect(screen.getByText("ko").getAttribute("href")).toBe("/tarot/new");
});

it("goes through the English scope: a page in it gets /en, the API and files pass through", () => {
  render(
    <LocaleProvider locale="en" messages={{}}>
      <Link href="/login?next=%2Fen">login</Link>
      <Link href={{ pathname: "/privacy", hash: "analytics" }}>privacy</Link>
      <Link href="/api/version">api</Link>
      <Link href="/cards/og/rws1909/major-00.webp">file</Link>
    </LocaleProvider>,
  );
  expect(screen.getByText("login").getAttribute("href")).toBe("/en/login?next=%2Fen");
  expect(screen.getByText("privacy").getAttribute("href")).toBe("/en/privacy#analytics");
  expect(screen.getByText("api").getAttribute("href")).toBe("/api/version");
  expect(screen.getByText("file").getAttribute("href")).toBe("/cards/og/rws1909/major-00.webp");
});

it("throws on an English page for a page outside the scope, string or object href", () => {
  for (const href of ["/today", { pathname: "/guide/tarot" }]) {
    expect(() =>
      render(
        <LocaleProvider locale="en" messages={{}}>
          <Link href={href}>out</Link>
        </LocaleProvider>,
      ),
    ).toThrow(/EN_PATHS/);
  }
});

it("leaves Korean hrefs identical, outside the English scope too", () => {
  render(
    <LocaleProvider locale="ko" messages={{}}>
      <Link href="/today">today</Link>
      <Link href={{ pathname: "/guide/tarot", query: { a: "1" } }}>guide</Link>
    </LocaleProvider>,
  );
  expect(screen.getByText("today").getAttribute("href")).toBe("/today");
  expect(screen.getByText("guide").getAttribute("href")).toBe("/guide/tarot?a=1");
});
