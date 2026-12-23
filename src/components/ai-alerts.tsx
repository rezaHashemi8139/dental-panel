import { Link } from "@tanstack/react-router";
import { CircleAlertIcon, TriangleAlertIcon } from "lucide-react";
import type { ParseKeys } from "i18next";
import { useTranslation } from "react-i18next";
import { AiAlertKind, AiSetupItem, type AiAlert } from "@/gen/dental/v1/admin_ai_pb";
import { useFormat } from "@/lib/format";
import { Alert, AlertDescription } from "@/components/ui/alert";

/** What each alert says; `serious` ones stop AI or may cost money nobody asked for. */
const ALERTS: Partial<Record<AiAlertKind, { text: ParseKeys; serious?: boolean }>> = {
  [AiAlertKind.KILL_SWITCH_TRIPPED]: { text: "ai.alerts.killSwitchTripped", serious: true },
  [AiAlertKind.SPEND_UNEXPLAINED]: { text: "ai.alerts.spendUnexplained", serious: true },
  [AiAlertKind.FOREIGN_TRANSACTION]: { text: "ai.alerts.foreignTransaction", serious: true },
  [AiAlertKind.DAILY_CAP_REACHED]: { text: "ai.alerts.dailyCapReached", serious: true },
  [AiAlertKind.BALANCE_LOW]: { text: "ai.alerts.balanceLow", serious: true },
  [AiAlertKind.PROVIDER_ERROR]: { text: "ai.alerts.providerError", serious: true },
  [AiAlertKind.RATE_NOT_SET_THIS_MONTH]: { text: "ai.alerts.rateNotSet" },
  [AiAlertKind.COST_HELD]: { text: "ai.alerts.costHeld" },
  [AiAlertKind.RECONCILIATION_FAILED]: { text: "ai.alerts.reconciliationFailed" },
  [AiAlertKind.PENDING_OVER_1H]: { text: "ai.alerts.pendingOverHour" },
  [AiAlertKind.SPEND_CHECK_FAILED]: { text: "ai.alerts.spendCheckFailed" },
  [AiAlertKind.SPEND_LIST_FAILED]: { text: "ai.alerts.spendListFailed" },
  [AiAlertKind.SPEND_LIST_CAPPED]: { text: "ai.alerts.spendListCapped" },
  [AiAlertKind.CLOCK_DIFFERENCE]: { text: "ai.alerts.clockDifference" },
  [AiAlertKind.SETUP_INCOMPLETE]: { text: "ai.alerts.setupIncomplete" },
};

/** What each missing setting is called and where it is set. */
const SETUP_ITEMS: Partial<Record<AiSetupItem, { text: ParseKeys; to: "/ai/limits" | "/ai/pricing" }>> = {
  [AiSetupItem.DEFAULT_BUDGET]: { text: "ai.setup.defaultBudget", to: "/ai/limits" },
  [AiSetupItem.DAILY_CAP]: { text: "ai.setup.dailyCap", to: "/ai/limits" },
  [AiSetupItem.EXCHANGE_RATE]: { text: "ai.setup.exchangeRate", to: "/ai/limits" },
  [AiSetupItem.PRICING_POLICY]: { text: "ai.setup.pricingPolicy", to: "/ai/pricing" },
  [AiSetupItem.SPEND_THRESHOLDS]: { text: "ai.setup.spendThresholds", to: "/ai/limits" },
};

/** The settings without which every request is refused, each with a link to where it is set; nothing when all are. */
export function AiSetupMissing({ missing }: { missing: AiSetupItem[] }) {
  const { t } = useTranslation();
  if (missing.length === 0) return null;
  return (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertDescription>
        {t("ai.setup.missing")}
        <ul className="list-disc ps-5">
          {missing.map((item) => {
            const known = SETUP_ITEMS[item];
            return (
              <li key={item}>
                {known ? (
                  <Link to={known.to} className="underline underline-offset-4">
                    {t(known.text)}
                  </Link>
                ) : (
                  t("ai.setup.other")
                )}
              </li>
            );
          })}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

/**
 * What needs an administrator's attention, the serious ones first. `missing` are the
 * settings without which every request is refused; they are named instead of only counted,
 * and without any dollar rate there is no earlier one in use to warn about.
 */
export function AiAlerts({ alerts, missing }: { alerts: AiAlert[]; missing: AiSetupItem[] }) {
  const { t } = useTranslation();
  const format = useFormat();

  const shown = alerts
    .filter((alert) => alert.kind !== AiAlertKind.SETUP_INCOMPLETE || missing.length === 0)
    .filter(
      (alert) => alert.kind !== AiAlertKind.RATE_NOT_SET_THIS_MONTH || !missing.includes(AiSetupItem.EXCHANGE_RATE),
    )
    // A kind this panel does not know yet still shows, with a general text.
    .map((alert) => ({ alert, ...(ALERTS[alert.kind] ?? { text: "ai.alerts.other" as const, serious: false }) }))
    .sort((a, b) => Number(b.serious ?? false) - Number(a.serious ?? false));

  return (
    <>
      <AiSetupMissing missing={missing} />
      {shown.map(({ alert, text, serious }) => (
        <Alert key={alert.kind} variant={serious ? "destructive" : "warning"}>
          {serious ? <CircleAlertIcon /> : <TriangleAlertIcon />}
          <AlertDescription>
            {t(text, { calls: format.number(alert.count) })}
            {alert.since && (
              <span className="block text-xs">{t("ai.alerts.since", { time: format.dateTime(alert.since) })}</span>
            )}
          </AlertDescription>
        </Alert>
      ))}
    </>
  );
}
