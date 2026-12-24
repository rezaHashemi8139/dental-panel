import { AiAdjustmentKind, AiStatementStatus } from "@/gen/dental/v1/ai_pb";
import type { AiStatement } from "@/gen/dental/v1/admin_ai_pb";
import { allMonths, monthToString } from "@/lib/ai-month";
import { parsePage, parseQuery } from "@/lib/pagination";

/** The life of a usage statement, as in the address bar and in texts. */
export const STATEMENT_STATUSES = ["draft", "provisional", "finalized", "paid", "carriedOver", "void"] as const;
export type StatementStatusName = (typeof STATEMENT_STATUSES)[number];

const STATUSES: Record<StatementStatusName, AiStatementStatus> = {
  draft: AiStatementStatus.DRAFT,
  provisional: AiStatementStatus.PROVISIONAL,
  finalized: AiStatementStatus.FINALIZED,
  paid: AiStatementStatus.PAID,
  carriedOver: AiStatementStatus.CARRIED_OVER,
  void: AiStatementStatus.VOID,
};

export function fromStatementStatus(status: AiStatementStatus): StatementStatusName | undefined {
  return STATEMENT_STATUSES.find((name) => STATUSES[name] === status);
}

export function toStatementStatus(name: StatementStatusName | undefined): AiStatementStatus {
  return name ? STATUSES[name] : AiStatementStatus.UNSPECIFIED;
}

const KINDS = {
  credit: AiAdjustmentKind.CREDIT,
  debit: AiAdjustmentKind.DEBIT,
  trialCredit: AiAdjustmentKind.TRIAL_CREDIT,
  lateCorrection: AiAdjustmentKind.LATE_CORRECTION,
  carryOver: AiAdjustmentKind.CARRY_OVER,
  topUp: AiAdjustmentKind.TOP_UP,
} as const;
export type AdjustmentKindName = keyof typeof KINDS;

export function toAdjustmentKind(name: AdjustmentKindName): AiAdjustmentKind {
  return KINDS[name];
}

export function fromAdjustmentKind(kind: AiAdjustmentKind): AdjustmentKindName | undefined {
  return (Object.keys(KINDS) as AdjustmentKindName[]).find((name) => KINDS[name] === kind);
}

/** Uses of AvalAI on the statement whose cost is not settled; they hold finalizing up. */
export function openLines(statement: AiStatement): number {
  return statement.pendingLines + statement.failedLines + statement.heldLines;
}

/**
 * The list of statements: ?month=1405-09 (none: every month), ?status=… (none: all of them),
 * ?q=… (owner's name, username or code, or the statement's number) and ?page=….
 */
export interface AiStatementsSearch {
  month?: string;
  status?: StatementStatusName;
  q?: string;
  page?: number;
}

export function parseAiStatementsSearch(search: Record<string, unknown>): AiStatementsSearch {
  return {
    month: allMonths().map(monthToString).find((month) => month === search.month),
    status: STATEMENT_STATUSES.find((name) => name === search.status),
    q: parseQuery(search.q),
    page: parsePage(search.page),
  };
}
