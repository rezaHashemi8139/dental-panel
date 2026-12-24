import { useState } from "react";
import { getRouteApi, Link, useRouter } from "@tanstack/react-router";
import {
  CircleCheckIcon,
  CircleOffIcon,
  KeyRoundIcon,
  LoaderCircleIcon,
  PencilIcon,
  PlugZapIcon,
  PowerIcon,
  StarIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { listAllAiModels } from "@/api/ai";
import { adminClient } from "@/api/client";
import { toMessage, unlessUnsupported } from "@/api/errors";
import {
  AiProviderStatus,
  AiRouteMode,
  type AiModel,
  type AiProvider,
  type AiRoute,
  type GetAiRoutingResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { isUsable } from "@/lib/ai-models";
import { topicFilterWorks } from "@/lib/ai-topic-filter";
import { fromTask, type TaskName } from "@/lib/ai-usage";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { AiCatalogueRefresh } from "@/components/ai-catalogue-refresh";
import { AiNotAvailable } from "@/components/ai-not-available";
import { AiProviderDialog, type ProviderAction } from "@/components/ai-provider-dialog";
import { AiRouteDialog } from "@/components/ai-route-dialog";
import { Detail } from "@/components/detail";
import { ListFilters, ListPage } from "@/components/list-page";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const providersRoute = getRouteApi("/app/ai/providers");

export interface AiProvidersData {
  /** Each is null while the server does not have it yet. */
  providers: AiProvider[] | null;
  models: AiModel[] | null;
  routing: GetAiRoutingResponse | null;
  /** The switch of the whole gateway: while it is off, nothing may be asked of a company. */
  aiEnabled: boolean | null;
}

/** Data of /ai/providers (src/router.tsx). */
export async function loadAiProviders(): Promise<AiProvidersData> {
  const [providers, models, routing, limits] = await Promise.all([
    unlessUnsupported(adminClient.listAiProviders({})),
    listAllAiModels(),
    unlessUnsupported(adminClient.getAiRouting({})),
    unlessUnsupported(adminClient.getAiLimits({})),
  ]);
  return {
    providers: providers?.providers ?? null,
    models,
    routing,
    aiEnabled: limits?.limits?.aiEnabled ?? null,
  };
}

/** The AI companies requests go to, their list of models, and which model answers what. */
export function AiProvidersPage() {
  const { t } = useTranslation();
  const { providers, models, routing, aiEnabled } = providersRoute.useLoaderData();
  const [editing, setEditing] = useState<{ provider: AiProvider; action: ProviderAction } | null>(null);
  const switchedOff = aiEnabled === false;

  return (
    <ListPage>
      <ListFilters title={t("ai.providers.title")} description={t("ai.providers.description")} />
      {!providers ? (
        <AiNotAvailable />
      ) : (
        <>
          {switchedOff && (
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertDescription>
                <span>
                  {t("ai.providers.switchedOff")}{" "}
                  <Link to="/ai/limits" className="underline underline-offset-4">
                    {t("nav.ai.limits")}
                  </Link>
                </span>
              </AlertDescription>
            </Alert>
          )}
          {providers.map((provider) => (
            <ProviderCard
              key={provider.id}
              provider={provider}
              models={models?.filter((model) => model.providerId === provider.id) ?? []}
              switchedOff={switchedOff}
              onAction={(action) => setEditing({ provider, action })}
            />
          ))}
          {routing && models && <RoutingCard routing={routing} models={models} providers={providers} />}
          {editing && (
            <AiProviderDialog
              action={editing.action}
              provider={editing.provider}
              providers={providers}
              models={models}
              routing={routing}
              onOpenChange={(open) => !open && setEditing(null)}
            />
          )}
        </>
      )}
    </ListPage>
  );
}

type StatusName = "configured" | "missingCredentials" | "disabled" | "connectionError";
const STATUSES: Partial<Record<AiProviderStatus, { name: StatusName; icon: LucideIcon }>> = {
  [AiProviderStatus.CONFIGURED]: { name: "configured", icon: CircleCheckIcon },
  [AiProviderStatus.MISSING_CREDENTIALS]: { name: "missingCredentials", icon: KeyRoundIcon },
  [AiProviderStatus.DISABLED]: { name: "disabled", icon: CircleOffIcon },
  [AiProviderStatus.CONNECTION_ERROR]: { name: "connectionError", icon: TriangleAlertIcon },
};
const BADGES = {
  configured: "default",
  missingCredentials: "destructive",
  disabled: "outline",
  connectionError: "destructive",
} as const satisfies Record<StatusName, string>;

interface ProviderCardProps {
  provider: AiProvider;
  models: AiModel[];
  switchedOff: boolean;
  onAction: (action: ProviderAction) => void;
}

/** One company. Its key lives on the server only: the panel says whether there is one, never more. */
function ProviderCard({ provider, models, switchedOff, onAction }: ProviderCardProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<Message | null>(null);
  const status = STATUSES[provider.status];
  const StatusIcon = status?.icon;
  const { keyConfigured } = provider;

  async function check() {
    setChecking(true);
    setError(null);
    try {
      await adminClient.checkAiProvider({ id: provider.id });
      await router.invalidate({ sync: true });
    } catch (e) {
      setError(toMessage(e));
    }
    setChecking(false);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          <bdi>{provider.name}</bdi>
          {status && StatusIcon && (
            <Badge variant={BADGES[status.name]}>
              <StatusIcon data-icon="inline-start" />
              {t(`ai.providers.status.${status.name}`)}
            </Badge>
          )}
        </CardTitle>
        <CardAction className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={!keyConfigured || switchedOff || checking}
            onClick={() => void check()}
          >
            {checking ? (
              <LoaderCircleIcon className="animate-spin" data-icon="inline-start" />
            ) : (
              <PlugZapIcon data-icon="inline-start" />
            )}
            {t("ai.providers.check")}
          </Button>
          {!provider.isDefault && (
            <Button size="sm" variant="outline" disabled={!keyConfigured} onClick={() => onAction("makeDefault")}>
              <StarIcon data-icon="inline-start" />
              {t("ai.providers.makeDefault.button")}
            </Button>
          )}
          <Button
            size="sm"
            variant={provider.enabled ? "destructive" : "default"}
            // Without a key it cannot be switched on, but always off.
            disabled={!keyConfigured && !provider.enabled}
            onClick={() => onAction(provider.enabled ? "disable" : "enable")}
          >
            <PowerIcon data-icon="inline-start" />
            {t(provider.enabled ? "ai.turnOff" : "ai.turnOn")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{translateMessage(error)}</AlertDescription>
          </Alert>
        )}
        {!keyConfigured && (
          <Alert variant="warning">
            <KeyRoundIcon />
            <AlertDescription>{t("ai.providers.noKey")}</AlertDescription>
          </Alert>
        )}
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label={t("ai.providers.key")}>
            {t(keyConfigured ? "ai.providers.keyConfigured" : "ai.providers.keyMissing")}
          </Detail>
          <Detail label={t("ai.providers.enabled")}>{t(provider.enabled ? "ai.on" : "ai.off")}</Detail>
          <Detail label={t("ai.providers.default")}>{t(provider.isDefault ? "ai.yes" : "ai.no")}</Detail>
          <Detail label={t("ai.providers.checkedAt")}>
            {provider.checkedAt ? format.dateTime(provider.checkedAt) : t("ai.providers.neverChecked")}
          </Detail>
        </dl>
        <div className="flex flex-col gap-3 border-t pt-4">
          <p className="text-sm">
            {models.length === 0
              ? t("ai.catalogue.empty")
              : t("ai.catalogue.count", {
                  total: format.number(models.length),
                  enabled: format.number(models.filter((model) => model.enabled).length),
                })}{" "}
            {models.length > 0 && (
              <Link to="/ai/models" className="underline underline-offset-4">
                {t("nav.ai.models")}
              </Link>
            )}
          </p>
          <AiCatalogueRefresh provider={provider} disabled={!keyConfigured || switchedOff} />
        </div>
      </CardContent>
    </Card>
  );
}

interface RoutingCardProps {
  routing: GetAiRoutingResponse;
  models: AiModel[];
  providers: AiProvider[];
}

/** For each kind of request: how its model is chosen, and which one would answer now. */
function RoutingCard({ routing, models, providers }: RoutingCardProps) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<{ task: TaskName; route: AiRoute; decisionEnabled: boolean } | null>(null);
  const anyUsable = providers.some(isUsable);

  function modelName(id: Uint8Array) {
    const model = id.length > 0 && models.find((item) => uuidToString(item.id) === uuidToString(id));
    return model ? <bdi className="font-mono text-xs">{model.modelId}</bdi> : t("common.empty");
  }

  /** What the row says instead of a model that would answer now. */
  function nobody(task: TaskName) {
    if (task === "decision") return t("ai.routing.rulesOnly");
    return t(anyUsable ? "ai.routing.nobody" : "ai.routing.noProvider");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.routing.title")}</CardTitle>
        <CardDescription>{t("ai.routing.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("ai.usage.filters.task")}</TableHead>
              <TableHead>{t("ai.routing.now")}</TableHead>
              <TableHead>{t("ai.routing.mode")}</TableHead>
              <TableHead>{t("ai.routing.fallback")}</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {routing.routes.map((route) => {
              const task = fromTask(route.task);
              if (!task) return null;
              const isDecision = task === "decision";
              const fixed = route.mode === AiRouteMode.FIXED;
              const answers = isDecision ? topicFilterWorks(routing, route) : route.effectiveModelId.length > 0;
              return (
                <TableRow key={task}>
                  <TableCell className="font-medium">{t(`ai.task.${task}`)}</TableCell>
                  <TableCell>
                    {answers ? (
                      modelName(route.effectiveModelId)
                    ) : (
                      <span className={isDecision ? "text-muted-foreground" : "text-destructive"}>{nobody(task)}</span>
                    )}
                    {route.warning && (!isDecision || routing.decisionEngineEnabled) && (
                      <span className="mt-1 flex items-center gap-1 text-xs text-destructive">
                        <TriangleAlertIcon className="size-3.5 shrink-0" aria-hidden />
                        {t(
                          route.warning === "ai_model_not_listed" && !isDecision
                            ? "ai.routing.warning.notListed"
                            : "ai.routing.warning.notEligible",
                        )}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>
                    {isDecision ? (
                      t(routing.decisionEngineEnabled ? "ai.on" : "ai.off")
                    ) : fixed ? (
                      <>
                        {t("ai.routing.fixed")}: {modelName(route.fixedModelId)}
                      </>
                    ) : (
                      t("ai.routing.automatic")
                    )}
                  </TableCell>
                  <TableCell>{modelName(route.fallbackModelId)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditing({ task, route, decisionEnabled: routing.decisionEngineEnabled })}
                      >
                        <PencilIcon data-icon="inline-start" />
                        {t("settings.edit")}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
      {editing && (
        <AiRouteDialog
          task={editing.task}
          route={editing.route}
          decisionEnabled={editing.decisionEnabled}
          models={models}
          providers={providers}
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
    </Card>
  );
}
