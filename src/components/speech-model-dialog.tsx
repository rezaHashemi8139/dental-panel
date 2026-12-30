import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { toMessage } from "@/api/errors";
import { speechModelSchema, type SpeechModelValues } from "@/auth/schemas";
import { translateMessage, type Message } from "@/i18n/message";
import { fieldError } from "@/lib/form";
import { useFormat } from "@/lib/format";
import { publishSpeechModel } from "@/lib/speech-model";
import { nextVersion } from "@/lib/version";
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

const FIRST_VERSION = "1.0.0";

interface SpeechModelDialogProps {
  /** The version on offer; none if there is no model yet. */
  currentVersion: string | undefined;
  onOpenChange: (open: boolean) => void;
}

/**
 * Uploads a new speech model, which every desktop app is then offered. Stays open until it is
 * done. Mounted only while open, so every opening starts with a fresh form.
 */
export function SpeechModelDialog({ currentVersion, onOpenChange }: SpeechModelDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const [percent, setPercent] = useState(0);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SpeechModelValues>({
    resolver: zodResolver(speechModelSchema(currentVersion)),
    defaultValues: { version: nextVersion(currentVersion, FIRST_VERSION) },
  });

  async function submit({ files, version }: SpeechModelValues) {
    setError(null);
    setPercent(0);
    try {
      await publishSpeechModel(files[0], version, setPercent);
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  function progress() {
    return percent < 100
      ? t("settings.speechModel.uploading", { percent: format.percent(percent) })
      : t("settings.speechModel.publishing");
  }

  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-md">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>{t("settings.speechModel.dialogTitle")}</DialogTitle>
            <DialogDescription>{t("settings.speechModel.dialogDescription")}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          <FormField
            id="speech-model-file"
            label={t("settings.speechModel.file")}
            hint={t("settings.speechModel.fileHint")}
            error={fieldError(errors.files)}
            type="file"
            accept=".bz2"
            disabled={isSubmitting}
            {...register("files")}
          />
          <FormField
            id="speech-model-version"
            label={t("settings.speechModel.version")}
            hint={t("settings.speechModel.versionHint")}
            error={fieldError(errors.version)}
            latin
            readOnly={isSubmitting}
            {...register("version")}
          />

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting ? progress() : t("settings.speechModel.upload")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
