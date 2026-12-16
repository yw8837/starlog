"use client";

import { usePathname } from "next/navigation";
import { useState, type FormEvent } from "react";
import { useT } from "@/components/i18n/LocaleProvider";
import { useLocaleRouter } from "@/components/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { trackEn } from "@/lib/analytics.en";
import { birthCardFor, birthCardPath, solarBirthDateCode, type BirthDateCode } from "@/lib/birthCard";
import { enMonthName } from "@/lib/i18n/enMonths";
import { hrefIn } from "@/lib/i18n/scope";
import { MIN_BIRTH_YEAR, daysInMonth, todayInKorea } from "@/lib/sajuForm";
import s from "./birthCard.module.css";

/** The date being picked; a part stays null until it is picked (no date is ever assumed). Solar only. */
interface DateValue {
  year: number | null;
  month: number | null;
  day: number | null;
}

const EMPTY: DateValue = { year: null, month: null, day: null };
const range = (from: number, to: number) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => (from <= to ? from + i : from - i));
/** Days in the picked month; 31 until the month is picked (a leap year until the year is). */
const daysFor = (value: DateValue) => (value.month === null ? 31 : daysInMonth("solar", value.year ?? 2000, value.month));

const ERROR_KEY = { MISSING: "form.missing", NO_SUCH_DAY: "form.noSuchDay", AFTER_TODAY: "form.afterToday" } as const;
type ErrorCode = keyof typeof ERROR_KEY;

/**
 * Find my card on the English birth card pages (plan 2026-12-02 Stage 2.2): year, month and day (solar only: no lunar
 * calendar in English), then the card's page under /en. The Korean form's way (app/(ko)/birth-card/BirthCardForm.tsx with
 * components/bonds/BirthFields) in an English component of its own, so no Korean CSS module reaches an English page
 * (controller decision 2026-12-06). The date stays in this component's state: added up here and dropped; only the card's
 * slug goes into the address. A refusal is worded from its code (lib/birthCard solarBirthDateCode). `primary`: the gold
 * button on the hub; under a result the quieter one.
 */
export function EnBirthCardForm({ id, primary = true }: { id: string; primary?: boolean }) {
  const t = useT("birthCard");
  const router = useLocaleRouter();
  const pathname = usePathname();
  const [value, setValue] = useState<DateValue>(EMPTY);
  const [error, setError] = useState<ErrorCode | "">("");
  // A day the new month or year does not have moves to its last day: said aloud, as the Korean fields do.
  const [clamped, setClamped] = useState("");
  const today = todayInKorea();

  const change = (patch: Partial<DateValue>) => {
    const next = { ...value, ...patch };
    const day = next.day === null ? null : Math.min(next.day, daysFor(next));
    const wanted = patch.day !== undefined ? patch.day : value.day;
    setClamped(wanted !== null && day !== null && day < wanted ? t("form.clamped", { month: next.month ?? "", wanted, day }) : "");
    setValue({ ...next, day });
    // A new pick answers the message: it goes until the next Find my card.
    setError("");
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { year, month, day } = value;
    if (year === null || month === null || day === null) return setError("MISSING");
    const result = solarBirthDateCode({ calendar: "solar", year, month, day, isLeapMonth: false });
    if ("code" in result) return setError(result.code satisfies BirthDateCode);
    setError("");
    trackEn("tool_start", { tool: "birth_card" });
    const path = birthCardPath(birthCardFor(result.date.year, result.date.month, result.date.day).slug);
    // The same card as the page shown (a friend shared it): back up to it rather than a push that changes nothing.
    if (hrefIn("en", path) === pathname) window.scrollTo({ top: 0 });
    else router.push(path);
  };

  const describedBy = [`${id}-help`, error ? `${id}-error` : ""].filter(Boolean).join(" ");
  const select = (part: keyof DateValue, options: number[]) => (
    <label className={s.dateField}>
      <span className={s.selectWrap}>
        <select
          aria-label={t(`form.${part}.label`)}
          className={s.select}
          value={value[part] ?? ""}
          onChange={(e) => change({ [part]: e.target.value === "" ? null : Number(e.target.value) })}
          aria-invalid={Boolean(error) && value[part] === null}
          aria-describedby={describedBy}
        >
          <option value="">{t(`form.${part}.pick`)}</option>
          {options.map((n) => (
            <option key={n} value={n}>
              {part === "month" ? enMonthName(n) : n}
            </option>
          ))}
        </select>
      </span>
    </label>
  );

  return (
    <form className={s.form} onSubmit={submit} noValidate>
      <fieldset className={s.group}>
        <legend className={s.label}>{t("form.legend")}</legend>
        <div className={s.dateRow}>
          {select("year", range(today.year, MIN_BIRTH_YEAR))}
          {select("month", range(1, 12))}
          {select("day", range(1, daysFor(value)))}
        </div>
        {clamped ? (
          <p className={s.helper} role="status">
            {clamped}
          </p>
        ) : null}
        <p id={`${id}-help`} className={s.helper}>
          {t("form.helper")}
        </p>
        {error ? (
          <p id={`${id}-error`} className={s.error} role="alert">
            {t(ERROR_KEY[error])}
          </p>
        ) : null}
      </fieldset>
      <Button type="submit" block aria-label={t("form.submit")} variant={primary ? "primary" : "secondary"}>
        {t("form.submit")}
      </Button>
    </form>
  );
}
