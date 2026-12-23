import { useState } from "react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { AiExchangeRate } from "@/gen/dental/v1/admin_ai_pb";
import { trimDecimal } from "@/lib/ai-pricing";
import { useFormat } from "@/lib/format";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface AiExchangeRateDialogProps {
  /** The rate in force; none when there is none, or while the server does not tell. */
  current?: AiExchangeRate;
  /** How far, in percent, a rate may be from the one in force without a warning. */
  bandPercent: number;
  onOpenChange: (open: boolean) => void;
}

/** Sets the dollar rate from now on. The page reloads once saved. Mounted only while open. */
export function AiExchangeRateDialog({ current, bandPercent, onOpenChange }: AiExchangeRateDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const [text, setText] = useState("");
  const rate = text.trim();
  // The server's rule (SetAiExchangeRateRequest).
  const valid = /^[0-9]{1,14}(\.[0-9]{1,6})?$/.test(rate) && Number(rate) > 0;
  const before = Number(current?.usdToRialDec);
  const farOff = valid && before > 0 && Math.abs(Number(rate) / before - 1) * 100 > bandPercent;

  return (
    <AiActionDialog
      title={t("ai.limits.exchangeRate.dialogTitle")}
      description={t("ai.limits.exchangeRate.dialogDescription")}
      submitLabel={t("ai.save")}
      blocked={!valid}
      onSubmit={(reason) => adminClient.setAiExchangeRate({ usdToRialDec: rate, reason })}
      onOpenChange={onOpenChange}
    >
      <FormField
        id="exchange-rate"
        label={t("ai.limits.exchangeRate.field")}
        hint={
          valid
            ? t("ai.limits.exchangeRate.oneDollar", { amount: format.rialsDecimal(rate) })
            : t("ai.limits.exchangeRate.hint")
        }
        error={rate && !valid ? t("ai.limits.exchangeRate.invalid") : null}
        placeholder={current && trimDecimal(current.usdToRialDec)}
        inputMode="decimal"
        latin
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {farOff && current && (
        <Alert variant="warning">
          <AlertDescription>
            {t("ai.limits.exchangeRate.farOff", { rate: format.rialsDecimal(current.usdToRialDec) })}
          </AlertDescription>
        </Alert>
      )}
    </AiActionDialog>
  );
}
