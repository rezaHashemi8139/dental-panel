import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { isUncertain, toMessage } from "@/api/errors";
import { aiAdjustmentSchema, type AiAdjustmentValues } from "@/auth/schemas";
import type { AiOwner } from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { toAdjustmentKind } from "@/lib/ai-statement";
import { fieldError } from "@/lib/form";
import { useFormat } from "@/lib/format";
import { newUuid, uuidFromString, uuidToString } from "@/lib/uuid";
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
  /** What the dialog is opened for: a top-up, or a correction (credit first). */
  topUp?: boolean;
  /**
   * The owner's clinics that can have a balance of their own, offered besides the shared one;
   * none: only the shared balance is offered.
   */
  clinics?: readonly AiBalanceClinic[];
  /** The clinic chosen at first; none: the shared balance. */
  clinicId?: Uint8Array;
  onOpenChange: (open: boolean) => void;
}

/** A clinic whose own balance can be changed. */
export interface AiBalanceClinic {
  id: Uint8Array;
  name: string;
}

/** The clinics of an owner that the dialog offers; none while the owner is not known. */
export function balanceClinics(owner: AiOwner | null | undefined): AiBalanceClinic[] {
  return (owner?.balances?.clinics ?? []).map((clinic) => ({ id: clinic.clinicId, name: clinic.clinicName }));
}

/** The value of the balance choice for the shared balance of all the owner's clinics. */
const SHARED = "shared";

/**
 * Records money the owner paid in advance (a top-up), takes an amount off, or adds one to,
 * the owner's oldest statement that is not finalized yet; or gives the trial credit, once.
 * Each of them changes a prepaid balance at once: the one of a single clinic, or the one shared by
 * all the owner's clinics (always for the trial credit). The page reloads once saved.
 *
 * A save may be booked although its answer was lost. So every save of this dialog carries the
 * same request ID, which the server books only once.
 */
export function AiAdjustmentDialog({
  ownerId,
  ownerName,
  canGrantTrial,
  topUp = false,
  clinics = [],
  clinicId,
  onOpenChange,
}: AiAdjustmentDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [requestId] = useState(newUuid);
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AiAdjustmentValues>({
    resolver: zodResolver(aiAdjustmentSchema),
    defaultValues: {
      kind: topUp ? "topUp" : "credit",
      balance: clinicId ? uuidToString(clinicId) : SHARED,
      amountRials: "",
      reason: "",
    },
  });
  const kinds = canGrantTrial
    ? (["topUp", "credit", "debit", "trialCredit"] as const)
    : (["topUp", "credit", "debit"] as const);
  const { kind, amountRials } = watch();
  // The trial credit always goes to the shared balance.
  const choosesBalance = kind !== "trialCredit";
  const amount = amountRials.trim();

  async function submit(values: AiAdjustmentValues) {
    setError(null);
    try {
      await adminClient.createAiAdjustment({
        ownerId,
        kind: toAdjustmentKind(values.kind),
        amountRials: BigInt(values.amountRials),
        reason: values.reason,
        requestId,
        clinicId:
          choosesBalance && values.balance !== SHARED ? (uuidFromString(values.balance) ?? new Uint8Array()) : new Uint8Array(),
      });
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setError(toMessage(e));
      setUncertain(isUncertain(e));
    }
  }

  function close() {
    // Something may have been booked, so the page is not to be trusted any more.
    if (error) void router.invalidate();
    onOpenChange(false);
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !isSubmitting && close()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>
              {t(topUp ? "ai.adjustment.dialog.topUpTitle" : "ai.adjustment.dialog.title", { name: ownerName })}
            </DialogTitle>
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
          {choosesBalance && clinics.length > 0 && (
            <Controller
              control={control}
              name="balance"
              render={({ field }) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="adjustment-balance" className="mb-1">
                    {t("ai.adjustment.dialog.balance")}
                  </Label>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger id="adjustment-balance" ref={field.ref} className="h-9 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SHARED}>{t("ai.balance.shared")}</SelectItem>
                      {clinics.map((clinic) => (
                        <SelectItem key={uuidToString(clinic.id)} value={uuidToString(clinic.id)}>
                          {clinic.name || t("common.empty")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">{t("ai.adjustment.dialog.balanceHint")}</p>
                </div>
              )}
            />
          )}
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
            hint={t(kind === "topUp" ? "ai.adjustment.dialog.topUpReasonHint" : "ai.reason.hint")}
            error={fieldError(errors.reason)}
            {...register("reason")}
          />

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={close}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting ? t("ai.saving") : t("ai.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
