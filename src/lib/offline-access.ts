import { durationMs, type Duration } from "@bufbuild/protobuf/wkt";

/**
 * Offline access: how long a login on the desktop app keeps working, online or
 * offline (ServerSettings.offline_access, InstallationDetail.offline_access_override
 * in admin.proto). Edited as a whole number of hours or days.
 */

export const OFFLINE_ACCESS_UNITS = ["hours", "days"] as const;
export type OfflineAccessUnit = (typeof OFFLINE_ACCESS_UNITS)[number];

const HOUR_SECONDS = 60 * 60;
const DAY_SECONDS = 24 * HOUR_SECONDS;
const UNIT_SECONDS: Record<OfflineAccessUnit, number> = { hours: HOUR_SECONDS, days: DAY_SECONDS };

/** Same limits as the server: 1 hour to 30 days. */
export const MIN_OFFLINE_ACCESS_SECONDS = HOUR_SECONDS;
export const MAX_OFFLINE_ACCESS_SECONDS = 30 * DAY_SECONDS;

/** The duration in seconds, given as a whole number of hours or days. */
export function offlineAccessSeconds(amount: number, unit: OfflineAccessUnit): number {
  return amount * UNIT_SECONDS[unit];
}

/** A duration as the form shows it: whole days when it is whole days, hours otherwise. */
export function toOfflineAccessParts(duration: Duration | undefined): { amount: string; unit: OfflineAccessUnit } {
  const seconds = duration ? Math.round(durationMs(duration) / 1000) : 0;
  if (seconds > 0 && seconds % DAY_SECONDS === 0) return { amount: String(seconds / DAY_SECONDS), unit: "days" };
  return { amount: seconds > 0 ? String(Math.round(seconds / HOUR_SECONDS)) : "", unit: "hours" };
}
