import { AiCostStatus } from "@/gen/dental/v1/ai_pb";
import type { AiAmountSplit } from "@/gen/dental/v1/admin_ai_pb";
import { isNonZero } from "@/lib/decimal";

/** How sure the cost of a provider call is. The company's own figure: clinics never see it. */
export type CostStatusName = "exact" | "estimated" | "pending" | "failed" | "held";

const NAMES: Partial<Record<AiCostStatus, CostStatusName>> = {
  [AiCostStatus.EXACT]: "exact",
  [AiCostStatus.ESTIMATED]: "estimated",
  [AiCostStatus.PENDING]: "pending",
  [AiCostStatus.FAILED]: "failed",
  [AiCostStatus.HELD]: "held",
};

export function fromCostStatus(status: AiCostStatus): CostStatusName | undefined {
  return NAMES[status];
}

/**
 * The parts of an amount by the state of the costs behind it, empty ones left out.
 * Nothing when all of it is exact: such a total needs no mark.
 */
export function openParts(split: AiAmountSplit | undefined): { status: CostStatusName; rialsDec: string }[] {
  if (!split) return [];
  const parts: { status: CostStatusName; rialsDec: string }[] = [
    { status: "exact", rialsDec: split.exactRialsDec },
    { status: "estimated", rialsDec: split.estimatedRialsDec },
    { status: "pending", rialsDec: split.pendingRialsDec },
    { status: "failed", rialsDec: split.failedRialsDec },
    { status: "held", rialsDec: split.heldRialsDec },
  ];
  const filled = parts.filter((part) => isNonZero(part.rialsDec));
  return filled.some((part) => part.status !== "exact") ? filled : [];
}
