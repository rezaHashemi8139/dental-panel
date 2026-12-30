import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import { appReleaseEditSchema, type AppReleaseEditValues } from "@/auth/schemas";
import type { AppPlatform, AppRelease } from "@/gen/dental/v1/admin_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { appKind } from "@/lib/app-release";
import { fieldError } from "@/lib/form";
import { AppForcedConfirmation } from "@/components/app-forced-confirmation";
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

/** Radix has no empty value for "nobody has to update". */
const NONE = "none";

interface AppReleaseEditDialogProps {
  platform: AppPlatform;
  /** The one on offer for it. */
  release: AppRelease;
  onOpenChange: (open: boolean) => void;
}

/**
 * Changes the notes of the release on offer and which older versions have to update. The version and the
 * file stay: the signature belongs to both. Mounted only while open.
 */
export function AppReleaseEditDialog({ platform, release, onOpenChange }: AppReleaseEditDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const { version, minimumVersion: before } = release;
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AppReleaseEditValues>({
    resolver: zodResolver(appReleaseEditSchema),
    defaultValues: { notes: release.notes, minimumVersion: before },
  });
  // The minimum in force can be one from an earlier forced release; it can be kept, but no other be typed.
  const minimums = [...new Set([before, version])].filter(Boolean);
  const newlyForced = watch("minimumVersion") === version && before !== version;

  async function submit(values: AppReleaseEditValues) {
    setError(null);
    try {
      await adminClient.updateAppRelease({ platformKey: platform.key, version, ...values });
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
            <DialogTitle>{t("appReleases.edit.title", { name: platform.name, version })}</DialogTitle>
            <DialogDescription>{t("appReleases.edit.description")}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          <ReasonField
            id="app-release-edit-notes"
            label={t("appReleases.fields.notes")}
            hint={t("appReleases.fields.notesHint")}
            error={fieldError(errors.notes)}
            readOnly={isSubmitting}
            {...register("notes")}
          />
          <Controller
            control={control}
            name="minimumVersion"
            render={({ field }) => (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="app-release-edit-minimum" className="mb-1">
                  {t("appReleases.fields.forced")}
                </Label>
                <Select
                  value={field.value || NONE}
                  onValueChange={(next) => {
                    field.onChange(next === NONE ? "" : next);
                    setConfirmed(false);
                  }}
                  disabled={isSubmitting}
                >
                  <SelectTrigger id="app-release-edit-minimum" ref={field.ref} className="h-9 w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("appReleases.notForced")}</SelectItem>
                    {minimums.map((minimum) => (
                      <SelectItem key={minimum} value={minimum}>
                        {t("appReleases.forcedBelow", { version: minimum })}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
          />
          {newlyForced && (
            <AppForcedConfirmation
              kind={appKind(platform)}
              confirmed={confirmed}
              onConfirmedChange={setConfirmed}
              disabled={isSubmitting}
            />
          )}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting || (newlyForced && !confirmed)}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {t(isSubmitting ? "appReleases.saving" : "appReleases.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
