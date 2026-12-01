import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import { offlineAccessSchema, type OfflineAccessValues } from "@/auth/schemas";
import type { InstallationDetail, ServerSettings } from "@/gen/dental/v1/admin_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { fieldError } from "@/lib/form";
import { OFFLINE_ACCESS_UNITS, offlineAccessSeconds, toOfflineAccessParts } from "@/lib/offline-access";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

/** What is edited: the server-wide value, or one device's own value. */
export type OfflineAccessTarget =
  | { kind: "server"; settings: ServerSettings }
  | { kind: "installation"; installation: InstallationDetail };

interface OfflineAccessDialogProps {
  target: OfflineAccessTarget;
  onOpenChange: (open: boolean) => void;
}

function toValues(target: OfflineAccessTarget): OfflineAccessValues {
  if (target.kind === "server") return { useDefault: false, ...toOfflineAccessParts(target.settings.offlineAccess) };
  const { offlineAccess, offlineAccessOverride } = target.installation;
  return { useDefault: !offlineAccessOverride, ...toOfflineAccessParts(offlineAccessOverride ?? offlineAccess) };
}

/**
 * Sets how long a login on the desktop app keeps working, for every device or for
 * one (which can also go back to the server-wide value). The page reloads once saved.
 * Mounted only while open, so every opening starts with a fresh form.
 */
export function OfflineAccessDialog({ target, onOpenChange }: OfflineAccessDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<OfflineAccessValues>({
    resolver: zodResolver(offlineAccessSchema),
    defaultValues: toValues(target),
  });
  const useDefault = watch("useDefault");

  async function submit(values: OfflineAccessValues) {
    setError(null);
    const offlineAccess = { seconds: BigInt(offlineAccessSeconds(Number(values.amount), values.unit)) };
    try {
      if (target.kind === "server") {
        await adminClient.updateServerSettings({ offlineAccess });
      } else {
        // Unset: the device follows the server-wide value again.
        await adminClient.setInstallationOfflineAccess({
          installationId: target.installation.id,
          offlineAccess: values.useDefault ? undefined : offlineAccess,
        });
      }
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  const amountError = fieldError(errors.amount);
  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>
              {target.kind === "server" ? (
                t("offlineAccess.dialog.serverTitle")
              ) : (
                <>
                  {t("offlineAccess.dialog.deviceTitle")}{" "}
                  <span dir="ltr">{target.installation.hostname || t("common.empty")}</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription>{t("offlineAccess.dialog.description")}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          {target.kind === "installation" && (
            <Controller
              control={control}
              name="useDefault"
              render={({ field }) => (
                <div className="flex items-start gap-3">
                  <Switch
                    id="offline-access-default"
                    className="mt-0.5"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-describedby="offline-access-default-hint"
                  />
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="offline-access-default">{t("offlineAccess.dialog.useDefault")}</Label>
                    <p id="offline-access-default-hint" className="text-xs text-muted-foreground">
                      {t("offlineAccess.dialog.useDefaultHint")}
                    </p>
                  </div>
                </div>
              )}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="offline-access-amount"
              label={t("offlineAccess.dialog.amount")}
              error={useDefault ? null : amountError}
              hint={t("offlineAccess.dialog.range")}
              disabled={useDefault}
              inputMode="numeric"
              latin
              autoFocus={target.kind === "server"}
              {...register("amount")}
            />
            <Controller
              control={control}
              name="unit"
              render={({ field }) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="offline-access-unit" className="mb-1">
                    {t("offlineAccess.dialog.unit")}
                  </Label>
                  <Select value={field.value} onValueChange={field.onChange} disabled={useDefault}>
                    <SelectTrigger id="offline-access-unit" ref={field.ref} className="h-9 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {OFFLINE_ACCESS_UNITS.map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {t(`offlineAccess.units.${unit}`)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting ? t("offlineAccess.dialog.working") : t("offlineAccess.dialog.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
