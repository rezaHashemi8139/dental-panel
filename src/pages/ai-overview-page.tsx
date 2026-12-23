import { getRouteApi, Link } from "@tanstack/react-router";
import { CircleCheckIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { unlessUnsupported } from "@/api/errors";
import type { AiLimits, AiOwnerTotal, AiUsageTotals, GetAiDashboardResponse } from "@/gen/dental/v1/admin_ai_pb";
import { fromCostStatus, openParts } from "@/lib/ai-cost";
import { parseMonth, selectedMonth, type BillingMonth } from "@/lib/ai-month";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { AiAlerts } from "@/components/ai-alerts";
import { AiAmounts } from "@/components/ai-amounts";
import { AmountSplit, CostStatus } from "@/components/ai-cost";
import { AiMonthSelect } from "@/components/ai-month-select";
import { AiNotAvailable } from "@/components/ai-not-available";
import { Detail } from "@/components/detail";
import { ListEmpty, ListFilters, ListPage } from "@/components/list-page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const overviewRoute = getRouteApi("/app/ai/overview");

/** ?month=1405-09 (a Persian billing month); none for this month. */
export interface AiOverviewSearch {
  month?: string;
}

export function parseAiOverviewSearch(search: Record<string, unknown>): AiOverviewSearch {
  return { month: parseMonth(search.month) };
}

export interface AiOverviewData {
  month: BillingMonth;
  /** Null while the server does not have it yet. */
  dashboard: GetAiDashboardResponse | null;
  limits: AiLimits | null;
}

/** Data of /ai/overview (src/router.tsx): one month's use, cost, charges and profit, and what needs attention. */
export async function loadAiOverview(search: AiOverviewSearch): Promise<AiOverviewData> {
  const month = selectedMonth(search.month);
  const [dashboard, limits] = await Promise.all([
    unlessUnsupported(adminClient.getAiDashboard({ month })),
    unlessUnsupported(adminClient.getAiLimits({})),
  ]);
  return { month, dashboard, limits: limits?.limits ?? null };
}

export function AiOverviewPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const { month, dashboard, limits } = overviewRoute.useLoaderData();
  const enabled = limits?.aiEnabled ?? dashboard?.aiEnabled;
  const totals = dashboard?.totals;

  return (
    <ListPage>
      <ListFilters
        title={
          <span className="flex flex-wrap items-center gap-2">
            {t("ai.overview.title")}
            {enabled !== undefined && (
              <Badge variant={enabled ? "default" : "destructive"}>
                {t(enabled ? "ai.on" : "ai.off")}
              </Badge>
            )}
          </span>
        }
        description={t("ai.overview.description")}
      >
        <AiMonthSelect month={month} />
      </ListFilters>

      <AiAlerts alerts={dashboard?.alerts ?? []} missing={limits?.missing ?? []} />

      {!dashboard ? (
        <AiNotAvailable />
      ) : !totals || totals.calls === 0 ? (
        <Card>
          <CardContent>
            <ListEmpty>{t("ai.overview.empty", { month: format.month(month) })}</ListEmpty>
          </CardContent>
        </Card>
      ) : (
        <>
          <AiAmounts
            costRialsDec={totals.providerCostRialsDec}
            chargeRialsDec={totals.chargeRialsDec}
            marginRialsDec={totals.marginRialsDec}
            costUsdDec={totals.providerCostUsdDec}
            costSplit={totals.providerCostSplit}
            chargeSplit={totals.chargeSplit}
            estimated={openParts(totals.providerCostSplit).length > 0}
          >
            <Link to="/ai/pricing" className="text-xs underline underline-offset-4">
              {t("ai.overview.changeProfit")}
            </Link>
          </AiAmounts>
          <CostStates dashboard={dashboard} totals={totals} />
          <OwnersCard
            title={t("ai.overview.topOwners.title")}
            description={t("ai.overview.topOwners.description")}
            empty={t("ai.overview.topOwners.empty")}
            owners={dashboard.topOwners}
          />
          <OwnersCard
            title={t("ai.overview.nearBudget.title")}
            description={t("ai.overview.nearBudget.description", {
              percent: format.percent(limits?.budgetWarningPercent ?? 80),
            })}
            empty={t("ai.overview.nearBudget.empty")}
            owners={dashboard.ownersNearBudget}
          />
        </>
      )}
    </ListPage>
  );
}

/** How much AI was used, and how much of its cost is known exactly. */
function CostStates({ dashboard, totals }: { dashboard: GetAiDashboardResponse; totals: AiUsageTotals }) {
  const { t } = useTranslation();
  const format = useFormat();
  const counts = dashboard.costStatuses.flatMap(({ status, calls }) => {
    const name = fromCostStatus(status);
    return name && calls > 0 ? [{ name, calls }] : [];
  });
  const allExact = totals.exactCalls === totals.calls;

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.overview.use.title")}</CardTitle>
        <CardDescription>{t("ai.overview.use.description")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label={t("ai.overview.use.turns")}>{format.number(totals.turns)}</Detail>
          <Detail label={t("ai.overview.use.calls")}>{format.number(totals.calls)}</Detail>
          <Detail label={t("ai.overview.use.exactShare")}>
            {/* Rounded down, so that 100% always means all of them. */}
            {format.percent(Math.floor((totals.exactCalls / totals.calls) * 100))}
          </Detail>
          {dashboard.oldestPendingAt && (
            <Detail label={t("ai.overview.use.oldestPending")}>{format.dateTime(dashboard.oldestPendingAt)}</Detail>
          )}
        </dl>
        {allExact ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <CircleCheckIcon className="size-4" aria-hidden />
            {t("ai.overview.use.allExact")}
          </p>
        ) : (
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {counts.map(({ name, calls }) => (
              <li key={name} className="flex items-center gap-1.5">
                <CostStatus status={name} className="text-muted-foreground" />
                <span className="font-medium">{format.number(calls)}</span>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function OwnersCard({
  title,
  description,
  empty,
  owners,
}: {
  title: string;
  description: string;
  empty: string;
  owners: AiOwnerTotal[];
}) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {owners.length === 0 ? (
          <ListEmpty>{empty}</ListEmpty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("ai.overview.owners.name")}</TableHead>
                <TableHead>{t("ai.overview.owners.charge")}</TableHead>
                <TableHead>{t("ai.overview.owners.budget")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {owners.map((owner) => (
                <TableRow key={uuidToString(owner.ownerId)}>
                  <TableCell className="font-medium">{owner.ownerName || t("common.empty")}</TableCell>
                  <TableCell>
                    <div className="flex w-fit flex-col gap-1">
                      <span>{format.rialsDecimal(owner.chargeRialsDec)}</span>
                      <AmountSplit split={owner.chargeSplit} />
                    </div>
                  </TableCell>
                  <TableCell>
                    {owner.budgetUsedPercent >= 100 ? (
                      <Badge variant="destructive">
                        {t("ai.overview.owners.budgetReached", { percent: format.percent(owner.budgetUsedPercent) })}
                      </Badge>
                    ) : (
                      format.percent(owner.budgetUsedPercent)
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
