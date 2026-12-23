import { HourglassIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** In place of a part of the AI pages the server does not have yet (see unlessUnsupported in src/api/errors.ts). */
export function AiNotAvailable() {
  const { t } = useTranslation();
  return (
    <Alert role="status">
      <HourglassIcon />
      <AlertDescription>{t("ai.notAvailable")}</AlertDescription>
    </Alert>
  );
}
