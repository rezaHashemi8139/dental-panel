import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import { treatmentTypeSchema, type TreatmentTypeValues } from "@/auth/schemas";
import type { TreatmentType } from "@/gen/dental/v1/patient_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { fieldError } from "@/lib/form";
import { FormField } from "@/components/form-field";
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
import { Switch } from "@/components/ui/switch";

interface TreatmentTypeDialogProps {
  onOpenChange: (open: boolean) => void;
  /** The type to edit; null for a new one. */
  treatmentType: TreatmentType | null;
}

/**
 * Creates a treatment type (always active), or renames, deactivates or reactivates
 * one. Types are never deleted: treatments refer to them. The list reloads once it
 * is saved.
 */
export function TreatmentTypeDialog({ onOpenChange, treatmentType }: TreatmentTypeDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<TreatmentTypeValues>({
    resolver: zodResolver(treatmentTypeSchema),
    defaultValues: treatmentType
      ? { name: treatmentType.name, active: treatmentType.active }
      : { name: "", active: true },
  });

  async function submit(values: TreatmentTypeValues) {
    setError(null);
    try {
      // UpdateTreatmentType always takes the full name and active flag.
      if (treatmentType) {
        await adminClient.updateTreatmentType({ id: treatmentType.id, name: values.name, active: values.active });
      } else {
        await adminClient.createTreatmentType({ name: values.name });
      }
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
            <DialogTitle>
              {t(treatmentType ? "treatmentTypes.dialog.editTitle" : "treatmentTypes.dialog.createTitle")}
            </DialogTitle>
            <DialogDescription>
              {t(treatmentType ? "treatmentTypes.dialog.editDescription" : "treatmentTypes.dialog.createDescription")}
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          <FormField
            id="treatment-type-name"
            label={t("treatmentTypes.fields.name")}
            hint={t("treatmentTypes.fields.nameHint")}
            error={fieldError(errors.name)}
            maxLength={200}
            autoFocus
            {...register("name")}
          />

          {treatmentType && (
            <Controller
              control={control}
              name="active"
              render={({ field }) => (
                <div className="flex items-start gap-3">
                  <Switch
                    id="treatment-type-active"
                    className="mt-0.5"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-describedby="treatment-type-active-hint"
                  />
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="treatment-type-active">{t("treatmentTypes.fields.active")}</Label>
                    <p id="treatment-type-active-hint" className="text-xs text-muted-foreground">
                      {t("treatmentTypes.fields.activeHint")}
                    </p>
                  </div>
                </div>
              )}
            />
          )}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting
                ? t("treatmentTypes.dialog.working")
                : t(treatmentType ? "treatmentTypes.dialog.save" : "treatmentTypes.dialog.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
