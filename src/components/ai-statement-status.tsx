import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import type { AiAdjustmentKind, AiMonth, AiStatementStatus } from "@/gen/dental/v1/ai_pb";
import { fromAdjustmentKind, fromStatementStatus, type StatementStatusName } from "@/lib/ai-statement";
import { useFormat } from "@/lib/format";
import { Badge } from "@/components/ui/badge";

const VARIANTS: Record<StatementStatusName, ComponentProps<typeof Badge>["variant"]> = {
  draft: "outline",
  provisional: "secondary",
  finalized: "default",
  paid: "secondary",
  carriedOver: "outline",
  void: "destructive",
};

export function StatementStatus({ status }: { status: AiStatementStatus }) {
  const { t } = useTranslation();
  const name = fromStatementStatus(status);
  return <Badge variant={name ? VARIANTS[name] : "outline"}>{name ? t(`ai.statementStatus.${name}`) : t("common.empty")}</Badge>;
}

/** What an adjustment is called, for administrators and on the clinic copy alike, e.g. "correction for Azar 1405". */
export function useAdjustmentLabel() {
  const { t } = useTranslation();
  const format = useFormat();
  return ({ kind, fromMonth }: { kind: AiAdjustmentKind; fromMonth?: AiMonth }): string => {
    const name = fromAdjustmentKind(kind);
    if (!name) return t("common.empty");
    return t(`ai.adjustment.kind.${name}`, { month: fromMonth ? format.month(fromMonth) : t("common.empty") });
  };
}
