import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { PencilIcon, PowerIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { timestampDate } from "@bufbuild/protobuf/wkt";
import { adminClient } from "@/api/client";
import { unlessUnsupported } from "@/api/errors";
import {
  AiSetupItem,
  AiSwitchActor,
  type AiLimits,
  type AiSpendCheck,
  type ListAiExchangeRatesResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { LIMIT_GROUPS, LIMITS, limitValue, type LimitGroup, type LimitName } from "@/lib/ai-limits";
import { currentMonth, persianDate } from "@/lib/ai-month";
import { useFormat } from "@/lib/format";
import { AiSetupMissing } from "@/components/ai-alerts";
import { AiExchangeRateDialog } from "@/components/ai-exchange-rate-dialog";
import { AiLimitsDialog } from "@/components/ai-limits-dialog";
import { AiNotAvailable } from "@/components/ai-not-available";
import { AiSwitchDialog } from "@/components/ai-switch-dialog";
import { Detail } from "@/components/detail";
import { ListFilters, ListPage } from "@/components/list-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const limitsRoute = getRouteApi("/app/ai/limits");

/** The dollar rate is set once a month, so this is a year of them. */
const RATES_SHOWN = 12;

export interface AiLimitsData {
  /** Each is null while the server does not have it yet. */
  limits: AiLimits | null;
  rates: ListAiExchangeRatesResponse | null;
  /** The check that switched AI off by itself, if one did. */
  lastTrip?: AiSpendCheck;
}

/** Data of /ai/limits (src/router.tsx). */
export async function loadAiLimits(): Promise<AiLimitsData> {
  const [limits, rates, check] = await Promise.all([
    unlessUnsupported(adminClient.getAiLimits({})),
    unlessUnsupported(adminClient.listAiExchangeRates({ page: 1, pageSize: RATES_SHOWN })),
    unlessUnsupported(adminClient.getAiSpendCheck({})),
  ]);
  return { limits: limits?.limits ?? null, rates, lastTrip: check?.lastTrip };
}

/** The dialog that is open, if any. */
type Editing = LimitGroup | "switch" | "exchangeRate" | null;

/** The switch of the whole AI gateway, the dollar rate, and every limit. */
export function AiLimitsPage() {
  const { t } = useTranslation();
  const { limits, rates, lastTrip } = limitsRoute.useLoaderData();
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
          {(["budget", "dailyCap", "spend", "statements", "rate", "turn"] as const).map((group) => (
            <LimitsCard key={group} group={group} limits={limits} onEdit={() => setEditing(group)} />
          ))}

          {editing === "switch" ? (
            <AiSwitchDialog limits={limits} lastTrip={lastTrip} onOpenChange={close} />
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

/** The dollar rate that costs are estimated with until AvalAI's own arrives, and its history. */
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
              {t("ai.limits.exchangeRate.old", { month: format.month(month) })}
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
                    <TableCell>{rate.setByName || t("common.empty")}</TableCell>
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
