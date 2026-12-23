import { useState, type ReactNode } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ChangedMeanwhileError, toMessage } from "@/api/errors";
import { aiReasonSchema, type AiReasonValues } from "@/auth/schemas";
import { translateMessage, type Message } from "@/i18n/message";
import { fieldError } from "@/lib/form";
import { cn } from "@/lib/utils";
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

interface AiActionDialogProps {
  title: string;
  description: string;
  submitLabel: string;
  /** In place of "saving" while it is done. */
  busyLabel?: string;
  destructive?: boolean;
  /** For more than a few lines above the reason; the keyboard then starts at the top. */
  wide?: boolean;
  /** Something above the reason still has to be confirmed. */
  blocked?: boolean;
  /** Does it; what it throws is shown and the dialog stays open. */
  onSubmit: (reason: string) => Promise<unknown>;
  onOpenChange: (open: boolean) => void;
  /** What is about to change, above the reason. */
  children?: ReactNode;
}

/**
 * Asks why, then does one thing to the AI gateway. The page reloads once it is done.
 * Mounted only while open, so every opening starts with an empty reason.
 */
export function AiActionDialog({
  title,
  description,
  submitLabel,
  busyLabel,
  destructive,
  wide,
  blocked,
  onSubmit,
  onOpenChange,
  children,
}: AiActionDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  // The dialog shows an old state: it can only be closed, and the page then loads the new one.
  const [outdated, setOutdated] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AiReasonValues>({ resolver: zodResolver(aiReasonSchema), defaultValues: { reason: "" } });

  async function submit({ reason }: AiReasonValues) {
    setError(null);
    try {
      await onSubmit(reason);
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setOutdated(e instanceof ChangedMeanwhileError);
      setError(toMessage(e));
    }
  }

  function close() {
    if (outdated) void router.invalidate();
    onOpenChange(false);
  }

  return (
    <Dialog open onOpenChange={(next) => !next && !isSubmitting && close()}>
      <DialogContent className={cn("max-h-[calc(100svh-2rem)] overflow-y-auto", wide ? "sm:max-w-2xl" : "sm:max-w-md")}>
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          {children}
          <ReasonField
            id="action-reason"
            label={t("ai.reason.label")}
            hint={t("ai.reason.hint")}
            error={fieldError(errors.reason)}
            autoFocus={!wide}
            {...register("reason")}
          />

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={close}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              variant={destructive ? "destructive" : "default"}
              disabled={isSubmitting || blocked || outdated}
            >
              {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
              {isSubmitting ? (busyLabel ?? t("ai.saving")) : submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
