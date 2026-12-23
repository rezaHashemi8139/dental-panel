import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import { aiPaymentSchema, type AiPaymentValues } from "@/auth/schemas";
import type { AiStatementSummary } from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { nextDay, parsePersianDate, todayText } from "@/lib/ai-month";
import { fieldError } from "@/lib/form";
import { useFormat } from "@/lib/format";
import { Detail } from "@/components/detail";
import { FormField } from "@/components/form-field";
import { ReasonField } from "@/components/reason-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface PayAiStatementDialogProps {
  summary: AiStatementSummary;
  onOpenChange: (open: boolean) => void;
}

/** Only the day of a payment is asked: its last moment, or now if that is still to come. */
function paidAt(paidOn: string): Date {
  const day = parsePersianDate(paidOn);
  const end = day ? nextDay(day).getTime() - 1000 : Date.now();
  return new Date(Math.min(end, Date.now()));
}

/** Records that the owner paid a finalized statement, always in full. The page reloads once saved. */
export function PayAiStatementDialog({ summary, onOpenChange }: PayAiStatementDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AiPaymentValues>({
    resolver: zodResolver(aiPaymentSchema),
    defaultValues: { paidOn: todayText(), reference: "", reason: "" },
  });
  const day = parsePersianDate(watch("paidOn"));

  async function submit(values: AiPaymentValues) {
    setError(null);
    try {
      await adminClient.markAiStatementPaid({
        id: summary.id,
        amountRials: summary.totalDueRials,
        paidAt: timestampFromDate(paidAt(values.paidOn)),
        reference: values.reference,
        reason: values.reason,
      });
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>{t("ai.statement.pay.title")}</DialogTitle>
            <DialogDescription>{t("ai.statement.pay.description")}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          <dl className="grid gap-4 sm:grid-cols-3">
            <Detail label={t("ai.dimension.owner")}>{summary.ownerName}</Detail>
            <Detail label={t("ai.month")}>{summary.month ? format.month(summary.month) : t("common.empty")}</Detail>
            <Detail label={t("ai.statement.pay.amount")}>{format.rials(summary.totalDueRials)}</Detail>
          </dl>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="payment-date"
              label={t("ai.statement.pay.date")}
              hint={day ? format.date(day) : undefined}
              error={fieldError(errors.paidOn)}
              inputMode="numeric"
              latin
              {...register("paidOn")}
            />
            <FormField
              id="payment-reference"
              label={t("ai.statement.pay.reference")}
              error={fieldError(errors.reference)}
              maxLength={100}
              latin
              autoFocus
              {...register("reference")}
            />
          </div>
          <ReasonField
            id="payment-reason"
            label={t("ai.reason.label")}
            hint={t("ai.reason.hint")}
            error={fieldError(errors.reason)}
            {...register("reason")}
          />

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting ? t("ai.saving") : t("ai.statement.pay.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
