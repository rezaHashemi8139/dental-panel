import { Fragment, useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { PencilIcon, PowerIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { timestampDate } from "@bufbuild/protobuf/wkt";
import { adminClient } from "@/api/client";
import { unlessUnsupported } from "@/api/errors";
import {
  AiSetupItem,
  AiSpendCheckOutcome,
  AiSwitchActor,
  type AiLimits,
  type AiSpendCheck,
  type GetAiSpendCheckResponse,
  type ListAiExchangeRatesResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { isLimitOff, LIMIT_GROUPS, LIMITS, limitValue, type LimitGroup, type LimitName } from "@/lib/ai-limits";
import { currentMonth, persianDate } from "@/lib/ai-month";
import { isNonZero } from "@/lib/decimal";
import { useFormat } from "@/lib/format";
import { AiSetupMissing } from "@/components/ai-alerts";
import { AiExchangeRateDialog } from "@/components/ai-exchange-rate-dialog";
import { AiLimitsDialog } from "@/components/ai-limits-dialog";
import { AiNotAvailable } from "@/components/ai-not-available";
import { AiSpendCheckCard } from "@/components/ai-spend-check-card";
import { AiSwitchDialog } from "@/components/ai-switch-dialog";
import { Detail } from "@/components/detail";
import { ListFilters, ListPage } from "@/components/list-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const limitsRoute = getRouteApi("/app/ai/limits");

/** Of the dollar rates; the server adds one whenever AvalAI changes it. */
const RATES_SHOWN = 12;

/** Of the spend checks with a finding of their own; more are asked for, because most alerts only repeat an older one. */
const CHECKS_SHOWN = 10;
const CHECKS_ASKED = 100;

export interface AiLimitsData {
  /** Each is null while the server does not have it yet. */
  limits: AiLimits | null;
  rates: ListAiExchangeRatesResponse | null;
  check: GetAiSpendCheckResponse | null;
  /** The newest spend checks that found something; null when they could not be loaded. */
  found: AiSpendCheck[] | null;
}

/** Data of /ai/limits (src/router.tsx). */
export async function loadAiLimits(): Promise<AiLimitsData> {
  const [limits, rates, check, found] = await Promise.all([
    unlessUnsupported(adminClient.getAiLimits({})),
    unlessUnsupported(adminClient.listAiExchangeRates({ page: 1, pageSize: RATES_SHOWN })),
    unlessUnsupported(adminClient.getAiSpendCheck({})),
    findSpendChecks(),
  ]);
  return { limits: limits?.limits ?? null, rates, check, found };
}

/**
 * The newest checks that found missing money or somebody else's use themselves. After a finding,
 * the server repeats its alert in every check for a day; those would push out the one that found it.
 */
async function findSpendChecks(): Promise<AiSpendCheck[] | null> {
  const answers = await Promise.all(
    [AiSpendCheckOutcome.ALERT, AiSpendCheckOutcome.TRIPPED].map((outcome) =>
      unlessUnsupported(adminClient.listAiSpendChecks({ outcome, page: 1, pageSize: CHECKS_ASKED })),
    ),
    // The page holds the switch for everybody, so it opens without them. The card says that they are missing.
  ).catch(() => null);
  if (!answers) return null;
  return answers
    .flatMap((answer) => answer?.checks ?? [])
    .filter(
      (check) =>
        check.outcome === AiSpendCheckOutcome.TRIPPED ||
        check.foreignTransactions > 0 ||
        isNonZero(check.unexplainedRialsDec),
    )
    .sort((a, b) => Number((b.checkedAt?.seconds ?? 0n) - (a.checkedAt?.seconds ?? 0n)))
    .slice(0, CHECKS_SHOWN);
}

/** The dialog that is open, if any. */
type Editing = LimitGroup | "switch" | "exchangeRate" | null;

/** The switch of the whole AI gateway, the dollar rate, and every limit. */
export function AiLimitsPage() {
  const { t } = useTranslation();
  const { limits, rates, check, found } = limitsRoute.useLoaderData();
  const [editing, setEditing] = useState<Editing>(null);
  const close = (open: boolean) => !open && setEditing(null);

  return (
    <ListPage>
      <ListFilters title={t("ai.limits.title")} description={t("ai.limits.description")} />
      {!limits ? (
        <AiNotAvailable />
      ) : (
        <>
          <AiSetupMissing missing={limits.missing} />
          <SwitchCard limits={limits} onEdit={() => setEditing("switch")} />
          <ExchangeRateCard
            limits={limits}
            rates={rates}
            onSet={() => setEditing("exchangeRate")}
            onEditBand={() => setEditing("rateBand")}
          />
          {(["dailyCap", "spend", "statements", "rate", "turn"] as const).map((group) => (
            <Fragment key={group}>
              <LimitsCard group={group} limits={limits} onEdit={() => setEditing(group)} />
              {group === "spend" && <AiSpendCheckCard check={check} found={found} limits={limits} />}
            </Fragment>
          ))}

          {editing === "switch" ? (
            <AiSwitchDialog limits={limits} lastTrip={check?.lastTrip} onOpenChange={close} />
          ) : editing === "exchangeRate" ? (
            <AiExchangeRateDialog
              current={rates?.rates[0]}
              bandPercent={limits.providerRateBandPercent}
              onOpenChange={close}
            />
          ) : (
            editing && <AiLimitsDialog group={editing} limits={limits} onOpenChange={close} />
          )}
        </>
      )}
    </ListPage>
  );
}

/** The kill switch: one click and a reason stop AI for everybody. */
function SwitchCard({ limits, onEdit }: { limits: AiLimits; onEdit: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const bySystem = limits.aiSwitchedBy === AiSwitchActor.SYSTEM;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("ai.limits.switch.title")}
          <Badge variant={limits.aiEnabled ? "default" : "destructive"}>
            {t(limits.aiEnabled ? "ai.on" : "ai.off")}
          </Badge>
        </CardTitle>
        <CardDescription>{t("ai.limits.switch.description")}</CardDescription>
        <CardAction>
          <Button size="sm" variant={limits.aiEnabled ? "destructive" : "default"} onClick={onEdit}>
            <PowerIcon data-icon="inline-start" />
            {t(limits.aiEnabled ? "ai.turnOff" : "ai.turnOn")}
          </Button>
        </CardAction>
      </CardHeader>
      {(limits.aiSwitchedAt || (!limits.aiEnabled && bySystem)) && (
        <CardContent className="flex flex-col gap-4">
          {!limits.aiEnabled && bySystem && (
            <Alert variant="destructive">
              <TriangleAlertIcon />
              <AlertDescription>{t("ai.alerts.killSwitchTripped")}</AlertDescription>
            </Alert>
          )}
          {limits.aiSwitchedAt && (
            <p className="text-xs text-muted-foreground">
              {t(bySystem ? "ai.limits.switch.changedBySystem" : "ai.limits.switch.changedByAdmin", {
                time: format.dateTime(limits.aiSwitchedAt),
              })}
            </p>
          )}
        </CardContent>
      )}
    </Card>
  );
}

interface ExchangeRateCardProps {
  limits: AiLimits;
  rates: ListAiExchangeRatesResponse | null;
  onSet: () => void;
  onEditBand: () => void;
}

/** The dollar rate of the AvalAI account, which the server reads by itself, and its history. It can still be set by hand. */
function ExchangeRateCard({ limits, rates, onSet, onEditBand }: ExchangeRateCardProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const month = currentMonth();
  const current = rates?.rates[0];
  const monthStart = persianDate(month.year, month.month, 1);
  const old = !!current?.validFrom && !!monthStart && timestampDate(current.validFrom) < monthStart;
  const missing = limits.missing.includes(AiSetupItem.EXCHANGE_RATE);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.limits.exchangeRate.title")}</CardTitle>
        <CardDescription>{t("ai.limits.exchangeRate.description")}</CardDescription>
        <CardAction>
          <Button size="sm" variant={missing || old ? "default" : "outline"} onClick={onSet}>
            <PencilIcon data-icon="inline-start" />
            {t("ai.limits.exchangeRate.set")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {old && (
          <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertDescription>
              {t("ai.limits.exchangeRate.old")}
            </AlertDescription>
          </Alert>
        )}
        {current ? (
          <p className="text-2xl font-semibold">
            {t("ai.limits.exchangeRate.oneDollar", { amount: format.rialsDecimal(current.usdToRialDec) })}
          </p>
        ) : (
          <p className="text-sm">{t(missing ? "ai.limits.notSet" : "ai.limits.exchangeRate.isSet")}</p>
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {t("ai.limits.rateBand.value", { percent: format.percent(limits.providerRateBandPercent) })}
          <Button size="sm" variant="ghost" onClick={onEditBand}>
            <PencilIcon data-icon="inline-start" />
            {t("settings.edit")}
          </Button>
        </div>
        {!rates ? (
          <p className="text-xs text-muted-foreground">{t("ai.limits.exchangeRate.noHistory")}</p>
        ) : (
          rates.rates.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("ai.turn.rate")}</TableHead>
                  <TableHead>{t("ai.pricing.columns.effectiveAt")}</TableHead>
                  <TableHead>{t("ai.pricing.columns.createdBy")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rates.rates.map((rate, index) => (
                  <TableRow key={index}>
                    <TableCell className="font-medium">{format.rialsDecimal(rate.usdToRialDec)}</TableCell>
                    <TableCell>{format.dateTime(rate.validFrom)}</TableCell>
                    <TableCell>
                      {rate.fromProvider
                        ? t("ai.exchangeRate.fromProvider")
                        : t("ai.exchangeRate.fromAdmin", { name: rate.setByName || t("common.empty") })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )
        )}
      </CardContent>
    </Card>
  );
}

function LimitsCard({ group, limits, onEdit }: { group: LimitGroup; limits: AiLimits; onEdit: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const names: readonly LimitName[] = LIMIT_GROUPS[group];

  function text(name: LimitName) {
    if (isLimitOff(limits, name)) return t("ai.limits.off");
    const value = limitValue(limits, name);
    if (value === undefined) return <span className="text-destructive">{t("ai.limits.notSet")}</span>;
    if (name === "minStatementRials" && value === 0n) return t("ai.limits.noMinimum");
    switch (LIMITS[name].unit) {
      case "rials":
        return format.rials(value);
      case "percent":
        return format.percent(Number(value));
      case "days":
        return format.days(Number(value));
      case "minutes":
        return t("ai.limits.minutes", { minutes: format.number(value) });
      case "seconds":
        return t("ai.limits.seconds", { seconds: format.number(value) });
      default:
        return format.number(value);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t(`ai.limits.${group}.title`)}</CardTitle>
        <CardDescription>{t(`ai.limits.${group}.description`)}</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={onEdit}>
            <PencilIcon data-icon="inline-start" />
            {t("settings.edit")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {names.map((name) => (
            <Detail key={name} label={t(`ai.limits.fields.${name}`)}>
              {text(name)}
            </Detail>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
