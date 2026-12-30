import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { durationMs, timestampDate, type Duration, type Timestamp } from "@bufbuild/protobuf/wkt";
import { dayOfMonth, type BillingMonth } from "@/lib/ai-month";
import { isNonZero, roundDecimal } from "@/lib/decimal";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const MEGABYTE = 1024 * 1024;

type DateLike = Timestamp | Date | number;

function toDate(value: DateLike): Date {
  if (value instanceof Date) return value;
  if (typeof value === "number") return new Date(value);
  return timestampDate(value);
}

/**
 * Numbers, amounts and dates in the current language: its digits, and its calendar
 * (e.g. the Persian calendar for Persian). Missing values show as a dash.
 */
export function useFormat() {
  const { t, i18n } = useTranslation();
  const locale = i18n.resolvedLanguage;

  return useMemo(() => {
    const number = new Intl.NumberFormat(locale);
    const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
    const dateTime = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
    const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 4 });
    // Billing months are Persian months in every language. Name and year are formatted apart:
    // together, Persian would put the year first.
    const persian = { calendar: "persian", timeZone: "Asia/Tehran" } as const;
    const monthName = new Intl.DateTimeFormat(locale, { ...persian, month: "long" });
    const monthYear = new Intl.NumberFormat(locale, { useGrouping: false });
    const empty = t("common.empty");

    return {
      number: (value: number | bigint) => number.format(value),
      /** An amount in Iranian rials, as the server keeps them. */
      rials: (value: bigint) => t("common.rials", { amount: number.format(value) }),
      /** An amount in rials the server sent with fractions (`_dec`), in whole rials. */
      rialsDecimal: (value: string) => {
        const rounded = roundDecimal(value);
        if (rounded === null) return empty;
        if (rounded === 0n && isNonZero(value)) return t("common.rialsBelowOne", { amount: number.format(1) });
        return t("common.rials", { amount: number.format(rounded) });
      },
      /** An amount in US dollars (`_dec`), to at most `digits` decimals; one too small for them is never shown as 0. */
      usdDecimal: (value: string, digits: number) => {
        const amount = value === "" ? NaN : Number(value);
        if (Number.isNaN(amount)) return empty;
        const usd = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: digits });
        const smallest = 10 ** -digits;
        return amount !== 0 && Math.abs(amount) < smallest
          ? t("common.usdBelow", { amount: usd.format(smallest) })
          : t("common.usd", { amount: usd.format(amount) });
      },
      /** 25 → "25%". */
      percent: (value: number) => percent.format(value / 100),
      /** A billing month, e.g. "Azar 1405". */
      month: (value: BillingMonth) => {
        const day = dayOfMonth(value);
        return day ? `${monthName.format(day)} ${monthYear.format(value.year)}` : empty;
      },
      /** The size of a file in bytes, in megabytes: whole ones, or to one decimal below 10. */
      megabytes: (bytes: bigint) => {
        const size = Number(bytes) / MEGABYTE;
        return t("common.megabytes", { amount: number.format(size < 10 ? Math.round(size * 10) / 10 : Math.round(size)) });
      },
      days: (count: number) => t("common.days", { count, days: number.format(count) }),
      /** A length of time: whole days, or else hours (to one decimal), e.g. "2 days", "36 hours". */
      duration: (value: Duration | undefined) => {
        if (value === undefined) return empty;
        const ms = durationMs(value);
        if (ms > 0 && ms % DAY_MS === 0) {
          const count = ms / DAY_MS;
          return t("common.days", { count, days: number.format(count) });
        }
        const count = Math.round((ms / HOUR_MS) * 10) / 10;
        return t("common.hours", { count, hours: number.format(count) });
      },
      /** A number of devices (installations), e.g. "2 devices". */
      devices: (count: number) => t("common.devices", { count, devices: number.format(count) }),
      /** A subscription's limits, e.g. "1 clinic, 2 devices per clinic". */
      limits: (clinics: number, devices: number) =>
        t("subscriptions.list.limits", {
          clinics: t("common.clinics", { count: clinics, clinics: number.format(clinics) }),
          devices: t("common.devicesPerClinic", { count: devices, devices: number.format(devices) }),
        }),
      date: (value: DateLike | undefined) => (value === undefined ? empty : date.format(toDate(value))),
      dateTime: (value: DateLike | undefined) => (value === undefined ? empty : dateTime.format(toDate(value))),
    };
  }, [locale, t]);
}
