import { useState } from "react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { AiStatement, AiStatementSummary } from "@/gen/dental/v1/admin_ai_pb";
import { openLines } from "@/lib/ai-statement";
import { useFormat } from "@/lib/format";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { Detail } from "@/components/detail";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface FinalizeAiStatementDialogProps {
  statement: AiStatement;
  summary: AiStatementSummary;
  /** A smaller total moves to the next month instead of being asked for; 0n when that is off or not known. */
  minimumRials: bigint;
  onOpenChange: (open: boolean) => void;
}

/** Closes a month's statement for good, with what will be asked for and what moves to the next month. */
export function FinalizeAiStatementDialog({
  statement,
  summary,
  minimumRials,
  onOpenChange,
}: FinalizeAiStatementDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const [withEstimates, setWithEstimates] = useState(false);
  const open = openLines(statement);
  const due = summary.totalDueRials;
  const carried = due > 0n && due < minimumRials;

  return (
    <AiActionDialog
      title={t("ai.statement.finalize.title")}
      description={t("ai.statement.finalize.description")}
      submitLabel={t("ai.statement.finalize.submit")}
      blocked={open > 0 && !withEstimates}
      onSubmit={(reason) => adminClient.finalizeAiStatement({ id: summary.id, withEstimates, reason })}
      onOpenChange={onOpenChange}
    >
      <dl className="grid gap-4 sm:grid-cols-2">
        <Detail label={t("ai.dimension.owner")}>{summary.ownerName}</Detail>
        <Detail label={t("ai.month")}>{summary.month ? format.month(summary.month) : t("common.empty")}</Detail>
        <Detail label={t("ai.statement.charges")}>{format.rialsDecimal(statement.chargesRialsDec)}</Detail>
        <Detail label={t("ai.statement.totalDue")}>{format.rials(due)}</Detail>
      </dl>
      {carried && (
        <Alert variant="info">
          <AlertDescription>
            {t("ai.statement.finalize.carried", { minimum: format.rials(minimumRials), due: format.rials(due) })}
          </AlertDescription>
        </Alert>
      )}
      {statement.unusedCreditRials > 0n && (
        <Alert variant="info">
          <AlertDescription>
            {t("ai.statement.finalize.unusedCredit", { credit: format.rials(statement.unusedCreditRials) })}
          </AlertDescription>
        </Alert>
      )}
      {open > 0 && (
        <Alert variant="warning">
          <AlertDescription>
            {t("ai.statement.openLines", { lines: format.number(open) })}
            <span className="mt-2 flex items-start gap-3">
              <Switch
                id="finalize-estimates"
                className="mt-0.5"
                checked={withEstimates}
                onCheckedChange={setWithEstimates}
              />
              <Label htmlFor="finalize-estimates" className="leading-normal">
                {t("ai.statement.finalize.withEstimates")}
              </Label>
            </span>
          </AlertDescription>
        </Alert>
      )}
    </AiActionDialog>
  );
}
