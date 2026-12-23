import { useState, type ComponentProps } from "react";
import type { ParseKeys } from "i18next";
import { ScanSearchIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import {
  AiAlertKind,
  AiSpendCheckOutcome,
  AiSwitchActor,
  AiTripReason,
  type AiLimits,
  type AiSpendCheck,
  type GetAiSpendCheckResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { useAiAlertText } from "@/components/ai-alerts";
import { AiNotAvailable } from "@/components/ai-not-available";
import { Detail } from "@/components/detail";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * The server answers when the check is over: mostly within seconds, but it may ask AvalAI for up
 * to 15 minutes when there is much to compare. A call that is given up earlier stores nothing.
 */
const CHECK_TIMEOUT_MS = 17 * 60_000;

const OUTCOMES: Partial<
  Record<AiSpendCheckOutcome, { text: ParseKeys; variant: ComponentProps<typeof Badge>["variant"] }>
> = {
  [AiSpendCheckOutcome.OK]: { text: "ai.spendCheck.outcome.ok", variant: "default" },
  [AiSpendCheckOutcome.ALERT]: { text: "ai.spendCheck.outcome.alert", variant: "destructive" },
  [AiSpendCheckOutcome.TRIPPED]: { text: "ai.spendCheck.outcome.tripped", variant: "destructive" },
  [AiSpendCheckOutcome.FAILED]: { text: "ai.spendCheck.outcome.failed", variant: "outline" },
};

/** Why a check has no result (`error_category`). */
const FAILURES: Record<string, ParseKeys> = {
  refused: "ai.spendCheck.failure.refused",
  rate_limited: "ai.spendCheck.failure.rateLimited",
};

interface AiSpendCheckCardProps {
  /** Null while the server does not have it yet. */
  check: GetAiSpendCheckResponse | null;
  /** The newest checks that found something, the newest first; null when they could not be loaded. */
  found: AiSpendCheck[] | null;
  limits: AiLimits;
}

/** Whether AvalAI's account lost only the money that the server knows about, and a check on demand. */
export function AiSpendCheckCard({ check, found, limits }: AiSpendCheckCardProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const [asking, setAsking] = useState(false);
  const latest = check?.latest;

  return (
    // The alerts on the overview lead here.
    <Card id="spend-check">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("ai.spendCheck.title")}
          {latest && <Outcome check={latest} />}
        </CardTitle>
        <CardDescription>{t("ai.spendCheck.description")}</CardDescription>
        {check && (
          <CardAction>
            <Button size="sm" variant="outline" disabled={!limits.aiEnabled} onClick={() => setAsking(true)}>
              <ScanSearchIcon data-icon="inline-start" />
              {t("ai.spendCheck.run")}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!check ? (
          <AiNotAvailable />
        ) : (
          <>
            {latest ? <LatestCheck check={latest} /> : <p className="text-sm">{t("ai.spendCheck.never")}</p>}
            <p className="text-xs text-muted-foreground">
              {check.nextRunAt
                ? t("ai.spendCheck.next", { time: format.dateTime(check.nextRunAt) })
                : t("ai.spendCheck.notScheduled")}
            </p>
            {!found ? (
              <Alert variant="warning">
                <TriangleAlertIcon />
                <AlertDescription>{t("ai.spendCheck.foundMissing")}</AlertDescription>
              </Alert>
            ) : (
              found.length > 0 && <FoundChecks checks={found} />
            )}
          </>
        )}
      </CardContent>
      {asking && (
        <AiActionDialog
          title={t("ai.spendCheck.dialog.title")}
          description={t("ai.spendCheck.dialog.description")}
          submitLabel={t("ai.spendCheck.run")}
          busyLabel={t("ai.spendCheck.dialog.running")}
          onSubmit={(reason) => adminClient.runAiSpendCheck({ reason }, { timeoutMs: CHECK_TIMEOUT_MS })}
          onOpenChange={setAsking}
        />
      )}
    </Card>
  );
}

function Outcome({ check }: { check: AiSpendCheck }) {
  const { t } = useTranslation();
  const outcome = OUTCOMES[check.outcome];
  return <Badge variant={outcome?.variant ?? "outline"}>{outcome ? t(outcome.text) : t("common.empty")}</Badge>;
}

/** Why a check switched AI off. */
export function AiTripReasonText({ trip }: { trip: AiSpendCheck }) {
  const { t } = useTranslation();
  const format = useFormat();
  switch (trip.tripReason) {
    case AiTripReason.UNEXPLAINED:
      return t("ai.spendCheck.trip.unexplained", { amount: format.rialsDecimal(trip.unexplainedRialsDec) });
    case AiTripReason.UNEXPLAINED_24H:
      return t("ai.spendCheck.trip.unexplainedInDay", { amount: format.rialsDecimal(trip.unexplained24hRialsDec) });
    case AiTripReason.CHECKS_BLOCKED:
      return t("ai.spendCheck.trip.blocked");
    default:
      return null;
  }
}

function LatestCheck({ check }: { check: AiSpendCheck }) {
  const { t } = useTranslation();
  const format = useFormat();
  const alertText = useAiAlertText();
  const failed = check.errorCategory !== "";
  const toppedUp = check.balanceDropRialsDec.startsWith("-");
  const tripped = check.outcome === AiSpendCheckOutcome.TRIPPED;
  const alerts = check.alerts.filter((kind) => kind !== AiAlertKind.KILL_SWITCH_TRIPPED);

  return (
    <>
      {(failed || tripped || alerts.length > 0) && (
        <Alert variant={failed && !tripped ? "warning" : "destructive"}>
          <TriangleAlertIcon />
          <AlertDescription>
            {tripped && (
              <p>
                <AiTripReasonText trip={check} />
              </p>
            )}
            {failed && <p>{t(FAILURES[check.errorCategory] ?? "ai.spendCheck.failure.unavailable")}</p>}
            {alerts.map((kind) => (
              <p key={kind}>{alertText(kind, check.foreignTransactions)}</p>
            ))}
          </AlertDescription>
        </Alert>
      )}
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Detail label={t("ai.spendCheck.checkedAt")}>
          {format.dateTime(check.checkedAt)}
          <span className="block text-xs font-normal text-muted-foreground">
            {t(check.runBy === AiSwitchActor.ADMIN ? "ai.spendCheck.byAdmin" : "ai.spendCheck.bySystem")}
          </span>
        </Detail>
        {/* Without an answer there is nothing to compare. */}
        {!failed && (
          <>
            <Detail label={t("ai.spendCheck.balance")}>{format.rialsDecimal(check.balanceRialsDec)}</Detail>
            <Detail label={t(toppedUp ? "ai.spendCheck.rise" : "ai.spendCheck.drop")}>
              {format.rialsDecimal(check.balanceDropRialsDec.replace("-", ""))}
            </Detail>
            <Detail label={t("ai.spendCheck.recorded")}>{format.rialsDecimal(check.recordedCostRialsDec)}</Detail>
            <Detail label={t("ai.spendCheck.unexplained")}>{format.rialsDecimal(check.unexplainedRialsDec)}</Detail>
            <Detail label={t("ai.spendCheck.unexplainedInDay")}>
              {format.rialsDecimal(check.unexplained24hRialsDec)}
            </Detail>
          </>
        )}
      </dl>
    </>
  );
}

function FoundChecks({ checks }: { checks: AiSpendCheck[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{t("ai.spendCheck.found")}</h3>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("ai.spendCheck.checkedAt")}</TableHead>
            <TableHead>{t("ai.spendCheck.result")}</TableHead>
            <TableHead>{t("ai.spendCheck.unexplained")}</TableHead>
            <TableHead>{t("ai.spendCheck.foreign")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {checks.map((check) => (
            <TableRow key={uuidToString(check.id)}>
              <TableCell>{format.dateTime(check.checkedAt)}</TableCell>
              <TableCell>
                <Outcome check={check} />
              </TableCell>
              <TableCell>{format.rialsDecimal(check.unexplainedRialsDec)}</TableCell>
              <TableCell>{format.number(check.foreignTransactions)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
