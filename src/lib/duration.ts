import { durationMs, type Duration } from "@bufbuild/protobuf/wkt";

/**
 * Durations the panel edits as a whole number of hours or days: offline access
 * (ServerSettings.offline_access, InstallationDetail.offline_access_override) and the
 * desktop session (ServerSettings.session_ttl) in admin.proto.
 */

export const DURATION_UNITS = ["hours", "days"] as const;
export type DurationUnit = (typeof DURATION_UNITS)[number];

const HOUR_SECONDS = 60 * 60;
const DAY_SECONDS = 24 * HOUR_SECONDS;
const UNIT_SECONDS: Record<DurationUnit, number> = { hours: HOUR_SECONDS, days: DAY_SECONDS };

/** Same limits as the server for every one of them: 1 hour to 30 days. */
export const MIN_DURATION_SECONDS = HOUR_SECONDS;
export const MAX_DURATION_SECONDS = 30 * DAY_SECONDS;

/** The duration in seconds, given as a whole number of hours or days. */
export function durationSeconds(amount: number, unit: DurationUnit): number {
  return amount * UNIT_SECONDS[unit];
}

/** A duration as the form shows it: whole days when it is whole days, hours otherwise. */
export function toDurationParts(duration: Duration | undefined): { amount: string; unit: DurationUnit } {
  const seconds = duration ? Math.round(durationMs(duration) / 1000) : 0;
  if (seconds > 0 && seconds % DAY_SECONDS === 0) return { amount: String(seconds / DAY_SECONDS), unit: "days" };
  return { amount: seconds > 0 ? String(Math.round(seconds / HOUR_SECONDS)) : "", unit: "hours" };
}
