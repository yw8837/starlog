// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocaleProvider } from "@/components/i18n/LocaleProvider";
import { pickMessages } from "@/lib/i18n/translate";
import { EnBirthCardForm } from "./EnBirthCardForm";

const nav = vi.hoisted(() => ({ push: vi.fn(), pathname: "/en/birth-card" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: nav.push, replace: vi.fn(), prefetch: vi.fn() }),
  usePathname: () => nav.pathname,
}));

/** A refusal code the date check is made to give (null: the real check), for the codes the solar-only fields cannot reach. */
const refuse = vi.hoisted(() => ({ code: null as null | "NO_SUCH_DAY" | "AFTER_TODAY" }));
vi.mock("@/lib/birthCard", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/birthCard")>();
  return {
    ...actual,
    solarBirthDateCode: (...args: Parameters<typeof actual.solarBirthDateCode>) => (refuse.code ? { code: refuse.code } : actual.solarBirthDateCode(...args)),
  };
});

const HANGUL = /[가-힣ᄀ-ᇿ㄰-㆏]/;

let setItem: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  refuse.code = null;
  setItem = vi.spyOn(Storage.prototype, "setItem");
});
afterEach(() => {
  cleanup();
  nav.push.mockClear();
  nav.pathname = "/en/birth-card";
  vi.restoreAllMocks();
});

function renderForm() {
  return render(
    <LocaleProvider locale="en" messages={pickMessages("en", ["birthCard"])}>
      <EnBirthCardForm id="birth-card" />
    </LocaleProvider>,
  );
}

function pick(year: string, month: string, day: string) {
  fireEvent.change(screen.getByLabelText("Year of birth"), { target: { value: year } });
  fireEvent.change(screen.getByLabelText("Month of birth"), { target: { value: month } });
  fireEvent.change(screen.getByLabelText("Day of birth"), { target: { value: day } });
}

const find = () => fireEvent.click(screen.getByRole("button", { name: "Find my card" }));

describe("the English birth card form (plan 2026-12-02 Stage 2.2)", () => {
  it("asks for a solar date only: year, month and day, no lunar choice and no leap-month box, and nothing Korean", () => {
    const { container } = renderForm();
    expect(screen.getByRole("group", { name: "Date of birth" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /음력|양력|lunar|solar/i })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(container.textContent).not.toMatch(/음력|lunar/i);
    for (const [label, first] of [
      ["Year of birth", "Year"],
      ["Month of birth", "Month"],
      ["Day of birth", "Day"],
    ] as const) {
      const select = screen.getByLabelText(label) as HTMLSelectElement;
      expect(select.options[0]?.textContent, label).toBe(first);
      expect(select.value, label).toBe("");
    }
    expect(container.innerHTML).not.toMatch(HANGUL);
  });

  it("shows month names while the submitted values stay the month numbers", () => {
    renderForm();
    const month = screen.getByLabelText("Month of birth") as HTMLSelectElement;
    const options = [...month.options].slice(1);
    expect(options.map((o) => o.textContent)).toEqual(["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]);
    expect(options.map((o) => o.value)).toEqual(Array.from({ length: 12 }, (_, i) => String(i + 1)));
    // Years and days stay numbers.
    expect((screen.getByLabelText("Day of birth") as HTMLSelectElement).options[1]?.textContent).toBe("1");
  });

  it("gives the submit button the accessible name Find my card", () => {
    renderForm();
    const button = screen.getByRole("button", { name: "Find my card" });
    expect(button.getAttribute("type")).toBe("submit");
    expect(button.getAttribute("aria-label")).toBe("Find my card");
  });

  it("pushes /en/birth-card/<slug> on Find my card, with nothing but the card's slug in the address, and keeps the date nowhere", () => {
    renderForm();
    const form = screen.getByRole("button", { name: "Find my card" }).closest("form")!;
    expect(form.getAttribute("action")).toBeNull();
    pick("1990", "5", "15");
    find();
    // 1+9+9+0+0+5+1+5 = 30 → 3, The Empress
    expect(nav.push).toHaveBeenCalledExactlyOnceWith("/en/birth-card/empress", undefined);
    expect(setItem).not.toHaveBeenCalled();
    expect(form.querySelectorAll("[name]")).toHaveLength(0);
  });

  it("goes back up instead of pushing when the card found is the page already shown", () => {
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => undefined);
    nav.pathname = "/en/birth-card/empress";
    renderForm();
    pick("1990", "5", "15");
    find();
    expect(nav.push).not.toHaveBeenCalled();
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0 });
  });

  it("says what is missing in English and goes nowhere until the date is whole; a new pick clears the message", () => {
    renderForm();
    fireEvent.change(screen.getByLabelText("Year of birth"), { target: { value: "1990" } });
    find();
    expect(screen.getByRole("alert").textContent).toBe("Please pick your full date of birth");
    expect(nav.push).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Month of birth"), { target: { value: "5" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("refuses a day after today in Korea, in English, and goes nowhere", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-10-22T12:00:00+09:00"));
    try {
      renderForm();
      pick("2026", "12", "31");
      find();
      expect(screen.getByRole("alert").textContent).toBe("You can't pick a date after today.");
      expect(nav.push).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it("words each refusal by its code, never by the Korean words", () => {
    for (const [code, line] of [
      ["NO_SUCH_DAY", "That date doesn't exist. Please check it."],
      ["AFTER_TODAY", "You can't pick a date after today."],
    ] as const) {
      refuse.code = code;
      const { container } = renderForm();
      pick("1990", "5", "15");
      find();
      expect(screen.getByRole("alert").textContent, code).toBe(line);
      expect(container.innerHTML, code).not.toMatch(HANGUL);
      expect(nav.push, code).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it("moves a day the month does not have to its last day and says so in English", () => {
    renderForm();
    pick("2023", "1", "31");
    fireEvent.change(screen.getByLabelText("Month of birth"), { target: { value: "2" } });
    expect((screen.getByLabelText("Day of birth") as HTMLSelectElement).value).toBe("28");
    expect(screen.getByRole("status").textContent).toBe("Month 2 has no day 31, so it's now 28. Please check it's right.");
    expect(within(screen.getByRole("group", { name: "Date of birth" })).getByText("Used only to find your card: it isn't saved, and it never goes into the address.")).toBeTruthy();
  });
});
