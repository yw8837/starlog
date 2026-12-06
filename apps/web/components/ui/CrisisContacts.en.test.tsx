// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EN_EMERGENCY_LABEL, EN_URGENT_LEAD, EN_URGENT_LOCAL, crisisLead } from "@/lib/i18n/crisis";
import { CrisisContactsEn } from "./CrisisContacts.en";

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

describe("CrisisContactsEn", () => {
  it("leads with the English line, then the directory, every helpline and Korea's last, each number a tel: link", () => {
    inTimeZone("Europe/London");
    const { container } = render(<CrisisContactsEn />);
    expect(screen.getByText(crisisLead("en"))).toBeTruthy();
    expect(shownLines()).toEqual([LINE.directory, LINE.us, LINE.uk, LINE.sg, LINE.befrienders, LINE.heal, LINE.korea]);
    expect(telLinks(container)).toEqual(["tel:988", "tel:116123", "tel:1767", "tel:+603-76272929", "tel:15555", "tel:109"]);
    expect(screen.getByRole("link", { name: LINE.directory }).getAttribute("href")).toBe("https://findahelpline.com/");
    expect(screen.getByRole("list", { name: "Helplines" })).toBeTruthy();
    expect(container.textContent).not.toMatch(/[가-힣]/);
  });

  it("puts Singapore's line first in Singapore's time zone, Korea's still last", () => {
    inTimeZone("Asia/Singapore");
    render(<CrisisContactsEn />);
    expect(shownLines()).toEqual([LINE.sg, LINE.directory, LINE.us, LINE.uk, LINE.befrienders, LINE.heal, LINE.korea]);
  });

  it.each(["Asia/Kuala_Lumpur", "Asia/Kuching"])("puts Malaysia's lines first in %s, Korea's still last", (timeZone) => {
    inTimeZone(timeZone);
    render(<CrisisContactsEn />);
    expect(shownLines()).toEqual([LINE.befrienders, LINE.heal, LINE.directory, LINE.us, LINE.uk, LINE.sg, LINE.korea]);
  });

  it("renders the directory first on the server, which has no browser time zone", () => {
    inTimeZone("Asia/Singapore");
    const page = document.createElement("div");
    page.innerHTML = renderToString(<CrisisContactsEn />);
    expect(shownLines(page)).toEqual([LINE.directory, LINE.us, LINE.uk, LINE.sg, LINE.befrienders, LINE.heal, LINE.korea]);
  });

  it("can leave the lead out", () => {
    const { container } = render(<CrisisContactsEn lead={false} />);
    expect(container.textContent).not.toContain(crisisLead("en"));
    expect(telLinks(container)).toHaveLength(6);
  });
});

describe("CrisisContactsEn urgent (a means or a plan named: the emergency number first, as the Korean CrisisContacts urgent)", () => {
  const emergencyList = () => screen.queryByRole("list", { name: EN_EMERGENCY_LABEL });

  it("shows no emergency block unless urgent", () => {
    inTimeZone("Asia/Singapore");
    const { container } = render(<CrisisContactsEn />);
    expect(emergencyList()).toBeNull();
    expect(container.textContent).not.toContain(EN_URGENT_LEAD);
    expect(container.textContent).not.toContain(EN_URGENT_LOCAL);
  });

  it("puts Singapore's 995 (ambulance) first in Singapore's time zone, after the lead and before the helplines, as a tel: link", () => {
    inTimeZone("Asia/Singapore");
    const { container } = render(<CrisisContactsEn urgent />);
    const list = emergencyList()!;
    expect(shownLines(list)).toEqual(["Ambulance (Singapore) 995"]);
    expect(telLinks(list)).toEqual(["tel:995"]);
    expect(list.previousElementSibling?.textContent).toBe(EN_URGENT_LEAD);
    const order = [...container.querySelectorAll("p, [role=list]")].map((el) => el.getAttribute("aria-label") ?? el.textContent);
    expect(order.indexOf(crisisLead("en"))).toBe(0);
    expect(order.indexOf(EN_EMERGENCY_LABEL)).toBeLessThan(order.indexOf("Helplines"));
    // the helplines as without urgent, Singapore's first
    expect(shownLines(screen.getByRole("list", { name: "Helplines" }))).toEqual([LINE.sg, LINE.directory, LINE.us, LINE.uk, LINE.befrienders, LINE.heal, LINE.korea]);
    expect(telLinks(container)[0]).toBe("tel:995");
    expect(container.textContent).not.toMatch(/[가-힣]/);
  });

  it.each(["Asia/Kuala_Lumpur", "Asia/Kuching"])("puts Malaysia's 999 first in %s", (timeZone) => {
    inTimeZone(timeZone);
    const { container } = render(<CrisisContactsEn urgent />);
    expect(shownLines(emergencyList()!)).toEqual(["Emergency services (Malaysia) 999"]);
    expect(telLinks(container)[0]).toBe("tel:999");
  });

  it.each(["Europe/London", "America/New_York", "Asia/Seoul"])("in %s says to call the local emergency number, with no number of its own", (timeZone) => {
    inTimeZone(timeZone);
    const { container } = render(<CrisisContactsEn urgent />);
    expect(screen.getByText(EN_URGENT_LOCAL)).toBeTruthy();
    expect(emergencyList()).toBeNull();
    expect(telLinks(container)).toEqual(["tel:988", "tel:116123", "tel:1767", "tel:+603-76272929", "tel:15555", "tel:109"]);
    expect(container.textContent).not.toMatch(/995|999/);
  });

  it("renders the neutral line on the server, which has no browser time zone", () => {
    inTimeZone("Asia/Singapore");
    const page = document.createElement("div");
    page.innerHTML = renderToString(<CrisisContactsEn urgent />);
    expect(page.textContent).toContain(EN_URGENT_LOCAL);
    expect(page.querySelector(`[aria-label="${EN_EMERGENCY_LABEL}"]`)).toBeNull();
  });
});
