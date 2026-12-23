import { useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { allMonths, monthToString, recentMonths, type BillingMonth } from "@/lib/ai-month";
import { useFormat } from "@/lib/format";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const ALL = "all";

interface AiMonthSelectProps {
  /** The month shown; none for all of them. */
  month: BillingMonth | undefined;
  /** Offers "all months" too, and makes that the choice when the address has no month. */
  withAll?: boolean;
}

/**
 * Chooses a billing month. It goes to the address bar (?month=1405-09); no month there
 * means this one, or all of them with `withAll`.
 */
export function AiMonthSelect({ month, withAll }: AiMonthSelectProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const months = withAll ? allMonths() : recentMonths();
  const none = withAll ? ALL : monthToString(months[0]);

  function choose(value: string) {
    void navigate({
      to: ".",
      search: (search: Record<string, unknown>) => ({
        ...search,
        month: value === none ? undefined : value,
        page: undefined,
      }),
    });
  }

  return (
    <div className="flex items-center gap-2">
      <Label htmlFor="ai-month">{t("ai.month")}</Label>
      <Select value={month ? monthToString(month) : ALL} onValueChange={choose}>
        <SelectTrigger id="ai-month" className="min-w-36">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {withAll && <SelectItem value={ALL}>{t("ai.allMonths")}</SelectItem>}
          {months.map((item) => (
            <SelectItem key={monthToString(item)} value={monthToString(item)}>
              {format.month(item)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}
