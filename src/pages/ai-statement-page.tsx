import { useState, type ReactNode } from "react";
import { getRouteApi, Link } from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  BanIcon,
  BanknoteIcon,
  CopyPlusIcon,
  FileCheckIcon,
  PlusIcon,
  PrinterIcon,
  SearchXIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { findAiOwnerPricing } from "@/api/ai";
import { adminClient } from "@/api/client";
import { hasReason, unlessUnsupported } from "@/api/errors";
import { AiStatementStatus } from "@/gen/dental/v1/ai_pb";
import type {
  AiLimits,
  AiOwner,
  AiPricingVersion,
  AiStatement,
  AiStatementGroup,
  AiStatementSummary,
  GetAiStatementResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { monthToString, recentMonths } from "@/lib/ai-month";
import { openLines } from "@/lib/ai-statement";
import { fromTask } from "@/lib/ai-usage";
import { useFormat } from "@/lib/format";
import { uuidFromString, uuidToString } from "@/lib/uuid";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { AiAdjustmentDialog, balanceClinics } from "@/components/ai-adjustment-dialog";
import { AiAmounts } from "@/components/ai-amounts";
import { AiNotAvailable } from "@/components/ai-not-available";
import { useTermsText } from "@/components/ai-pricing-terms";
import { StatementStatus, useAdjustmentLabel } from "@/components/ai-statement-status";
import { Detail } from "@/components/detail";
import { FinalizeAiStatementDialog } from "@/components/finalize-ai-statement-dialog";
import { ListEmpty, ListPage } from "@/components/list-page";
import { PayAiStatementDialog } from "@/components/pay-ai-statement-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const statementRoute = getRouteApi("/app/ai/statements/$statementId");

export interface AiStatementData {
  /** "unsupported" while the server does not have it yet; null when there is no such statement. */
  response: GetAiStatementResponse | "unsupported" | null;
  /** For the smallest amount that is asked for; null when not known. */
  limits: AiLimits | null;
  /** For the one-time trial credit; null when not known. */
  owner: AiOwner | null;
  /** The prices that can still be looked up: every general one, and the owner's own now. */
  prices: AiPricingVersion[];
}

/** Data of /ai/statements/$statementId (src/router.tsx). */
export async function loadAiStatement(statementId: string): Promise<AiStatementData> {
  const id = uuidFromString(statementId);
  if (!id) return { response: null, limits: null, owner: null, prices: [] };
  const [response, limits] = await Promise.all([
    unlessUnsupported(adminClient.getAiStatement({ id }))
      .then((found) => found ?? ("unsupported" as const))
      .catch((error: unknown) => {
        if (hasReason(error, "ai_statement_not_found")) return null;
        throw error;
      }),
    unlessUnsupported(adminClient.getAiLimits({})),
  ]);
  const summary = response && response !== "unsupported" ? response.statement?.summary : undefined;
  if (!summary?.ownerId.length) return { response, limits: limits?.limits ?? null, owner: null, prices: [] };
  const [owner, general, own] = await Promise.all([
    unlessUnsupported(adminClient.getAiOwner({ userId: summary.ownerId })).catch((error: unknown) => {
      // The account was deleted; its statements stay.
      if (hasReason(error, "user_not_found")) return null;
      throw error;
    }),
    unlessUnsupported(adminClient.getAiPricing({})),
    findAiOwnerPricing({ id: summary.ownerId, name: summary.ownerName }),
  ]);
  return {
    response,
    limits: limits?.limits ?? null,
    owner: owner?.owner ?? null,
    prices: [...(general?.history ?? []), ...(own?.version ? [own.version] : [])],
  };
}

/** One owner's statement of one month with every figure, for administrators only. Clinics get the clinic copy. */
export function AiStatementPage() {
  const { t } = useTranslation();
  const data = statementRoute.useLoaderData();
  const search = statementRoute.useSearch();
  const { response } = data;

  const back = (
    <Button variant="ghost" size="sm" asChild>
      <Link to="/ai/statements" search={search}>
        <ArrowLeftIcon className="rtl:rotate-180" data-icon="inline-start" />
        {t("ai.statement.back")}
      </Link>
    </Button>
  );

  if (response && response !== "unsupported" && response.statement?.summary) {
    return (
      <ListPage>
        <Statement
          statement={response.statement}
          summary={response.statement.summary}
          canFinalize={response.databaseRoleActive}
          limits={data.limits}
          owner={data.owner}
          prices={data.prices}
          back={back}
        />
      </ListPage>
    );
  }
  return (
    <ListPage>
      <div>{back}</div>
      {response === "unsupported" ? (
        <AiNotAvailable />
      ) : (
        <Alert>
          <SearchXIcon />
          <AlertDescription>{t("ai.statement.notFound")}</AlertDescription>
        </Alert>
      )}
    </ListPage>
  );
}

/** The dialog that is open, if any. */
type Action = "finalize" | "pay" | "void" | "replace" | "adjust" | null;

interface StatementProps {
  statement: AiStatement;
  summary: AiStatementSummary;
  /** Whether the server's database user is set up for closing statements. */
  canFinalize: boolean;
  limits: AiLimits | null;
  owner: AiOwner | null;
  prices: AiPricingVersion[];
  back: ReactNode;
}

function Statement({ statement, summary, canFinalize, limits, owner, prices, back }: StatementProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const search = statementRoute.useSearch();
  const [action, setAction] = useState<Action>(null);
  const close = (open: boolean) => !open && setAction(null);
  const { status } = summary;
  const month = summary.month && format.month(summary.month);
  const open = openLines(statement);
  const statementId = uuidToString(summary.id);
  const usageMonth = summary.month && monthToString(summary.month);
  // This month is left out of the address; months whose detail is gone have no link.
  const months = recentMonths().map(monthToString);
  const isOpen = status === AiStatementStatus.DRAFT || status === AiStatementStatus.PROVISIONAL;

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {t("ai.statement.title", { name: summary.ownerName, month: month ?? "" })}
            <StatementStatus status={status} />
          </CardTitle>
          <CardDescription>
            {summary.number
              ? t("ai.statement.numbered", { number: summary.number })
              : t("ai.statement.notNumbered")}
          </CardDescription>
          <CardAction>{back}</CardAction>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <div>
            <p className="text-xs text-muted-foreground">{t("ai.statement.totalDue")}</p>
            <p className="text-2xl font-semibold">{format.rials(summary.totalDueRials)}</p>
          </div>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label={t("ai.statement.charges")}>{format.rialsDecimal(statement.chargesRialsDec)}</Detail>
            {statement.carriedToNextRials > 0n && (
              <Detail label={t("ai.statement.carriedToNext")}>{format.rials(statement.carriedToNextRials)}</Detail>
            )}
            {statement.unusedCreditRials > 0n && (
              <Detail label={t("ai.statement.unusedCredit")}>{format.rials(statement.unusedCreditRials)}</Detail>
            )}
            {summary.finalizedAt && (
              <Detail label={t("ai.statement.finalizedAt")}>{format.dateTime(summary.finalizedAt)}</Detail>
            )}
            {summary.paidAt && <Detail label={t("ai.statement.paidAt")}>{format.date(summary.paidAt)}</Detail>}
            {statement.paymentReference && (
              <Detail label={t("ai.statement.pay.reference")} ltr>
                {statement.paymentReference}
              </Detail>
            )}
            {statement.voidReason && <Detail label={t("ai.statement.void.reason")}>{statement.voidReason}</Detail>}
            {statement.subscriptionIds.length > 0 && (
              <Detail label={t("ai.statement.subscriptions")}>
                <span className="flex flex-wrap gap-x-3">
                  {statement.subscriptionIds.map((id, index) => (
                    <Link
                      key={uuidToString(id)}
                      to="/subscriptions/$subscriptionId"
                      params={{ subscriptionId: uuidToString(id) }}
                      className="underline underline-offset-4"
                    >
                      {t("ai.statement.subscription", { index: format.number(index + 1) })}
                    </Link>
                  ))}
                </span>
              </Detail>
            )}
            {statement.replacesId.length > 0 && (
              <Detail label={t("ai.statement.replaces")}>
                <StatementLink id={statement.replacesId} />
              </Detail>
            )}
            {statement.replacedById.length > 0 && (
              <Detail label={t("ai.statement.replacedBy")}>
                <StatementLink id={statement.replacedById} />
              </Detail>
            )}
          </dl>
          <div className="flex flex-wrap items-center gap-2">
            {status === AiStatementStatus.PROVISIONAL && (
              <Button size="sm" disabled={!canFinalize} onClick={() => setAction("finalize")}>
                <FileCheckIcon data-icon="inline-start" />
                {t("ai.statement.finalize.button")}
              </Button>
            )}
            {status === AiStatementStatus.FINALIZED && summary.totalDueRials > 0n && (
              <Button size="sm" onClick={() => setAction("pay")}>
                <BanknoteIcon data-icon="inline-start" />
                {t("ai.statement.pay.button")}
              </Button>
            )}
            {status === AiStatementStatus.VOID && statement.replacedById.length === 0 && (
              <Button size="sm" onClick={() => setAction("replace")}>
                <CopyPlusIcon data-icon="inline-start" />
                {t("ai.statement.replace.button")}
              </Button>
            )}
            <Button size="sm" variant="outline" asChild>
              <Link to="/ai/statements/$statementId/copy" params={{ statementId }} search={search}>
                <PrinterIcon data-icon="inline-start" />
                {t("ai.statement.clinicCopy")}
              </Link>
            </Button>
            <Button size="sm" variant="outline" onClick={() => setAction("adjust")}>
              <PlusIcon data-icon="inline-start" />
              {t("ai.adjustment.button")}
            </Button>
            {status === AiStatementStatus.FINALIZED && (
              <Button size="sm" variant="destructive" onClick={() => setAction("void")}>
                <BanIcon data-icon="inline-start" />
                {t("ai.statement.void.button")}
              </Button>
            )}
          </div>
          {status === AiStatementStatus.DRAFT && (
            <p className="text-xs text-muted-foreground">{t("ai.statement.draftHint")}</p>
          )}
          {status === AiStatementStatus.PROVISIONAL && !canFinalize && (
            <p className="text-xs text-muted-foreground">{t("errors.aiDatabaseRoleRequired")}</p>
          )}
        </CardContent>
      </Card>

      {isOpen && open > 0 && (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription>{t("ai.statement.openLines", { lines: format.number(open) })}</AlertDescription>
        </Alert>
      )}
      {statement.finalizedWithEstimates && (
        <Alert variant="info">
          <AlertDescription>{t("ai.statement.withEstimates")}</AlertDescription>
        </Alert>
      )}

      <AiAmounts
        costRialsDec={statement.providerCostRialsDec}
        chargeRialsDec={statement.chargesRialsDec}
        marginRialsDec={statement.marginRialsDec}
        estimated={open + statement.estimatedLines > 0}
      >
        {usageMonth && months.includes(usageMonth) && (
          <Link
            to="/ai/usage"
            search={{ month: usageMonth === months[0] ? undefined : usageMonth, owner: uuidToString(summary.ownerId) }}
            className="text-xs underline underline-offset-4"
          >
            {t("ai.statement.usage")}
          </Link>
        )}
      </AiAmounts>

      <Groups statement={statement} />
      <Adjustments statement={statement} />

      <Card>
        <CardHeader>
          <CardTitle>{t("ai.statement.lines.title")}</CardTitle>
          <CardDescription>{t("ai.statement.lines.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
            <Detail label={t("ai.costStatus.exact")}>{format.number(statement.exactLines)}</Detail>
            <Detail label={t("ai.costStatus.estimated")}>{format.number(statement.estimatedLines)}</Detail>
            <Detail label={t("ai.costStatus.pending")}>{format.number(statement.pendingLines)}</Detail>
            <Detail label={t("ai.costStatus.failed")}>{format.number(statement.failedLines)}</Detail>
            <Detail label={t("ai.costStatus.held")}>{format.number(statement.heldLines)}</Detail>
            <Detail label={t("ai.statement.lines.prices")}>
              <PricesUsed versions={statement.pricingVersions} prices={prices} />
            </Detail>
          </dl>
        </CardContent>
      </Card>

      {action === "finalize" && (
        <FinalizeAiStatementDialog
          statement={statement}
          summary={summary}
          minimumRials={limits?.minStatementRials ?? 0n}
          onOpenChange={close}
        />
      )}
      {action === "pay" && <PayAiStatementDialog summary={summary} onOpenChange={close} />}
      {action === "void" && (
        <AiActionDialog
          title={t("ai.statement.void.title")}
          description={t("ai.statement.void.description")}
          submitLabel={t("ai.statement.void.button")}
          destructive
          onSubmit={(reason) => adminClient.voidAiStatement({ id: summary.id, reason })}
          onOpenChange={close}
        />
      )}
      {action === "replace" && (
        <AiActionDialog
          title={t("ai.statement.replace.title")}
          description={t("ai.statement.replace.description")}
          submitLabel={t("ai.statement.replace.button")}
          onSubmit={(reason) => adminClient.replaceAiStatement({ voidedId: summary.id, reason })}
          onOpenChange={close}
        />
      )}
      {action === "adjust" && (
        <AiAdjustmentDialog
          ownerId={summary.ownerId}
          ownerName={summary.ownerName}
          canGrantTrial={owner?.trialCreditGrantedRials === 0n}
          clinics={balanceClinics(owner)}
          onOpenChange={close}
        />
      )}
    </>
  );
}

/**
 * The prices the month was charged by, with their start. The server only sends their numbers;
 * one it does not list any more is an earlier price of the owner's own.
 */
function PricesUsed({ versions, prices }: { versions: number[]; prices: AiPricingVersion[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const termsText = useTermsText();
  if (versions.length === 0) return <>{t("common.empty")}</>;
  return (
    <ul className="flex flex-col gap-1">
      {versions.map((version) => {
        const price = prices.find((item) => item.version === version);
        return (
          <li key={version}>
            {price
              ? t("ai.statement.lines.price", {
                  terms: termsText(price.terms),
                  date: format.date(price.effectiveAt),
                })
              : t("ai.statement.lines.earlierOwnPrice")}
          </li>
        );
      })}
    </ul>
  );
}

function StatementLink({ id }: { id: Uint8Array }) {
  const { t } = useTranslation();
  const search = statementRoute.useSearch();
  return (
    <Link
      to="/ai/statements/$statementId"
      params={{ statementId: uuidToString(id) }}
      search={search}
      className="underline underline-offset-4"
    >
      {t("ai.statement.open")}
    </Link>
  );
}

const GROUPINGS = ["byClinic", "byUser", "byInstallation", "byModelTask"] as const;

/** The charges split by clinic, user, device, or model and kind of request. */
function Groups({ statement }: { statement: AiStatement }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [grouping, setGrouping] = useState<(typeof GROUPINGS)[number]>("byClinic");
  const groups: AiStatementGroup[] = statement[grouping];

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.statement.groups.title")}</CardTitle>
        <CardAction className="flex items-center gap-2">
          <Label htmlFor="statement-by">{t("ai.usage.breakdown.by")}</Label>
          <Select value={grouping} onValueChange={(next) => setGrouping(next as typeof grouping)}>
            <SelectTrigger id="statement-by" className="min-w-36">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {GROUPINGS.map((name) => (
                <SelectItem key={name} value={name}>
                  {t(`ai.statement.groups.${name}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </CardAction>
      </CardHeader>
      <CardContent>
        {groups.length === 0 ? (
          <ListEmpty>{t("ai.statement.groups.empty")}</ListEmpty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t(`ai.statement.groups.${grouping}`)}</TableHead>
                <TableHead>{t("ai.overview.use.calls")}</TableHead>
                <TableHead>{t("ai.amounts.cost")}</TableHead>
                <TableHead>{t("ai.usage.columns.charge")}</TableHead>
                <TableHead>{t("ai.amounts.profit")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {groups.map((group, index) => {
                const task = fromTask(group.task);
                return (
                  // Groups by model have no ID of their own: one model does several kinds of request.
                  <TableRow key={index}>
                    <TableCell className="font-medium">
                      <bdi>{group.label || t("common.empty")}</bdi>
                      {task && (
                        <span className="block text-xs font-normal text-muted-foreground">{t(`ai.task.${task}`)}</span>
                      )}
                    </TableCell>
                    <TableCell>{format.number(group.calls)}</TableCell>
                    <TableCell>{format.rialsDecimal(group.providerCostRialsDec)}</TableCell>
                    <TableCell>{format.rialsDecimal(group.chargeRialsDec)}</TableCell>
                    <TableCell>{format.rialsDecimal(group.marginRialsDec)}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function Adjustments({ statement }: { statement: AiStatement }) {
  const { t } = useTranslation();
  const format = useFormat();
  const labelOf = useAdjustmentLabel();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.adjustment.title")}</CardTitle>
        <CardDescription>{t("ai.adjustment.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {statement.adjustments.length === 0 ? (
          <ListEmpty>{t("ai.adjustment.empty")}</ListEmpty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("ai.adjustment.dialog.kind")}</TableHead>
                <TableHead>{t("ai.adjustment.dialog.balance")}</TableHead>
                <TableHead>{t("ai.adjustment.amount")}</TableHead>
                <TableHead>{t("ai.adjustment.createdAt")}</TableHead>
                <TableHead>{t("ai.reason.label")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {statement.adjustments.map((adjustment, index) => (
                // Corrections and the trial credit are sums of several entries and have no ID.
                <TableRow key={adjustment.id.length > 0 ? uuidToString(adjustment.id) : index}>
                  <TableCell className="font-medium">{labelOf(adjustment)}</TableCell>
                  <TableCell>
                    {/* Empty: the balance shared by all the owner's clinics. */}
                    {adjustment.clinicId.length > 0 ? adjustment.clinicName || t("common.empty") : t("ai.balance.shared")}
                  </TableCell>
                  <TableCell>{format.rials(adjustment.amountRials)}</TableCell>
                  <TableCell>{format.date(adjustment.createdAt)}</TableCell>
                  <TableCell className="max-w-80 truncate" title={adjustment.reason}>
                    {adjustment.reason || t("common.empty")}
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
