import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { AiOwnerPricing, AiPricingTerms } from "@/gen/dental/v1/admin_ai_pb";
import { scheduledVersion } from "@/lib/ai-pricing";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { CancelsScheduled, useTermsText } from "@/components/ai-pricing-terms";
import { Detail } from "@/components/detail";

interface DeleteAiOwnerPricingDialogProps {
  pricing: AiOwnerPricing;
  /** The general price the owner falls back to; none when it is not set yet. */
  general?: AiPricingTerms;
  onOpenChange: (open: boolean) => void;
}

/** Ends one owner's own price from now on: the general price applies again. */
export function DeleteAiOwnerPricingDialog({ pricing, general, onOpenChange }: DeleteAiOwnerPricingDialogProps) {
  const { t } = useTranslation();
  const termsText = useTermsText();
  return (
    <AiActionDialog
      title={t("ai.pricing.delete.title", { name: pricing.ownerName })}
      description={t("ai.pricing.delete.description")}
      submitLabel={t("ai.pricing.delete.submit")}
      destructive
      onSubmit={(reason) => adminClient.deleteAiOwnerPricing({ ownerId: pricing.ownerId, reason })}
      onOpenChange={onOpenChange}
    >
      <dl className="grid gap-4 sm:grid-cols-2">
        <Detail label={t("ai.pricing.delete.before")}>{termsText(pricing.version?.terms)}</Detail>
        <Detail label={t("ai.pricing.delete.after")}>
          {general ? termsText(general) : t("ai.pricing.notSet.short")}
        </Detail>
      </dl>
      <CancelsScheduled scheduled={scheduledVersion(pricing)} />
      <p className="text-xs text-muted-foreground">{t("ai.pricing.dialog.pastUnchanged")}</p>
    </AiActionDialog>
  );
}
