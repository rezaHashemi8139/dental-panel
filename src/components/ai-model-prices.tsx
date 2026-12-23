import { useTranslation } from "react-i18next";
import type { AiModelPrice } from "@/gen/dental/v1/admin_ai_pb";
import { MODEL_PRICES } from "@/lib/ai-models";
import { useFormat } from "@/lib/format";

/** The prices a company publishes for a model, in dollars; only the ones it gives. */
export function AiModelPrices({ price }: { price: AiModelPrice | undefined }) {
  const { t } = useTranslation();
  const format = useFormat();
  const given = MODEL_PRICES.filter((name) => price?.[name]);
  if (!price || given.length === 0) return <>{t("ai.models.noPrice")}</>;
  return (
    <ul className="flex flex-col gap-0.5">
      {given.map((name) => (
        <li key={name}>
          <span className="text-muted-foreground">{t(`ai.models.prices.${name}`)}: </span>
          {format.usdDecimal(price[name], 6)}
        </li>
      ))}
    </ul>
  );
}
