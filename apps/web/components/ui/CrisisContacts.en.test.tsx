// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { crisisLead } from "@/lib/i18n/crisis";
import { CrisisContacts } from "./CrisisContacts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** The browser's time zone, as Intl reports it. */
const inTimeZone = (timeZone: string) =>
  vi.spyOn(Intl.DateTimeFormat.prototype, "resolvedOptions").mockReturnValue({ timeZone } as Intl.ResolvedDateTimeFormatOptions);

/** Each line as shown, numbers and hours as the official pages give them (lib/i18n/crisis.ts, checked 2026-12-06). */
const LINE = {
  directory: "Find a helpline in your country",
  us: "988 Suicide & Crisis Lifeline (US) 988 · call or text, 24/7",
  uk: "Samaritans (UK and Ireland) 116 123 · 24/7",
  sg: "Samaritans of Singapore (SOS) 1767 · 24 hours",
  befrienders: "Befrienders Kuala Lumpur (Malaysia) +603-7627 2929 · 24 hours",
  heal: "Talian HEAL (Malaysia) 15555 · 8am to midnight, every day including public holidays",
  korea: "In Korea: suicide prevention line 109 · 24/7",
};

const shownLines = (root: ParentNode = document) => [...root.querySelectorAll('[role="listitem"]')].map((line) => line.textContent);
const telLinks = (root: ParentNode) => [...root.querySelectorAll<HTMLAnchorElement>('a[href^="tel:"]')].map((a) => a.getAttribute("href"));

describe("CrisisContacts in English", () => {
  it("leads with the English line, then the directory, every helpline and Korea's last, each number a tel: link", () => {
    inTimeZone("Europe/London");
    const { container } = render(<CrisisContacts locale="en" />);
    expect(screen.getByText(crisisLead("en"))).toBeTruthy();
    expect(shownLines()).toEqual([LINE.directory, LINE.us, LINE.uk, LINE.sg, LINE.befrienders, LINE.heal, LINE.korea]);
    expect(telLinks(container)).toEqual(["tel:988", "tel:116123", "tel:1767", "tel:+603-76272929", "tel:15555", "tel:109"]);
    expect(screen.getByRole("link", { name: LINE.directory }).getAttribute("href")).toBe("https://findahelpline.com/");
    expect(screen.getByRole("list", { name: "Helplines" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/[가-힣]/);
  });

  it("puts Singapore's line first in Singapore's time zone, Korea's still last", () => {
    inTimeZone("Asia/Singapore");
    render(<CrisisContacts locale="en" />);
    expect(shownLines()).toEqual([LINE.sg, LINE.directory, LINE.us, LINE.uk, LINE.befrienders, LINE.heal, LINE.korea]);
  });

  it.each(["Asia/Kuala_Lumpur", "Asia/Kuching"])("puts Malaysia's lines first in %s, Korea's still last", (timeZone) => {
    inTimeZone(timeZone);
    render(<CrisisContacts locale="en" />);
    expect(shownLines()).toEqual([LINE.befrienders, LINE.heal, LINE.directory, LINE.us, LINE.uk, LINE.sg, LINE.korea]);
  });

  it("renders the directory first on the server, which has no browser time zone", () => {
    inTimeZone("Asia/Singapore");
    const page = document.createElement("div");
    page.innerHTML = renderToString(<CrisisContacts locale="en" />);
    expect(shownLines(page)).toEqual([LINE.directory, LINE.us, LINE.uk, LINE.sg, LINE.befrienders, LINE.heal, LINE.korea]);
  });

  it("can leave the lead out", () => {
    const { container } = render(<CrisisContacts locale="en" lead={false} />);
    expect(container.textContent).not.toContain(crisisLead("en"));
    expect(telLinks(container)).toHaveLength(6);
  });
});
