import { useTranslation } from "react-i18next";
import type { AppKind } from "@/lib/app-release";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface AppForcedConfirmationProps {
  kind: AppKind;
  confirmed: boolean;
  onConfirmedChange: (confirmed: boolean) => void;
  disabled: boolean;
}

/** What a forced update does to older apps, to be confirmed before it is published. */
export function AppForcedConfirmation({ kind, confirmed, onConfirmedChange, disabled }: AppForcedConfirmationProps) {
  const { t } = useTranslation();
  return (
    <Alert variant="destructive">
      <AlertDescription className="flex flex-col gap-3">
        {t(`appReleases.forcedWarning.${kind}`)}
        <span className="flex items-center gap-3">
          <Switch id="app-forced-confirmed" checked={confirmed} onCheckedChange={onConfirmedChange} disabled={disabled} />
          <Label htmlFor="app-forced-confirmed">{t("appReleases.fields.confirmed")}</Label>
        </span>
      </AlertDescription>
    </Alert>
  );
}
