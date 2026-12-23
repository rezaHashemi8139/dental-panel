import type { MessageInitShape } from "@bufbuild/protobuf";
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { AiCostStatus, AiTaskType } from "@/gen/dental/v1/ai_pb";
import {
  AiHoldReason,
  AiOperation,
  AiTurnOutcome,
  AiUsageDimension,
  type AiUsageFilterSchema,
} from "@/gen/dental/v1/admin_ai_pb";
import type { CostStatusName } from "@/lib/ai-cost";
import { nextDay, parseMonth, parsePersianDate, selectedMonth } from "@/lib/ai-month";
import { parsePage } from "@/lib/pagination";
import { uuidFromString } from "@/lib/uuid";

/** Names of the server's enums in texts and in the address bar. */
const TASKS = {
  text: AiTaskType.ASSISTANT_TEXT,
  tools: AiTaskType.ASSISTANT_TOOLS,
  vision: AiTaskType.VISION,
  transcription: AiTaskType.TRANSCRIPTION,
  structured: AiTaskType.STRUCTURED_OUTPUT,
  decision: AiTaskType.DECISION,
} as const;
const OUTCOMES = {
  completed: AiTurnOutcome.COMPLETED,
  failed: AiTurnOutcome.FAILED,
  cancelled: AiTurnOutcome.CANCELLED,
  expired: AiTurnOutcome.EXPIRED,
  open: AiTurnOutcome.OPEN,
} as const;
const COSTS: Record<CostStatusName, AiCostStatus> = {
  exact: AiCostStatus.EXACT,
  estimated: AiCostStatus.ESTIMATED,
  pending: AiCostStatus.PENDING,
  failed: AiCostStatus.FAILED,
  held: AiCostStatus.HELD,
};
const DIMENSIONS = {
  owner: AiUsageDimension.OWNER,
  clinic: AiUsageDimension.CLINIC,
  user: AiUsageDimension.USER,
  model: AiUsageDimension.MODEL,
  device: AiUsageDimension.INSTALLATION,
  subscription: AiUsageDimension.SUBSCRIPTION,
} as const;
const OPERATIONS = {
  decision: AiOperation.DECISION,
  transcription: AiOperation.TRANSCRIPTION,
  chat: AiOperation.CHAT,
} as const;
const HOLD_REASONS = {
  negative: AiHoldReason.NEGATIVE,
  overEstimate: AiHoldReason.OVER_ESTIMATE,
  rateOutsideBand: AiHoldReason.RATE_OUTSIDE_BAND,
  mixedPayment: AiHoldReason.MIXED_PAYMENT,
  noUnit: AiHoldReason.NO_UNIT,
  unknownSource: AiHoldReason.UNKNOWN_SOURCE,
} as const;

export type TaskName = keyof typeof TASKS;
export type OutcomeName = keyof typeof OUTCOMES;
export type DimensionName = keyof typeof DIMENSIONS;

const keys = <K extends string>(names: Record<K, number>) => Object.keys(names) as K[];
const nameOf = <K extends string>(names: Record<K, number>, value: number) =>
  keys(names).find((name) => names[name] === value);
const parseName = <K extends string>(names: Record<K, number>, value: unknown) =>
  keys(names).find((name) => name === value);

export const TASK_NAMES = keys(TASKS);
export const OUTCOME_NAMES = keys(OUTCOMES);
export const COST_NAMES = keys(COSTS);
export const DIMENSION_NAMES = keys(DIMENSIONS);

export const fromTask = (task: AiTaskType) => nameOf(TASKS, task);
export const fromOutcome = (outcome: AiTurnOutcome) => nameOf(OUTCOMES, outcome);
export const fromOperation = (operation: AiOperation) => nameOf(OPERATIONS, operation);
export const fromHoldReason = (reason: AiHoldReason) => nameOf(HOLD_REASONS, reason);
export const toDimension = (name: DimensionName): AiUsageDimension => DIMENSIONS[name];

/**
 * ?month=1405-09 (none: this month), or a range of days ?from=1405-09-01&to=1405-09-10;
 * ?task=…, ?outcome=… and ?cost=… by name; the UUID of an owner, clinic, user, model,
 * device or subscription, set by clicking its row; ?by=… how the totals are split (none:
 * by owner); ?page=…; and ?turn=… (its UUID): the request whose detail is open.
 */
export interface AiUsageSearch extends Partial<Record<DimensionName, string>> {
  month?: string;
  from?: string;
  to?: string;
  task?: TaskName;
  outcome?: OutcomeName;
  cost?: CostStatusName;
  by?: Exclude<DimensionName, "owner">;
  page?: number;
  turn?: string;
}

const parseUuid = (value: unknown) =>
  typeof value === "string" && uuidFromString(value) ? value.toLowerCase() : undefined;

export function parseAiUsageSearch(search: Record<string, unknown>): AiUsageSearch {
  const from = typeof search.from === "string" ? parsePersianDate(search.from) : null;
  const to = typeof search.to === "string" ? parsePersianDate(search.to) : null;
  const range = from && to && from <= to;
  const by = parseName(DIMENSIONS, search.by);
  return {
    month: range ? undefined : parseMonth(search.month),
    from: range ? String(search.from) : undefined,
    to: range ? String(search.to) : undefined,
    task: parseName(TASKS, search.task),
    outcome: parseName(OUTCOMES, search.outcome),
    cost: parseName(COSTS, search.cost),
    owner: parseUuid(search.owner),
    clinic: parseUuid(search.clinic),
    user: parseUuid(search.user),
    model: parseUuid(search.model),
    device: parseUuid(search.device),
    subscription: parseUuid(search.subscription),
    by: by === "owner" ? undefined : by,
    page: parsePage(search.page),
    turn: parseUuid(search.turn),
  };
}

/** Whether anything but the time is filtered. */
export function isFiltered(search: AiUsageSearch): boolean {
  return !!(search.task || search.outcome || search.cost) || DIMENSION_NAMES.some((name) => search[name]);
}

/** The server's filter of a parsed address. A range covers its last day completely. */
export function toUsageFilter(search: AiUsageSearch): MessageInitShape<typeof AiUsageFilterSchema> {
  const from = search.from ? parsePersianDate(search.from) : null;
  const to = search.to ? parsePersianDate(search.to) : null;
  const id = (value: string | undefined) => (value && uuidFromString(value)) || undefined;
  return {
    ...(from && to
      ? { from: timestampFromDate(from), to: timestampFromDate(nextDay(to)) }
      : { month: selectedMonth(search.month) }),
    ownerId: id(search.owner),
    clinicId: id(search.clinic),
    userId: id(search.user),
    modelId: id(search.model),
    installationId: id(search.device),
    subscriptionId: id(search.subscription),
    task: search.task && TASKS[search.task],
    turnOutcome: search.outcome && OUTCOMES[search.outcome],
    costStatus: search.cost && COSTS[search.cost],
  };
}
