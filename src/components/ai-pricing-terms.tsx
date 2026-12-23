import { useTranslation } from "react-i18next";
import { AiPricingMode, type AiPricingTerms, type AiPricingVersion } from "@/gen/dental/v1/admin_ai_pb";
import { CUSTOM_RATES } from "@/lib/ai-pricing";
import { useFormat } from "@/lib/format";
import { Detail } from "@/components/detail";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** Pricing terms in one line, e.g. "25%"; an override's end (no terms) says so. */
export function useTermsText() {
  const { t, i18n } = useTranslation();
  const format = useFormat();
  return (terms: AiPricingTerms | undefined): string => {
    switch (terms?.mode) {
      case undefined:
        return t("ai.pricing.terms.ended");
      case AiPricingMode.MARKUP:
        return t("ai.pricing.terms.markup", { percent: format.percent(Number(terms.markupPercentDec)) });
      case AiPricingMode.MULTIPLIER:
        return t("ai.pricing.terms.multiplier", {
          multiplier: new Intl.NumberFormat(i18n.resolvedLanguage, { maximumFractionDigits: 6 }).format(
            Number(terms.multiplierDec),
          ),
        });
      case AiPricingMode.CUSTOM_RATES:
        return t("ai.pricing.terms.customRates");
      default:
        return t("common.empty");
    }
  };
}

/** In a dialog that saves a price: the scheduled change that saving cancels; nothing when there is none. */
export function CancelsScheduled({ scheduled }: { scheduled: AiPricingVersion | undefined }) {
  const { t } = useTranslation();
  const format = useFormat();
  const termsText = useTermsText();
  if (!scheduled) return null;
  return (
    <Alert variant="warning">
      <AlertDescription>
        {t("ai.pricing.dialog.cancelsScheduled", {
          time: format.dateTime(scheduled.effectiveAt),
          terms: termsText(scheduled.terms),
        })}
      </AlertDescription>
    </Alert>
  );
}

/** The five rates of custom pricing; nothing for the other modes. */
export function CustomRates({ terms }: { terms: AiPricingTerms }) {
  const { t } = useTranslation();
  const format = useFormat();
  const rates = terms.customRates;
  if (!rates) return null;
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {CUSTOM_RATES.map((rate) => (
        <Detail key={rate} label={t(`ai.pricing.rates.${rate}`)}>
          {format.rialsDecimal(rates[rate])}
        </Detail>
      ))}
    </dl>
  );
}
