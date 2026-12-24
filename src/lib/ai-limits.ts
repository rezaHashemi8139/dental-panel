import { create } from "@bufbuild/protobuf";
import { DurationSchema } from "@bufbuild/protobuf/wkt";
import type { AiLimits } from "@/gen/dental/v1/admin_ai_pb";

/**
 * The limits of the AI gateway. The ranges are the server's (aiLimitsFrom in
 * admin_ai_limits.go), which checks again.
 */
interface LimitRange {
  unit: "rials" | "percent" | "minutes" | "seconds" | "days" | "count";
  min: number;
  /** None: as large as an amount can be. */
  max?: number;
  /** Off while unset or 0; an empty field turns it off (sent as 0). */
  optional?: true;
}

/*
 * The budget fields (default_monthly_budget_rials, budget_warning_percent) are no longer limits
 * since the prepaid balance, so they are not offered: a save sends back the stored ones.
 */
export const LIMITS = {
  dailyCostCapRials: { unit: "rials", min: 0, optional: true },
  spendAlarmMarginRials: { unit: "rials", min: 0 },
  balanceFloorRials: { unit: "rials", min: 0 },
  unexplainedSpendTripRials: { unit: "rials", min: 1 },
  spendCheckIntervalMinutes: { unit: "minutes", min: 5, max: 120 },
  providerRateBandPercent: { unit: "percent", min: 1, max: 100 },
  minStatementRials: { unit: "rials", min: 0 },
  overdueDays: { unit: "days", min: 1, max: 365 },
  turnsPerMinutePerUser: { unit: "count", min: 1, max: 600 },
  concurrentTurnsPerInstallation: { unit: "count", min: 1, max: 50 },
  maxProviderCallsPerTurn: { unit: "count", min: 1, max: 20 },
  maxToolCallsPerTurn: { unit: "count", min: 0, max: 50 },
  maxImagesPerTurn: { unit: "count", min: 0, max: 4 },
  maxAudioPerTurn: { unit: "count", min: 0, max: 1 },
  turnTimeLimit: { unit: "seconds", min: 5, max: 110 },
  maxOutputTokensPerCall: { unit: "count", min: 256, max: 32_768 },
} as const satisfies Partial<Record<keyof AiLimits, LimitRange>>;

export type LimitName = keyof typeof LIMITS;

/** The limits that are changed together, one card each. */
export const LIMIT_GROUPS = {
  dailyCap: ["dailyCostCapRials"],
  spend: ["spendAlarmMarginRials", "balanceFloorRials", "unexplainedSpendTripRials", "spendCheckIntervalMinutes"],
  statements: ["minStatementRials", "overdueDays"],
  rate: ["turnsPerMinutePerUser", "concurrentTurnsPerInstallation"],
  turn: [
    "maxProviderCallsPerTurn",
    "maxToolCallsPerTurn",
    "maxImagesPerTurn",
    "maxAudioPerTurn",
    "turnTimeLimit",
    "maxOutputTokensPerCall",
  ],
  rateBand: ["providerRateBandPercent"],
} as const satisfies Record<string, readonly LimitName[]>;

export type LimitGroup = keyof typeof LIMIT_GROUPS;

/** An optional limit that is off: never set, or 0. */
export function isLimitOff(limits: AiLimits, name: LimitName): boolean {
  const range: LimitRange = LIMITS[name];
  const value = limitValue(limits, name);
  return !!range.optional && (value === undefined || value === 0n);
}

/** The value as a whole number; undefined for an amount that was never set. */
export function limitValue(limits: AiLimits, name: LimitName): bigint | undefined {
  if (name === "turnTimeLimit") return limits.turnTimeLimit?.seconds ?? 0n;
  const value = limits[name];
  return value === undefined ? undefined : BigInt(value);
}

/** A typed value within its range; null when it is not one. */
export function parseLimit(name: LimitName, text: string): bigint | null {
  const { min, max, optional }: LimitRange = LIMITS[name];
  if (optional && !text.trim()) return 0n;
  // Up to 18 digits always fits the server's int64.
  if (!/^[0-9]{1,18}$/.test(text.trim())) return null;
  const value = BigInt(text.trim());
  return value >= BigInt(min) && (max === undefined || value <= BigInt(max)) ? value : null;
}

/** Puts new values into limits read from the server just before. */
export function setLimits(limits: AiLimits, values: Partial<Record<LimitName, bigint>>): AiLimits {
  const next = { ...limits };
  for (const [name, value] of Object.entries(values) as [LimitName, bigint][]) {
    if (name === "turnTimeLimit") next.turnTimeLimit = create(DurationSchema, { seconds: value });
    else Object.assign(next, { [name]: LIMITS[name].unit === "rials" ? value : Number(value) });
  }
  return next;
}
