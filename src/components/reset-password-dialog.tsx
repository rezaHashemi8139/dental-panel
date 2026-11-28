import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertTriangleIcon, LoaderCircleIcon, ShuffleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import { resetPasswordSchema, type ResetPasswordValues } from "@/auth/schemas";
import type { User } from "@/gen/dental/v1/auth_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { fieldError } from "@/lib/form";
import { generateTemporaryPassword } from "@/lib/password";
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

interface ResetPasswordDialogProps {
  onOpenChange: (open: boolean) => void;
  user: User;
  /** A disabled account can be given a password, but cannot log in until it is enabled again. */
  disabled: boolean;
}

/**
 * Gives a desktop-app account a temporary password (AdminService.ResetUserPassword).
 * The server ends the account's sessions, and the user has to choose a new password
 * at their next login. The password is shown once afterwards, to hand over.
 */
export function ResetPasswordDialog({ onOpenChange, user, disabled }: ResetPasswordDialogProps) {
  const { t } = useTranslation();
  const [error, setError] = useState<Message | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { temporaryPassword: "" },
  });

  async function submit(values: ResetPasswordValues) {
    setError(null);
    try {
      await adminClient.resetUserPassword({ id: user.id, temporaryPassword: values.temporaryPassword });
      setDone(values.temporaryPassword);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        {done !== null ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("users.resetPassword.title")}</DialogTitle>
              <DialogDescription>
                {t("users.resetPassword.done", { name: user.fullName || user.username })}
              </DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-md border p-3 text-sm">
              <dt className="text-muted-foreground">{t("users.columns.username")}</dt>
              <dd className="font-mono select-all">
                <span dir="ltr">{user.username}</span>
              </dd>
              <dt className="text-muted-foreground">{t("users.resetPassword.password")}</dt>
              <dd className="font-mono select-all">
                <span dir="ltr">{done}</span>
              </dd>
            </dl>
            <DialogFooter>
              <Button autoFocus onClick={() => onOpenChange(false)}>
                {t("users.resetPassword.close")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
            <DialogHeader>
              <DialogTitle>{t("users.resetPassword.title")}</DialogTitle>
              <DialogDescription>
                {t("users.resetPassword.description", { name: user.fullName || user.username })}
              </DialogDescription>
            </DialogHeader>

            {disabled && (
              <Alert>
                <AlertTriangleIcon />
                <AlertDescription>{t("users.resetPassword.disabledWarning")}</AlertDescription>
              </Alert>
            )}

            {error && (
              <Alert variant="destructive">
                <AlertDescription>{translateMessage(error)}</AlertDescription>
              </Alert>
            )}

            <div className="flex flex-col gap-2">
              {/* Plain text: the administrator has to read it out or pass it on. */}
              <FormField
                id="reset-password-temporary"
                label={t("users.resetPassword.password")}
                hint={t("account.password.newHint")}
                error={fieldError(errors.temporaryPassword)}
                autoComplete="off"
                maxLength={256}
                autoFocus
                latin
                {...register("temporaryPassword")}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="self-start"
                disabled={isSubmitting}
                onClick={() =>
                  setValue("temporaryPassword", generateTemporaryPassword(), { shouldValidate: true, shouldDirty: true })
                }
              >
                <ShuffleIcon />
                {t("users.resetPassword.generate")}
              </Button>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
                {isSubmitting ? t("users.resetPassword.working") : t("users.resetPassword.submit")}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
