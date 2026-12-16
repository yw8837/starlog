"use client";

import { MAX_SUPPORTED_DATE, MIN_SUPPORTED_DATE, SajuError, computeChart, sajuAbroadEnabled, type SajuErrorCode } from "@starlog/core";
import { useRef, useState, type FormEvent, type RefObject } from "react";
import { useLocaleRouter } from "@/components/i18n/navigation";
import { Button } from "@/components/ui/Button";
import { trackEn } from "@/lib/analytics.en";
import { INTL_PLACE_GROUPS, borrowedClockNote, sanitizeSajuFormIntl, toSajuInputIntl, type IntlCountry } from "@/lib/birthPlacesIntl";
import { enMonthName } from "@/lib/i18n/enMonths";
import type { MessageValues } from "@/lib/i18n/format";
import { MIN_BIRTH_YEAR, daysInMonth, todayInKorea, type Gender, type SajuForm } from "@/lib/sajuForm";
import { enSajuProfileStore } from "./enSajuProfile";
import { copyT, type SajuFormCopy, type SajuFormKey } from "./sajuFormCopy";
import s from "./sajuNew.module.css";

/** The form while it is filled in: nothing is assumed, so every part stays empty (null, "") until it is picked. Solar only. */
interface Draft {
  year: number | null;
  month: number | null;
  day: number | null;
  timeKnown: boolean;
  hour: number | null;
  minute: number | null;
  gender: Gender | null;
  country: IntlCountry | "";
  placeId: string;
}

const EMPTY: Draft = { year: null, month: null, day: null, timeKnown: false, hour: null, minute: null, gender: null, country: "", placeId: "" };

type Field = "date" | "time" | "gender" | "place" | "consent" | "form";
type Message = { key: SajuFormKey; values?: MessageValues };
type Errors = Partial<Record<Field, Message>>;
/** Focus goes to the first problem, top to bottom. */
const ERROR_ORDER: readonly Field[] = ["date", "time", "gender", "place", "consent", "form"];

/** The engine's refusals by code, worded here (its own message is Korean). A solar date cannot raise the two calendar codes. */
const REFUSAL: Readonly<Record<SajuErrorCode, { field: Field; message: Message }>> = {
  NONEXISTENT_CIVIL_TIME: { field: "time", message: { key: "error.time" } },
  INVALID_LUNAR_DATE: { field: "date", message: { key: "error.date" } },
  INVALID_INPUT: { field: "date", message: { key: "error.date" } },
  // Years as strings: formatMessage groups numbers ("1,800").
  OUT_OF_RANGE: { field: "date", message: { key: "error.range", values: { min: String(MIN_SUPPORTED_DATE.year), max: String(MAX_SUPPORTED_DATE.year) } } },
  UNSUPPORTED_PLACE: { field: "place", message: { key: "error.place" } },
  INVALID_POLICY: { field: "form", message: { key: "error.policy" } },
  UNSUPPORTED_CALENDAR: { field: "date", message: { key: "error.date" } },
};

const GENDERS = ["female", "male"] as const satisfies readonly Gender[];

const range = (from: number, to: number) => Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => (from <= to ? from + i : from - i));
/** Days in the picked month; 31 until the month is picked (a leap year until the year is). */
const daysFor = (draft: Pick<Draft, "year" | "month">) => (draft.month === null ? 31 : daysInMonth("solar", draft.year ?? 2000, draft.month));
const dayNumber = (year: number, month: number, day: number) => year * 10_000 + month * 100 + day;
const pad = (n: number) => String(n).padStart(2, "0");

/** The countries offered: places abroad only with NEXT_PUBLIC_SAJU_ABROAD=1 (the engine refuses them otherwise), else South Korea alone. */
const offeredGroups = () => (sajuAbroadEnabled() ? INTL_PLACE_GROUPS : INTL_PLACE_GROUPS.filter((group) => group.id === "KR"));

/**
 * A saved birth as the starting draft. A lunar date (saved by the Korean form) is left empty rather than shown as a solar
 * one, and a place this form does not list (the Korean select has 161) is left to pick; the rest is kept.
 */
function draftOf(profile: SajuForm | null, groups: ReturnType<typeof offeredGroups>): Draft {
  if (!profile) return EMPTY;
  const place = groups.flatMap((group) => group.places).find((candidate) => candidate.id === profile.placeId);
  const solar = profile.calendar === "solar";
  return {
    year: solar ? profile.year : null,
    month: solar ? profile.month : null,
    day: solar ? profile.day : null,
    timeKnown: profile.timeKnown,
    hour: profile.hour,
    minute: profile.minute,
    gender: profile.gender,
    country: place?.country ?? "",
    placeId: place?.id ?? "",
  };
}

/** Empty fields first (all at once); with none, the engine's one refusal or a date after today; else the form to save. */
function check(draft: Draft): { form: SajuForm } | { errors: Errors } {
  const errors: Errors = {};
  const { year, month, day, gender } = draft;
  if (year === null || month === null || day === null) errors.date = { key: "error.blank.date" };
  if (draft.timeKnown && (draft.hour === null || draft.minute === null)) errors.time = { key: "error.blank.time" };
  if (gender === null) errors.gender = { key: "error.blank.gender" };
  if (!draft.placeId) errors.place = { key: "error.blank.place" };
  if (year === null || month === null || day === null || gender === null || errors.time || errors.place) return { errors };

  const form = sanitizeSajuFormIntl({
    calendar: "solar", year, month, day, isLeapMonth: false, timeKnown: draft.timeKnown, hour: draft.hour, minute: draft.minute, gender, placeId: draft.placeId,
  });
  if (!form) return { errors: { form: { key: "error.unknown" } } };
  try {
    computeChart(toSajuInputIntl(form));
  } catch (error) {
    const refusal = error instanceof SajuError ? REFUSAL[error.code] : undefined;
    return { errors: refusal ? { [refusal.field]: refusal.message } : { form: { key: "error.unknown" } } };
  }
  const today = todayInKorea();
  if (dayNumber(year, month, day) > dayNumber(today.year, today.month, today.day)) return { errors: { date: { key: "error.afterToday" } } };
  return { form };
}

/**
 * The English Four Pillars (Saju) form (plan 2026-12-02 5.1), the Korean SajuForm's fields in an English component of its
 * own (controller decision 2026-12-06, as EnBirthCardForm), on its own CSS module: a solar date; the time or "I don't
 * know"; the gender the engine needs to set the 10-year Luck Pillars' direction, as two options neither picked; country
 * then city (lib/birthPlacesIntl.ts); and the Korean form's consent. No 연애·일 status chips, no topic. It starts from the
 * saved profile once the browser has read it (the Korean form's remount, so the fields start from it), saves the checked
 * form under the Korean form's key (./enSajuProfile.ts) and opens /en/saju/chart. Birth data never goes into the address.
 * The English premium readings (plan 2026-12-07 task 8.5) reuse it with `onDone`: the checked form goes there instead, nothing
 * is saved and nothing opens; `fresh` starts empty rather than from the saved profile (the other person's birth).
 */
export function EnSajuForm({ copy, onDone, fresh = false }: { copy: SajuFormCopy; onDone?: (form: SajuForm) => void; fresh?: boolean }) {
  const saved = enSajuProfileStore.useValue();
  const profile = fresh ? null : saved;
  return <Fields key={profile ? "saved" : "fresh"} copy={copy} profile={profile ?? null} ready={fresh || saved !== undefined} onDone={onDone} />;
}

/** `ready`: the saved profile has been read (after hydration); until then the selects take no pick, as on the Korean form. */
function Fields({ copy, profile, ready, onDone }: { copy: SajuFormCopy; profile: SajuForm | null; ready: boolean; onDone?: (form: SajuForm) => void }) {
  const t = copyT(copy);
  const router = useLocaleRouter();
  const groups = offeredGroups();
  const [draft, setDraft] = useState<Draft>(() => draftOf(profile, groups));
  const [consent, setConsent] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  const yearRef = useRef<HTMLSelectElement>(null);
  const hourRef = useRef<HTMLSelectElement>(null);
  const genderRef = useRef<HTMLButtonElement>(null);
  const countryRef = useRef<HTMLSelectElement>(null);
  const cityRef = useRef<HTMLSelectElement>(null);
  const consentRef = useRef<HTMLInputElement>(null);
  const submitRef = useRef<HTMLDivElement>(null);
  const focusTargets: Record<Field, RefObject<HTMLElement | null>> = {
    date: yearRef,
    time: hourRef,
    gender: genderRef,
    place: draft.country ? cityRef : countryRef,
    consent: consentRef,
    form: submitRef,
  };

  const places = groups.find((group) => group.id === draft.country)?.places ?? [];
  const borrowed = borrowedClockNote(draft.placeId, draft.year);

  // Any edit clears the field messages (they can depend on several fields); consent keeps its own until the box is ticked.
  const change = (patch: Partial<Draft>) => {
    const next = { ...draft, ...patch };
    setDraft({ ...next, day: next.day === null ? null : Math.min(next.day, daysFor(next)) });
    setErrors((prev) => (prev.consent ? { consent: prev.consent } : {}));
  };

  const pickCountry = (country: IntlCountry | "") => {
    const offered = groups.find((group) => group.id === country)?.places ?? [];
    // A country with one place (Singapore, Hong Kong) has it picked; otherwise the city waits for a pick.
    change({ country, placeId: offered.length === 1 ? (offered[0]?.id ?? "") : "" });
  };

  const describedBy = (key: Field, helper?: string) => [helper, errors[key] ? `${key}-error` : undefined].filter(Boolean).join(" ") || undefined;
  /** A select's pick: its placeholder ("") is no pick, never 0. */
  const changeNumber = (part: "year" | "month" | "day" | "hour" | "minute", value: string) => {
    const next = { ...draft };
    next[part] = value === "" ? null : Number(value);
    change(next);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = check(draft);
    const next: Errors = "errors" in result ? { ...result.errors } : {};
    if (!consent) next.consent = { key: "error.consent" };
    setErrors(next);
    const first = ERROR_ORDER.find((key) => next[key]);
    if (first) {
      focusTargets[first].current?.focus();
      return;
    }
    if (!("form" in result)) return;
    if (onDone) {
      onDone(result.form);
      return;
    }
    enSajuProfileStore.save(result.form);
    // The free chart started (a premium form handing the birth back, above, is no free tool's start; nor a visit the grade's
    // Find my grade opened, ?next=grade, already counted as saju_grade's start).
    if (new URLSearchParams(window.location.search).get("next") !== "grade") trackEn("tool_start", { tool: "saju_chart" });
    router.push("/saju/chart");
  };

  const fieldError = (key: Field) => {
    const message = errors[key];
    return message ? (
      <p id={`${key}-error`} className={s.error} role="alert">
        {t(message.key, message.values)}
      </p>
    ) : null;
  };

  const dateSelect = (part: "year" | "month" | "day", options: number[], ref?: RefObject<HTMLSelectElement | null>) => (
    <label className={s.field}>
      <span className={s.selectWrap}>
        <select
          ref={ref}
          aria-label={t(`date.${part}.label`)}
          className={s.select}
          disabled={!ready}
          value={draft[part] ?? ""}
          onChange={(e) => changeNumber(part, e.target.value)}
          aria-invalid={Boolean(errors.date)}
          aria-describedby={describedBy("date", "date-help")}
        >
          <option value="">{t(`date.${part}.pick`)}</option>
          {options.map((n) => (
            <option key={n} value={n}>
              {part === "month" ? enMonthName(n) : n}
            </option>
          ))}
        </select>
      </span>
    </label>
  );

  const timeSelect = (part: "hour" | "minute", options: number[], ref?: RefObject<HTMLSelectElement | null>) => (
    <label className={s.field}>
      <span className={s.selectWrap}>
        <select
          ref={ref}
          aria-label={t(`time.${part}.label`)}
          className={s.select}
          value={draft[part] ?? ""}
          onChange={(e) => changeNumber(part, e.target.value)}
          aria-invalid={Boolean(errors.time)}
          aria-describedby={describedBy("time", "time-help")}
        >
          <option value="">{t(`time.${part}.pick`)}</option>
          {options.map((n) => (
            <option key={n} value={n}>
              {pad(n)}
            </option>
          ))}
        </select>
      </span>
    </label>
  );

  const segment = (pressed: boolean, label: string, onClick: () => void, ref?: RefObject<HTMLButtonElement | null>) => (
    <button key={label} ref={ref} type="button" className={pressed ? `${s.segment} ${s.segmentActive}` : s.segment} aria-pressed={pressed} onClick={onClick}>
      {label}
    </button>
  );

  return (
    <form className={s.form} onSubmit={onSubmit} noValidate>
      <fieldset className={s.group}>
        <legend className={s.label}>{t("date.legend")}</legend>
        <div className={s.row}>
          {dateSelect("year", range(todayInKorea().year, MIN_BIRTH_YEAR), yearRef)}
          {dateSelect("month", range(1, 12))}
          {dateSelect("day", range(1, daysFor(draft)))}
        </div>
        <p id="date-help" className={s.helper}>
          {t("date.helper")}
        </p>
        {fieldError("date")}
      </fieldset>

      <fieldset className={s.group}>
        <legend className={s.label}>{t("time.legend")}</legend>
        <div className={s.segmented} role="group" aria-label={t("time.question")} aria-describedby="time-help">
          {segment(draft.timeKnown, t("time.known"), () => change({ timeKnown: true }))}
          {segment(!draft.timeKnown, t("time.unknown"), () => change({ timeKnown: false }))}
        </div>
        {draft.timeKnown ? (
          <div className={`${s.row} ${s.timeRow}`}>
            {timeSelect("hour", range(0, 23), hourRef)}
            {timeSelect("minute", range(0, 59))}
          </div>
        ) : null}
        <p id="time-help" className={s.helper}>
          {t("time.helper")}
        </p>
        {fieldError("time")}
      </fieldset>

      <fieldset className={s.group} aria-describedby={describedBy("gender", "gender-help")}>
        <legend className={s.label}>{t("gender.legend")}</legend>
        <div className={s.segmented}>
          {GENDERS.map((gender, i) => segment(draft.gender === gender, t(`gender.${gender}`), () => change({ gender }), i === 0 ? genderRef : undefined))}
        </div>
        <p id="gender-help" className={s.helper}>
          {t("gender.helper")}
        </p>
        {fieldError("gender")}
      </fieldset>

      <fieldset className={s.group}>
        <legend className={s.label}>{t("place.legend")}</legend>
        <div className={s.stack}>
          <span className={s.selectWrap}>
            <select
              ref={countryRef}
              aria-label={t("place.country.label")}
              className={s.select}
              disabled={!ready}
              value={draft.country}
              onChange={(e) => pickCountry(e.target.value as IntlCountry | "")}
              aria-invalid={Boolean(errors.place) && !draft.country}
              aria-describedby={describedBy("place")}
            >
              <option value="">{t("place.country.pick")}</option>
              {groups.map((group) => (
                <option key={group.id} value={group.id}>
                  {group.label}
                </option>
              ))}
            </select>
          </span>
          <span className={s.selectWrap}>
            <select
              ref={cityRef}
              aria-label={t("place.city.label")}
              className={s.select}
              disabled={!ready || !draft.country}
              value={draft.placeId}
              onChange={(e) => change({ placeId: e.target.value })}
              aria-invalid={Boolean(errors.place) && Boolean(draft.country)}
              aria-describedby={describedBy("place")}
            >
              <option value="">{t("place.city.pick")}</option>
              {places.map((place) => (
                <option key={place.id} value={place.id}>
                  {place.label}
                </option>
              ))}
            </select>
          </span>
        </div>
        {/* ODbL attribution for the longitudes (lib/birthPlacesIntl.ts), as text: an English page links only inside its scope. */}
        <p className={s.helper}>{t("place.credit")}</p>
        {borrowed && draft.timeKnown ? (
          <p className={s.helper} role="note">
            {t("place.history", { city: borrowed.city, zoneCity: borrowed.zoneCity, before: String(borrowed.before) })}
          </p>
        ) : null}
        {fieldError("place")}
      </fieldset>

      <div className={s.consent}>
        <label className={s.check}>
          <input
            ref={consentRef}
            type="checkbox"
            checked={consent}
            onChange={(e) => {
              setConsent(e.target.checked);
              if (e.target.checked) setErrors(({ consent: _cleared, ...rest }) => rest);
            }}
            aria-invalid={Boolean(errors.consent)}
            aria-describedby={describedBy("consent")}
            aria-required
          />
          <span className={s.box} aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <path d="m5 12.5 4.5 4.5L19 7.5" />
            </svg>
          </span>
          <span>{t("consent")}</span>
        </label>
        {fieldError("consent")}
      </div>

      <div ref={submitRef} tabIndex={-1} className={s.submit}>
        {fieldError("form")}
        <Button type="submit" block trailing="→">
          {t("submit")}
        </Button>
      </div>
    </form>
  );
}
