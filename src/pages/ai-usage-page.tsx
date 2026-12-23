import { useState } from "react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { DownloadIcon, LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { hasReason, toMessage, unlessUnsupported } from "@/api/errors";
import type {
  AiUsageGroup,
  AiUsageRecord,
  GetAiTurnResponse,
  GetAiUsageBreakdownResponse,
  ListAiUsageResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { fromCostStatus, openParts } from "@/lib/ai-cost";
import {
  DIMENSION_NAMES,
  fromTask,
  isFiltered,
  toDimension,
  toUsageFilter,
  type AiUsageSearch,
  type DimensionName,
} from "@/lib/ai-usage";
import { downloadFile } from "@/lib/download";
import { useFormat } from "@/lib/format";
import { PAGE_SIZE } from "@/lib/pagination";
import { uuidFromString, uuidToString } from "@/lib/uuid";
import { AiAmounts } from "@/components/ai-amounts";
import { CostStatus } from "@/components/ai-cost";
import { AiNotAvailable } from "@/components/ai-not-available";
import { AiTurnDialog } from "@/components/ai-turn-dialog";
import { AiUsageFilters } from "@/components/ai-usage-filters";
import { ListEmpty, ListFilters, ListPage } from "@/components/list-page";
import { ListPagination } from "@/components/list-pagination";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const usageRoute = getRouteApi("/app/ai/usage");

/** A long export takes the server longer than other calls. */
const EXPORT_TIMEOUT_MS = 120_000;

export interface AiUsageData {
  search: AiUsageSearch;
  page: number;
  /** Both are null while the server does not have them yet. */
  usage: ListAiUsageResponse | null;
  breakdown: GetAiUsageBreakdownResponse | null;
  /** The request whose detail is open (?turn=…); null when none is, or it was deleted. */
  turn: GetAiTurnResponse | null;
}

/** Data of /ai/usage (src/router.tsx): every use of AvalAI the filters match, newest first, and its totals. */
export async function loadAiUsage(search: AiUsageSearch): Promise<AiUsageData> {
  const page = search.page ?? 1;
  const filter = toUsageFilter(search);
  const turnId = search.turn && uuidFromString(search.turn);
  const [usage, breakdown, turn] = await Promise.all([
    unlessUnsupported(adminClient.listAiUsage({ filter, page, pageSize: PAGE_SIZE })),
    unlessUnsupported(adminClient.getAiUsageBreakdown({ filter, dimension: toDimension(search.by ?? "owner") })),
    turnId
      ? unlessUnsupported(adminClient.getAiTurn({ turnId })).catch((error: unknown) => {
          if (hasReason(error, "ai_turn_not_found")) return null;
          throw error;
        })
      : null,
  ]);
  return { search, page, usage, breakdown, turn };
}

export function AiUsagePage() {
  const { t } = useTranslation();
  const navigate = usageRoute.useNavigate();
  const { search, page, usage, breakdown, turn } = usageRoute.useLoaderData();
  const totals = usage?.totals;

  /** What a filter set by clicking a row is called, from the rows themselves. */
  function nameOf(dimension: DimensionName): string {
    const id = search[dimension] ?? "";
    const group =
      (search.by ?? "owner") === dimension && breakdown?.groups.find((item) => uuidToString(item.id) === id);
    if (group && group.label) return group.label;
    const record = usage?.items[0];
    const name = {
      owner: record?.ownerName,
      clinic: record?.clinicName,
      user: record?.userName,
      model: record?.modelId,
      device: undefined,
      subscription: undefined,
    }[dimension];
    return name || `${id.slice(0, 8)}…`;
  }

  return (
    <ListPage>
      <ListFilters
        title={t("ai.usage.title")}
        description={t("ai.usage.description")}
        action={usage && usage.totalCount > 0 && <ExportButton search={search} />}
      >
        <AiUsageFilters search={search} nameOf={nameOf} />
      </ListFilters>

      {!usage && <AiNotAvailable />}
      {usage && usage.totalCount === 0 && (
        <Card>
          <CardContent>
            <ListEmpty>{t(isFiltered(search) || search.from ? "ai.usage.noResults" : "ai.usage.empty")}</ListEmpty>
          </CardContent>
        </Card>
      )}
      {usage && usage.totalCount > 0 && (
        <>
          {totals && (
            <AiAmounts
              costRialsDec={totals.providerCostRialsDec}
              chargeRialsDec={totals.chargeRialsDec}
              marginRialsDec={totals.marginRialsDec}
              costUsdDec={totals.providerCostUsdDec}
              costSplit={totals.providerCostSplit}
              chargeSplit={totals.chargeSplit}
              estimated={openParts(totals.providerCostSplit).length > 0}
            />
          )}
          {breakdown && <Breakdown search={search} groups={breakdown.groups} />}
          <Card>
            <CardHeader>
              <CardTitle>{t("ai.usage.list.title")}</CardTitle>
              <CardDescription>{t("ai.usage.list.description")}</CardDescription>
            </CardHeader>
            <CardContent>
              <Records items={usage.items} search={search} />
            </CardContent>
            <CardFooter>
              <ListPagination page={page} total={usage.totalCount} shown={usage.items.length} />
            </CardFooter>
          </Card>
        </>
      )}

      {turn && (
        <AiTurnDialog
          turn={turn}
          onClose={() => void navigate({ search: (current) => ({ ...current, turn: undefined }) })}
        />
      )}
    </ListPage>
  );
}

/** Saves everything the filters match, not only this page. The file holds cost and profit: it is not for clinics. */
function ExportButton({ search }: { search: AiUsageSearch }) {
  const { t } = useTranslation();
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<Message | null>(null);

  async function save() {
    setWorking(true);
    setError(null);
    try {
      const file = await adminClient.exportAiUsage(
        { filter: toUsageFilter(search) },
        { timeoutMs: EXPORT_TIMEOUT_MS },
      );
      downloadFile(file.fileName, file.csv, "text/csv;charset=utf-8");
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="flex max-w-72 flex-col items-end gap-1">
      <Button variant="outline" size="sm" disabled={working} title={t("ai.usage.export.hint")} onClick={() => void save()}>
        {working ? (
          <LoaderCircleIcon className="animate-spin" data-icon="inline-start" />
        ) : (
          <DownloadIcon data-icon="inline-start" />
        )}
        {t("ai.usage.export.button")}
      </Button>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{translateMessage(error)}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/** The totals split by owner, clinic, user, …; a click on a name filters the page by it. */
function Breakdown({ search, groups }: { search: AiUsageSearch; groups: AiUsageGroup[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = usageRoute.useNavigate();
  const by = search.by ?? "owner";

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.usage.breakdown.title")}</CardTitle>
        <CardDescription>{t("ai.usage.breakdown.description")}</CardDescription>
        <CardAction className="flex items-center gap-2">
          <Label htmlFor="usage-by">{t("ai.usage.breakdown.by")}</Label>
          <Select
            value={by}
            onValueChange={(next) =>
              void navigate({
                search: (current) => ({ ...current, by: next === "owner" ? undefined : (next as AiUsageSearch["by"]) }),
              })
            }
          >
            <SelectTrigger id="usage-by" className="min-w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DIMENSION_NAMES.map((name) => (
                <SelectItem key={name} value={name}>
                  {t(`ai.dimension.${name}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardAction>
      </CardHeader>
      <CardContent className="max-h-96 overflow-y-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t(`ai.dimension.${by}`)}</TableHead>
              <TableHead>{t("ai.overview.use.turns")}</TableHead>
              <TableHead>{t("ai.amounts.cost")}</TableHead>
              <TableHead>{t("ai.usage.columns.charge")}</TableHead>
              <TableHead>{t("ai.amounts.profit")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {groups.map((group) => {
              const id = uuidToString(group.id);
              return (
                <TableRow key={id}>
                  <TableCell className="font-medium">
                    <Link
                      to="/ai/usage"
                      search={{ ...search, [by]: id, page: undefined }}
                      className="underline-offset-4 hover:underline"
                    >
                      <bdi>{group.label || `${id.slice(0, 8)}…`}</bdi>
                    </Link>
                  </TableCell>
                  <TableCell>{format.number(group.totals?.turns ?? 0)}</TableCell>
                  <TableCell>{format.rialsDecimal(group.totals?.providerCostRialsDec ?? "")}</TableCell>
                  <TableCell>{format.rialsDecimal(group.totals?.chargeRialsDec ?? "")}</TableCell>
                  <TableCell>{format.rialsDecimal(group.totals?.marginRialsDec ?? "")}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

function Records({ items, search }: { items: AiUsageRecord[]; search: AiUsageSearch }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("ai.usage.columns.time")}</TableHead>
          <TableHead>{t("ai.dimension.clinic")}</TableHead>
          {/* Before the rest, so that they are in view in a narrow window too. */}
          <TableHead>{t("ai.amounts.cost")}</TableHead>
          <TableHead>{t("ai.usage.columns.charge")}</TableHead>
          <TableHead>{t("ai.dimension.user")}</TableHead>
          <TableHead>{t("ai.usage.columns.taskAndModel")}</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((item) => {
          const status = fromCostStatus(item.costStatus);
          const task = fromTask(item.task);
          return (
            <TableRow key={uuidToString(item.id)}>
              <TableCell>{format.dateTime(item.createdAt)}</TableCell>
              <TableCell>
                <span className="font-medium">{item.clinicName || t("common.empty")}</span>
                <span className="block text-xs text-muted-foreground">{item.ownerName}</span>
              </TableCell>
              <TableCell>
                {format.rialsDecimal(item.providerCostRialsDec)}
                {status && <CostStatus status={status} className="flex text-xs text-muted-foreground" />}
              </TableCell>
              <TableCell>{format.rialsDecimal(item.chargeRialsDec)}</TableCell>
              <TableCell>{item.userName || t("common.empty")}</TableCell>
              <TableCell>
                {task ? t(`ai.task.${task}`) : t("common.empty")}
                {!item.succeeded && (
                  <Badge variant="destructive" className="ms-2">
                    {t("ai.turn.callFailed")}
                  </Badge>
                )}
                <span dir="ltr" className="block w-fit font-mono text-xs text-muted-foreground">
                  {item.modelId}
                </span>
              </TableCell>
              <TableCell className="text-end">
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/ai/usage" search={{ ...search, turn: uuidToString(item.turnId) }}>
                    {t("ai.usage.list.open")}
                  </Link>
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
