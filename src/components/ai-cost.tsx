import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  ClockIcon,
  HandIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AiAmountSplit } from "@/gen/dental/v1/admin_ai_pb";
import { openParts, type CostStatusName } from "@/lib/ai-cost";
import { useFormat } from "@/lib/format";
import { cn } from "@/lib/utils";

const ICONS: Record<CostStatusName, LucideIcon> = {
  exact: CircleCheckIcon,
  estimated: CircleDashedIcon,
  pending: ClockIcon,
  failed: CircleXIcon,
  held: HandIcon,
};

/** How sure a cost is, as a word with an icon (never colour alone). */
export function CostStatus({ status, className }: { status: CostStatusName; className?: string }) {
  const { t } = useTranslation();
  const Icon = ICONS[status];
  return (
    <span className={cn("inline-flex items-center gap-1", className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden />
      {t(`ai.costStatus.${status}`)}
    </span>
  );
}

/**
 * Under a total: which part of it is exact and which is still an estimate. Nothing when
 * all of it is exact.
 */
export function AmountSplit({ split }: { split: AiAmountSplit | undefined }) {
  const format = useFormat();
  const parts = openParts(split);
  if (parts.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1 text-xs font-normal text-muted-foreground">
      {parts.map(({ status, rialsDec }) => (
        <li key={status} className="flex flex-wrap items-center justify-between gap-x-3">
          <CostStatus status={status} />
          <span>{format.rialsDecimal(rialsDec)}</span>
        </li>
      ))}
    </ul>
  );
}
