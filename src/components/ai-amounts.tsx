import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { AiAmountSplit } from "@/gen/dental/v1/admin_ai_pb";
import { percentOf } from "@/lib/decimal";
import { useFormat } from "@/lib/format";
import { AmountSplit, CostStatus } from "@/components/ai-cost";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface AiAmountsProps {
  costRialsDec: string;
  chargeRialsDec: string;
  marginRialsDec: string;
  costUsdDec?: string;
  costSplit?: AiAmountSplit;
  chargeSplit?: AiAmountSplit;
  /** Part of the cost, and with it the profit, may still change. */
  estimated: boolean;
  /** More under the profit, such as a link. */
  children?: ReactNode;
}

/** What AvalAI took, what clinics owe for it, and what is left between the two. For administrators only. */
export function AiAmounts({
  costRialsDec,
  chargeRialsDec,
  marginRialsDec,
  costUsdDec,
  costSplit,
  chargeSplit,
  estimated,
  children,
}: AiAmountsProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const profit = percentOf(marginRialsDec, costRialsDec);

  return (
    <div className="grid gap-6 md:grid-cols-3">
      <AmountCard label={t("ai.amounts.cost")} amount={format.rialsDecimal(costRialsDec)}>
        {costUsdDec && (
          <p className="text-xs text-muted-foreground" title={t("common.usd", { amount: costUsdDec })}>
            {format.usdDecimal(costUsdDec, 2)}
          </p>
        )}
        <AmountSplit split={costSplit} />
      </AmountCard>
      <AmountCard label={t("ai.amounts.charge")} amount={format.rialsDecimal(chargeRialsDec)}>
        <AmountSplit split={chargeSplit} />
      </AmountCard>
      <AmountCard label={t("ai.amounts.profit")} amount={format.rialsDecimal(marginRialsDec)}>
        {profit !== null && (
          <p className="text-sm font-medium">{t("ai.amounts.profitPercent", { percent: format.percent(profit) })}</p>
        )}
        {estimated && (
          <p className="text-xs text-muted-foreground">
            <CostStatus status="estimated" /> · {t("ai.amounts.profitEstimated")}
          </p>
        )}
        {children}
      </AmountCard>
    </div>
  );
}

function AmountCard({ label, amount, children }: { label: string; amount: string; children?: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="text-xl">{amount}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-2">{children}</CardContent>
    </Card>
  );
}
