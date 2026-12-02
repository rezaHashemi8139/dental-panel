import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { create } from "@bufbuild/protobuf";
import { DurationSchema, type Duration } from "@bufbuild/protobuf/wkt";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import { durationSchema, type DurationValues } from "@/auth/schemas";
import type { InstallationDetail, ServerSettings } from "@/gen/dental/v1/admin_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { DURATION_UNITS, durationSeconds, toDurationParts } from "@/lib/duration";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

/**
 * What is edited: a server-wide setting (offline access, or how long a desktop
 * session lasts), or one device's own offline access.
 */
export type DurationTarget =
  | { kind: "offlineAccess"; settings: ServerSettings }
  | { kind: "sessionTtl"; settings: ServerSettings }
  | { kind: "installation"; installation: InstallationDetail };

interface DurationDialogProps {
  target: DurationTarget;
  onOpenChange: (open: boolean) => void;
}

function toValues(target: DurationTarget): DurationValues {
  switch (target.kind) {
    case "offlineAccess":
      return { useDefault: false, ...toDurationParts(target.settings.offlineAccess) };
    case "sessionTtl":
      return { useDefault: false, ...toDurationParts(target.settings.sessionTtl) };
    case "installation": {
      const { offlineAccess, offlineAccessOverride } = target.installation;
      return { useDefault: !offlineAccessOverride, ...toDurationParts(offlineAccessOverride ?? offlineAccess) };
    }
  }
}

/** Saves the value; UpdateServerSettings replaces every setting, so the other is sent as it is. */
async function save(target: DurationTarget, value: Duration | undefined) {
  switch (target.kind) {
    case "offlineAccess":
      await adminClient.updateServerSettings({ offlineAccess: value, sessionTtl: target.settings.sessionTtl });
      return;
    case "sessionTtl":
      await adminClient.updateServerSettings({ offlineAccess: target.settings.offlineAccess, sessionTtl: value });
      return;
    case "installation":
      // Unset: the device follows the server-wide value again.
      await adminClient.setInstallationOfflineAccess({ installationId: target.installation.id, offlineAccess: value });
      return;
  }
}

/**
 * Sets a duration of the desktop app as a whole number of hours or days; a device's
 * offline access can also go back to the server-wide value. The page reloads once
 * saved. Mounted only while open, so every opening starts with a fresh form.
 */
export function DurationDialog({ target, onOpenChange }: DurationDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<DurationValues>({
    resolver: zodResolver(durationSchema),
    defaultValues: toValues(target),
  });
  const useDefault = watch("useDefault");

  async function submit(values: DurationValues) {
    setError(null);
    const value = values.useDefault
      ? undefined
      : create(DurationSchema, { seconds: BigInt(durationSeconds(Number(values.amount), values.unit)) });
    try {
      await save(target, value);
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
              {target.kind === "offlineAccess" ? (
                t("offlineAccess.dialog.serverTitle")
              ) : target.kind === "sessionTtl" ? (
                t("session.dialog.title")
              ) : (
                <>
                  {t("offlineAccess.dialog.deviceTitle")}{" "}
                  <span dir="ltr">{target.installation.hostname || t("common.empty")}</span>
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              {t(target.kind === "sessionTtl" ? "session.dialog.description" : "offlineAccess.dialog.description")}
            </DialogDescription>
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
                    id="duration-default"
                    className="mt-0.5"
                    checked={field.value}
                    onCheckedChange={field.onChange}
                    aria-describedby="duration-default-hint"
                  />
                  <div className="flex flex-col gap-1">
                    <Label htmlFor="duration-default">{t("offlineAccess.dialog.useDefault")}</Label>
                    <p id="duration-default-hint" className="text-xs text-muted-foreground">
                      {t("offlineAccess.dialog.useDefaultHint")}
                    </p>
                  </div>
                </div>
              )}
            />
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="duration-amount"
              label={t("duration.amount")}
              error={useDefault ? null : amountError}
              hint={t("duration.range")}
              disabled={useDefault}
              inputMode="numeric"
              latin
              autoFocus={target.kind !== "installation"}
              {...register("amount")}
            />
            <Controller
              control={control}
              name="unit"
              render={({ field }) => (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="duration-unit" className="mb-1">
                    {t("duration.unit")}
                  </Label>
                  <Select value={field.value} onValueChange={field.onChange} disabled={useDefault}>
                    <SelectTrigger id="duration-unit" ref={field.ref} className="h-9 w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {DURATION_UNITS.map((unit) => (
                        <SelectItem key={unit} value={unit}>
                          {t(`duration.units.${unit}`)}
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
              {isSubmitting ? t("duration.working") : t("duration.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
