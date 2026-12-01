import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { durationMs, timestampDate, type Duration, type Timestamp } from "@bufbuild/protobuf/wkt";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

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
    const empty = t("common.empty");

    return {
      number: (value: number | bigint) => number.format(value),
      /** An amount in Iranian rials, as the server keeps them. */
      rials: (value: bigint) => t("common.rials", { amount: number.format(value) }),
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
