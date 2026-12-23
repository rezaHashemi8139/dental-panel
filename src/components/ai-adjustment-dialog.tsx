import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { listAiCorrectionIds } from "@/api/ai";
import { adminClient } from "@/api/client";
import { isUncertain, toMessage } from "@/api/errors";
import { aiAdjustmentSchema, type AiAdjustmentValues } from "@/auth/schemas";
import { translateMessage, type Message } from "@/i18n/message";
import { toAdjustmentKind } from "@/lib/ai-statement";
import { fieldError } from "@/lib/form";
import { useFormat } from "@/lib/format";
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
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface AiAdjustmentDialogProps {
  ownerId: Uint8Array;
  ownerName: string;
  /** The owner has not had the one-time trial credit yet. */
  canGrantTrial: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Takes an amount off, or adds one to, the owner's oldest statement that is not finalized
 * yet; or gives the trial credit, once. The page reloads once saved.
 *
 * The server books what it is sent every time. So after a save that failed, the next one first
 * looks for a credit or debit that was not there before: the first one may have been booked
 * although its answer was lost.
 */
export function AiAdjustmentDialog({ ownerId, ownerName, canGrantTrial, onOpenChange }: AiAdjustmentDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  // The owner's credits and debits before the first save.
  const [known, setKnown] = useState<Set<string> | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [booked, setBooked] = useState(false);
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AiAdjustmentValues>({
    resolver: zodResolver(aiAdjustmentSchema),
    defaultValues: { kind: "credit", amountRials: "", reason: "" },
  });
  const kinds = canGrantTrial ? (["credit", "debit", "trialCredit"] as const) : (["credit", "debit"] as const);
  const { kind, amountRials } = watch();
  const amount = amountRials.trim();

  async function submit(values: AiAdjustmentValues) {
    setError(null);
    setUncertain(false);
    let sent = false;
    try {
      const ids = await listAiCorrectionIds(ownerId);
      if (known && [...ids].some((id) => !known.has(id))) {
        setBooked(true);
        return;
      }
      setKnown(ids);
      sent = true;
      await adminClient.createAiAdjustment({
        ownerId,
        kind: toAdjustmentKind(values.kind),
        amountRials: BigInt(values.amountRials),
        reason: values.reason,
      });
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setError(toMessage(e));
      setUncertain(sent && isUncertain(e));
    }
  }

  function close() {
    // Something may have been booked, so the page is not to be trusted any more.
    if (known) void router.invalidate();
    onOpenChange(false);
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !isSubmitting && close()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>{t("ai.adjustment.dialog.title", { name: ownerName })}</DialogTitle>
            <DialogDescription>{t("ai.adjustment.dialog.description")}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>
                <p>{translateMessage(error)}</p>
                {uncertain && <p>{t("ai.adjustment.dialog.uncertain")}</p>}
              </AlertDescription>
            </Alert>
          )}
          {booked && (
            <Alert variant="warning">
              <AlertDescription>{t("ai.adjustment.dialog.booked")}</AlertDescription>
            </Alert>
          )}

          <Controller
            control={control}
            name="kind"
            render={({ field }) => (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="adjustment-kind" className="mb-1">
                  {t("ai.adjustment.dialog.kind")}
                </Label>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger id="adjustment-kind" ref={field.ref} className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {kinds.map((name) => (
                      <SelectItem key={name} value={name}>
                        {t(`ai.adjustment.dialog.kinds.${name}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{t(`ai.adjustment.dialog.hints.${kind}`)}</p>
              </div>
            )}
          />
          <FormField
            id="adjustment-amount"
            label={t("ai.adjustment.dialog.amount")}
            hint={/^[0-9]{1,18}$/.test(amount) ? format.rials(BigInt(amount)) : undefined}
            error={fieldError(errors.amountRials)}
            inputMode="numeric"
            latin
            autoFocus
            {...register("amountRials")}
          />
          <ReasonField
            id="adjustment-reason"
            label={t("ai.reason.label")}
            hint={t("ai.reason.hint")}
            error={fieldError(errors.reason)}
            {...register("reason")}
          />

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={close}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting || booked}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting ? t("ai.saving") : t("ai.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
