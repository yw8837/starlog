/** Month names for the English date selects (short, so three selects fit one row at 375px); the option's value stays the month number. */
export const EN_MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

/** The name of month 1-12; anything else (a year, a day) is shown as its number. */
export const enMonthName = (n: number): string => EN_MONTH_NAMES[n - 1] ?? String(n);
