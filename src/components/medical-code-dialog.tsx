import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import { medicalCodeSchema, type MedicalCodeValues } from "@/auth/schemas";
import type { User } from "@/gen/dental/v1/auth_pb";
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

interface MedicalCodeDialogProps {
  onOpenChange: (open: boolean) => void;
  user: User;
  /**
   * Whether the account becomes a doctor with this code. If false, only the code
   * changes and the account stays a doctor or not as it is (isDoctor).
   */
  makeDoctor: boolean;
  /** The server's values, as last loaded. */
  isDoctor: boolean;
  medicalCode: string;
}

/**
 * Sets an account's medical council code (AdminService.SetUserDoctor), when making
 * it a doctor or later: a doctor needs one, and no two accounts share one. Only
 * administrators replace a code; clinics can only fill in a missing one. The page is
 * reloaded afterwards to show the server's values.
 */
export function MedicalCodeDialog({ onOpenChange, user, makeDoctor, isDoctor, medicalCode }: MedicalCodeDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<MedicalCodeValues>({
    resolver: zodResolver(medicalCodeSchema),
    defaultValues: { medicalCode },
  });
  const name = user.fullName || user.username;

  async function submit(values: MedicalCodeValues) {
    setError(null);
    try {
      await adminClient.setUserDoctor({
        id: user.id,
        isDoctor: makeDoctor || isDoctor,
        medicalCode: values.medicalCode,
      });
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>{t(makeDoctor ? "users.doctor.make.title" : "users.doctor.code.title")}</DialogTitle>
            <DialogDescription>
              {t(makeDoctor ? "users.doctor.make.description" : "users.doctor.code.description", { name })}
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          <FormField
            id="medical-code"
            label={t("users.doctor.code.label")}
            hint={t("users.doctor.code.hint")}
            error={fieldError(errors.medicalCode)}
            autoComplete="off"
            maxLength={32}
            autoFocus
            latin
            {...register("medicalCode")}
          />

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting
                ? t("users.doctor.working")
                : t(makeDoctor ? "users.doctor.make.submit" : "users.doctor.code.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
