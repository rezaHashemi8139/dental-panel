import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { AlertTriangleIcon, LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import type { AppPlatform, AppRelease } from "@/gen/dental/v1/admin_pb";
import { translateMessage, type Message } from "@/i18n/message";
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

interface AppDeleteDialogProps {
  platform: AppPlatform;
  /** Deletes only this release, which is on offer; none for the whole system. */
  release?: AppRelease;
  onOpenChange: (open: boolean) => void;
}

/**
 * Asks before the release of a system is withdrawn, alone or with the system. The installer is deleted on
 * the server, so the version or the key has to be typed to confirm.
 */
export function AppDeleteDialog({ platform, release, onOpenChange }: AppDeleteDialogProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Message | null>(null);
  const expected = release ? release.version : platform.key;
  const confirmed = confirmation.trim() === expected;
  const withdrawn = platform.release;

  async function remove() {
    if (!confirmed) return;
    setBusy(true);
    setError(null);
    try {
      if (release) await adminClient.deleteAppRelease({ platformKey: platform.key, version: release.version });
      else await adminClient.deleteAppPlatform({ key: platform.key });
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void remove();
          }}
          noValidate
        >
          <DialogHeader>
            <DialogTitle>{t(release ? "appReleases.delete.releaseTitle" : "appReleases.delete.platformTitle")}</DialogTitle>
            <DialogDescription>
              {release
                ? t("appReleases.delete.releaseDescription", { name: platform.name, version: release.version })
                : t("appReleases.delete.platformDescription", { name: platform.name })}
            </DialogDescription>
          </DialogHeader>

          {withdrawn && (
            <Alert variant="destructive">
              <AlertTriangleIcon />
              <AlertDescription>
                <p>{t("appReleases.delete.withdrawn", { version: withdrawn.version })}</p>
                {withdrawn.minimumVersion && <p>{t("appReleases.delete.forcedLifted")}</p>}
              </AlertDescription>
            </Alert>
          )}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          <FormField
            id="app-delete-confirmation"
            label={t("appReleases.delete.confirmLabel", { text: expected })}
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            autoComplete="off"
            autoFocus
            latin
          />

          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="destructive" disabled={busy || !confirmed}>
              {busy && <LoaderCircleIcon className="animate-spin" />}
              {t(busy ? "appReleases.delete.working" : "appReleases.delete.submit")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
