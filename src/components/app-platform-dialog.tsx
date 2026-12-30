import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { InfoIcon, LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toMessage } from "@/api/errors";
import { appPlatformSchema, type AppPlatformValues } from "@/auth/schemas";
import type { AppPlatform } from "@/gen/dental/v1/admin_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { APK_EXTENSION, APP_KINDS, appKind, saveAppPlatform, type AppKind } from "@/lib/app-release";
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

interface AppPlatformDialogProps {
  /** The system to edit; null for a new one. */
  platform: AppPlatform | null;
  /** The keys that are taken. */
  keys: string[];
  onOpenChange: (open: boolean) => void;
}

/**
 * Adds a system that apps are published for, or edits one. Its key and kind stay as they are, because
 * the installed apps ask with them. Mounted only while open, so every opening starts with a fresh form.
 */
export function AppPlatformDialog({ platform, keys, onOpenChange }: AppPlatformDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AppPlatformValues>({
    resolver: zodResolver(appPlatformSchema(platform ? [] : keys)),
    defaultValues: platform
      ? { name: platform.name, key: platform.key, kind: appKind(platform), fileExtension: platform.fileExtension }
      : { name: "", key: "", kind: "desktop", fileExtension: "" },
  });
  const kind = watch("kind");

  function changeKind(next: AppKind) {
    setValue("kind", next);
    if (next === "phoneApk") setValue("fileExtension", APK_EXTENSION);
    else if (kind === "phoneApk") setValue("fileExtension", "");
  }

  async function submit(values: AppPlatformValues) {
    setError(null);
    try {
      await saveAppPlatform(values, !platform);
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
            <DialogTitle>{t(platform ? "appReleases.platform.editTitle" : "appReleases.platform.newTitle")}</DialogTitle>
            <DialogDescription>
              {t(platform ? "appReleases.platform.editDescription" : "appReleases.platform.newDescription")}
            </DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}
          {!platform && (
            <Alert variant="info">
              <InfoIcon />
              <AlertDescription>{t("appReleases.platform.needsApp")}</AlertDescription>
            </Alert>
          )}

          <FormField
            id="app-platform-name"
            label={t("appReleases.platform.name")}
            hint={t("appReleases.platform.nameHint")}
            error={fieldError(errors.name)}
            autoFocus
            {...register("name")}
          />
          <Controller
            control={control}
            name="kind"
            render={({ field }) => (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="app-platform-kind" className="mb-1">
                  {t("appReleases.platform.kind")}
                </Label>
                <Select value={field.value} onValueChange={(next) => changeKind(next as AppKind)} disabled={!!platform}>
                  <SelectTrigger
                    id="app-platform-kind"
                    ref={field.ref}
                    className="h-9 w-full"
                    aria-describedby="app-platform-kind-hint"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {APP_KINDS.map((name) => (
                      <SelectItem key={name} value={name}>
                        {t(`appReleases.kinds.${name}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p id="app-platform-kind-hint" className="text-xs text-muted-foreground">
                  {t(`appReleases.platform.kindHint.${field.value}`)}
                </p>
              </div>
            )}
          />
          <FormField
            id="app-platform-key"
            label={t("appReleases.platform.key")}
            hint={platform ? t("appReleases.platform.keyFixed") : t(`appReleases.platform.keyHint.${kind}`)}
            error={fieldError(errors.key)}
            latin
            readOnly={!!platform}
            {...register("key")}
          />
          <FormField
            id="app-platform-extension"
            label={t("appReleases.platform.extension")}
            hint={t("appReleases.platform.extensionHint")}
            error={fieldError(errors.fileExtension)}
            latin
            readOnly={kind === "phoneApk"}
            {...register("fileExtension")}
          />

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {t(isSubmitting ? "appReleases.saving" : platform ? "appReleases.save" : "appReleases.platform.create")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
