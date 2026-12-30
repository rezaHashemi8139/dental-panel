import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toMessage } from "@/api/errors";
import { appReleaseSchema, type AppReleaseValues } from "@/auth/schemas";
import type { AppRelease } from "@/gen/dental/v1/admin_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { APP_INSTALLERS, APP_SYSTEMS, publishAppRelease, type AppSystem } from "@/lib/app-release";
import { fieldError } from "@/lib/form";
import { useFormat } from "@/lib/format";
import { parseReleaseDescription } from "@/lib/release-description";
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
import { Switch } from "@/components/ui/switch";

interface AppReleaseDialogProps {
  /** The versions on offer. */
  releases: AppRelease[];
  onOpenChange: (open: boolean) => void;
}

const emptyForm = (system: AppSystem) => ({ system, version: "", forced: false, notes: "" });

/**
 * Uploads a new version of an app, which every older app of that system is then offered, or has
 * to install if it is forced. Stays open until it is done. Mounted only while open, so every
 * opening starts with a fresh form.
 */
export function AppReleaseDialog({ releases, onOpenChange }: AppReleaseDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const [percent, setPercent] = useState(0);
  const [confirmed, setConfirmed] = useState(false);
  const currentVersion = (system: AppSystem) =>
    releases.find(({ platform }) => platform === APP_INSTALLERS[system].platform)?.version;
  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AppReleaseValues>({
    resolver: zodResolver(appReleaseSchema(currentVersion)),
    defaultValues: emptyForm(APP_SYSTEMS[0]),
  });
  const system = watch("system");
  const forced = watch("forced");
  const current = currentVersion(system);

  function changeForced(next: boolean) {
    setValue("forced", next);
    setConfirmed(false);
  }

  /** Each system has its own file and versions, so the form starts again. */
  function changeSystem(next: AppSystem) {
    reset(emptyForm(next));
    setConfirmed(false);
    setError(null);
  }

  /** The build already knows most of the form; everything can still be changed. */
  async function readDescription(file: File | undefined) {
    const description = file && (parseReleaseDescription(await file.text()) ?? undefined);
    setValue("description", description, { shouldValidate: true });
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
            <DialogTitle>{t("appReleases.dialog.title")}</DialogTitle>
            <DialogDescription>{t("appReleases.dialog.description")}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="app-release-system" className="mb-1">
              {t("appReleases.fields.system")}
            </Label>
            <Select value={system} onValueChange={(next) => changeSystem(next as AppSystem)} disabled={isSubmitting}>
              <SelectTrigger id="app-release-system" className="h-9 w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {APP_SYSTEMS.map((name) => (
                  <SelectItem key={name} value={name}>
                    {t(`appReleases.systems.${name}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Controller
            key={system}
            control={control}
            name="installer"
            render={({ field }) => (
              <FormField
                id="app-release-installer"
                label={t("appReleases.fields.installer")}
                hint={t(`appReleases.fields.installerHint.${system}`)}
                error={fieldError(errors.installer)}
                type="file"
                accept={APP_INSTALLERS[system].extension}
                disabled={isSubmitting}
                ref={field.ref}
                onChange={(e) => field.onChange(e.target.files?.[0])}
              />
            )}
          />
          {system === "windows" && (
            <FormField
              id="app-release-description"
              label={t("appReleases.fields.description")}
              hint={t("appReleases.fields.descriptionHint")}
              error={errors.description ? t("appReleases.validation.description") : null}
              type="file"
              accept=".json"
              disabled={isSubmitting}
              onChange={(e) => void readDescription(e.target.files?.[0])}
            />
          )}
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
            <Alert variant="destructive">
              <AlertDescription className="flex flex-col gap-3">
                {t(`appReleases.forcedWarning.${system}`)}
                <span className="flex items-center gap-3">
                  <Switch
                    id="app-release-confirmed"
                    checked={confirmed}
                    onCheckedChange={setConfirmed}
                    disabled={isSubmitting}
                  />
                  <Label htmlFor="app-release-confirmed">{t("appReleases.fields.confirmed")}</Label>
                </span>
              </AlertDescription>
            </Alert>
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
