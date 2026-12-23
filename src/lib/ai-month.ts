/**
 * Billing months of the AI gateway: months of the Persian calendar in Tehran's time,
 * whatever the panel's language or the browser's time zone.
 */

/** Same shape as AiMonth in ai.proto. */
export interface BillingMonth {
  year: number;
  month: number;
}

/** The server keeps the detail of calls for 24 months; statements are never deleted. */
const DETAIL_MONTHS = 24;
/** The AI gateway did not exist before Azar 1405, so no filter offers an earlier month. */
const FIRST_MONTH: BillingMonth = { year: 1405, month: 9 };
const DAY_MS = 24 * 60 * 60 * 1000;
/** Iran has had no daylight saving time since 2022. */
const TEHRAN_OFFSET_MS = 3.5 * 60 * 60 * 1000;

const persianParts = new Intl.DateTimeFormat("en-u-ca-persian-nu-latn", {
  timeZone: "Asia/Tehran",
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

function toPersian(date: Date): BillingMonth & { day: number } {
  const parts = persianParts.formatToParts(date);
  const part = (type: "year" | "month" | "day") => Number(parts.find((p) => p.type === type)?.value);
  return { year: part("year"), month: part("month"), day: part("day") };
}

/** Midnight in Tehran at the start of a Persian date; null if there is no such day (e.g. 31 Mehr). */
export function persianDate(year: number, month: number, day: number): Date | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  // The year starts on 20 or 21 March; months 1 to 6 have 31 days, the others 30 (the last 29 or 30).
  const daysBefore = month <= 7 ? (month - 1) * 31 : 186 + (month - 7) * 30;
  const estimate = Date.UTC(year + 621, 2, 21) - TEHRAN_OFFSET_MS + (daysBefore + day - 1) * DAY_MS;
  for (const shift of [0, -1, 1]) {
    const date = new Date(estimate + shift * DAY_MS);
    const found = toPersian(date);
    if (found.year === year && found.month === month && found.day === day) return date;
  }
  return null;
}

/** A day inside the month, to format its name with. */
export function dayOfMonth({ year, month }: BillingMonth): Date | null {
  return persianDate(year, month, 15);
}

export function currentMonth(now = new Date()): BillingMonth {
  const { year, month } = toPersian(now);
  return { year, month };
}

/** The month `count` months later (or, below 0, earlier). */
export function addMonths({ year, month }: BillingMonth, count: number): BillingMonth {
  const index = year * 12 + (month - 1) + count;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

const monthIndex = ({ year, month }: BillingMonth) => year * 12 + month;

/** Every month of the AI gateway, this one first. */
export function allMonths(now = new Date()): BillingMonth[] {
  const current = currentMonth(now);
  const count = Math.max(1, monthIndex(current) - monthIndex(FIRST_MONTH) + 1);
  return Array.from({ length: count }, (_, i) => addMonths(current, -i));
}

/** The months whose usage can still be looked up in detail, this one first. */
export function recentMonths(now = new Date()): BillingMonth[] {
  return allMonths(now).slice(0, DETAIL_MONTHS);
}

/** As in the address bar: "1405-09". */
export function monthToString({ year, month }: BillingMonth): string {
  return `${year}-${String(month).padStart(2, "0")}`;
}

/** ?month=1405-09; undefined for this month, and for one that cannot be chosen. */
export function parseMonth(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const index = recentMonths().findIndex((month) => monthToString(month) === value);
  return index > 0 ? value : undefined;
}

/** The month of a parsed ?month=…, this month when there is none. */
export function selectedMonth(value: string | undefined): BillingMonth {
  return recentMonths().find((month) => monthToString(month) === value) ?? currentMonth();
}

/** A Persian date typed or in the address bar, "1405/09/01" or "1405-09-01": its first moment in Tehran; null if it is not one. */
export function parsePersianDate(text: string): Date | null {
  const match = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/.exec(text.trim());
  return match && persianDate(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** The same with a time of day in Tehran, "08:30". */
export function parsePersianDateTime(date: string, time: string): Date | null {
  const day = parsePersianDate(date);
  const clock = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time.trim());
  return day && clock && new Date(day.getTime() + (Number(clock[1]) * 60 + Number(clock[2])) * 60_000);
}

/** The first moment of the day after `day` (which is a day's first moment). */
export function nextDay(day: Date): Date {
  return new Date(day.getTime() + DAY_MS);
}

/** Today in Tehran as typed in a form: "1405/10/02". */
export function todayText(now = new Date()): string {
  const { year, month, day } = toPersian(now);
  return `${year}/${String(month).padStart(2, "0")}/${String(day).padStart(2, "0")}`;
}
