import { formatMessage, type MessageValues } from "@/lib/i18n/format";
import copy from "@/lib/i18n/messages/en/gradeScreen.json";

/**
 * The English grade screens' own words (lib/i18n/messages/en/gradeScreen.json, agent drafts), for their server pages and
 * client parts alike: a plain module as lib/sajuGrade.en.ts is (gradeScreen is no registered namespace, so useT cannot hand
 * it out). English pages only: nothing Korean imports this folder.
 */
export const GRADE_SCREEN_EN = copy;

export const tEn = (source: string, values: MessageValues = {}): string => formatMessage(source, values, "en");

/** "20 May 1991", as the English birth card writes dates. */
export const longDateEn = (year: number, month: number, day: number): string =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(Date.UTC(year, month - 1, day));
