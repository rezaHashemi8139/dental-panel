import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toMessage } from "@/api/errors";
import { appReleaseSchema, type AppReleaseValues } from "@/auth/schemas";
import type { AppPlatform } from "@/gen/dental/v1/admin_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { appKind, MAX_INSTALLER_MEGABYTES, publishAppRelease } from "@/lib/app-release";
import { fieldError } from "@/lib/form";
import { useFormat } from "@/lib/format";
import { readReleaseDescription } from "@/lib/release-description";
import { AppForcedConfirmation } from "@/components/app-forced-confirmation";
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
import { Switch } from "@/components/ui/switch";

interface AppReleaseDialogProps {
  /** What it is for. */
  platform: AppPlatform;
  onOpenChange: (open: boolean) => void;
}

/**
 * Uploads a new version of an app, which every older app of that system is then offered, or has
 * to install if it is forced. Stays open until it is done. Mounted only while open, so every
 * opening starts with a fresh form.
 */
export function AppReleaseDialog({ platform, onOpenChange }: AppReleaseDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const [percent, setPercent] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const kind = appKind(platform);
  const current = platform.release?.version;
  const {
    register,
    control,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AppReleaseValues>({
    resolver: zodResolver(appReleaseSchema(platform)),
    defaultValues: { platformKey: platform.key, version: "", forced: false, notes: "" },
  });
  const forced = watch("forced");

  function changeForced(next: boolean) {
    setValue("forced", next);
    setConfirmed(false);
  }

  /** The build of a desktop app already knows the rest of the form; everything can still be changed. */
  async function chooseInstaller(file: File | undefined) {
    setValue("description", undefined);
    // The type has no "none chosen"; the schema refuses it.
    setValue("installer", file as File, { shouldValidate: kind !== "desktop" });
    if (!file || kind !== "desktop") return;
    const description = await readReleaseDescription(file, platform.key);
    // Another file was chosen meanwhile.
    if (getValues("installer") !== file) return;
    setValue("description", description ?? undefined);
    setValue("installer", file, { shouldValidate: true });
    if (!description) return;
    setValue("version", description.version, { shouldValidate: true });
    setValue("notes", description.notes);
    changeForced(description.forced);
  }

  async function submit(values: AppReleaseValues) {
    setError(null);
    setPercent(0);
    try {
      await publishAppRelease(values, setPercent);
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  function progress() {
    return percent < 100
      ? t("appReleases.dialog.uploading", { percent: format.percent(percent) })
      : t("appReleases.dialog.publishing");
  }

  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>{t("appReleases.dialog.title", { name: platform.name })}</DialogTitle>
            <DialogDescription>{t("appReleases.dialog.description")}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          <Controller
            control={control}
            name="installer"
            render={({ field }) => (
              <FormField
                id="app-release-installer"
                label={t("appReleases.fields.installer")}
                hint={t(`appReleases.fields.installerHint.${kind}`, {
                  extension: platform.fileExtension,
                  size: format.number(MAX_INSTALLER_MEGABYTES[kind]),
                })}
                error={fieldError(errors.installer)}
                type="file"
                accept={platform.fileExtension.slice(platform.fileExtension.lastIndexOf("."))}
                disabled={isSubmitting}
                ref={field.ref}
                onChange={(e) => void chooseInstaller(e.target.files?.[0])}
              />
            )}
          />
          <FormField
            id="app-release-version"
            label={t("appReleases.fields.version")}
            hint={
              current ? t("appReleases.fields.versionHint", { version: current }) : t("appReleases.fields.firstVersionHint")
            }
            error={fieldError(errors.version)}
            latin
            readOnly={isSubmitting}
            {...register("version")}
          />
          <ReasonField
            id="app-release-notes"
            label={t("appReleases.fields.notes")}
            hint={t("appReleases.fields.notesHint")}
            error={fieldError(errors.notes)}
            readOnly={isSubmitting}
            {...register("notes")}
          />

          <div className="flex items-start gap-3">
            <Switch
              id="app-release-forced"
              className="mt-0.5"
              checked={forced}
              onCheckedChange={changeForced}
              disabled={isSubmitting}
              aria-describedby="app-release-forced-hint"
            />
            <div className="flex flex-col gap-1">
              <Label htmlFor="app-release-forced">{t("appReleases.fields.forced")}</Label>
              <p id="app-release-forced-hint" className="text-xs text-muted-foreground">
                {t("appReleases.fields.forcedHint")}
              </p>
            </div>
          </div>
          {forced && (
            <AppForcedConfirmation
              kind={kind}
              confirmed={confirmed}
              onConfirmedChange={setConfirmed}
              disabled={isSubmitting}
            />
          )}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting || (forced && !confirmed)}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting ? progress() : t("appReleases.dialog.publish")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
