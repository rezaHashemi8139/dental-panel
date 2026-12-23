import { useState } from "react";
import { getRouteApi, Link, useNavigate } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { listAllAiModels } from "@/api/ai";
import { adminClient } from "@/api/client";
import { unlessUnsupported } from "@/api/errors";
import {
  AiModelFilter,
  type AiModel,
  type AiProvider,
  type GetAiRoutingResponse,
  type ListAiModelsResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import {
  CAPABILITY_NAMES,
  isUsable,
  MODEL_STATES,
  support,
  toCapability,
  toModelFilter,
  type AiModelsSearch,
} from "@/lib/ai-models";
import { useFormat } from "@/lib/format";
import { PAGE_SIZE } from "@/lib/pagination";
import { uuidToString } from "@/lib/uuid";
import { AiCatalogueRefresh } from "@/components/ai-catalogue-refresh";
import { AiModelDialog } from "@/components/ai-model-dialog";
import { AiNotAvailable } from "@/components/ai-not-available";
import { FilterSelect } from "@/components/filter-select";
import { ListEmpty, ListFilters, ListPage, ListResults } from "@/components/list-page";
import { ListPagination } from "@/components/list-pagination";
import { ListSearch } from "@/components/list-search";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const modelsRoute = getRouteApi("/app/ai/models");

export interface AiModelsData {
  search: AiModelsSearch;
  /** Null while the server does not have it yet. */
  list: ListAiModelsResponse | null;
  /** The models that are switched on: what can take over when one is switched off. */
  enabled: AiModel[];
  providers: AiProvider[];
  routing: GetAiRoutingResponse | null;
  aiEnabled: boolean;
}

/** Data of /ai/models (src/router.tsx): one page of the catalogue. */
export async function loadAiModels(search: AiModelsSearch): Promise<AiModelsData> {
  const [list, enabled, providers, routing, limits] = await Promise.all([
    unlessUnsupported(
      adminClient.listAiModels({
        query: search.q ?? "",
        ownedBy: search.vendor ?? "",
        capability: toCapability(search.capability),
        filter: toModelFilter(search.state),
        page: search.page ?? 1,
        pageSize: PAGE_SIZE,
      }),
    ),
    listAllAiModels(AiModelFilter.ENABLED),
    unlessUnsupported(adminClient.listAiProviders({})),
    unlessUnsupported(adminClient.getAiRouting({})),
    unlessUnsupported(adminClient.getAiLimits({})),
  ]);
  return {
    search,
    list,
    enabled: enabled ?? [],
    providers: providers?.providers ?? [],
    routing,
    aiEnabled: limits?.limits?.aiEnabled ?? false,
  };
}

/** The models of the AI companies: which exist, what they can and cost, and which clinic requests may go to. */
export function AiModelsPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const navigate = useNavigate();
  const { search, list, enabled, providers, routing, aiEnabled } = modelsRoute.useLoaderData();
  const [openId, setOpenId] = useState<string | null>(null);
  const query = search.q ?? "";
  const filtered = !!(search.q || search.vendor || search.capability || search.state);
  const change = (next: AiModelsSearch) =>
    void navigate({ to: "/ai/models", search: { ...search, page: undefined, ...next } });
  const open = list?.models.find((model) => uuidToString(model.id) === openId);

  return (
    <ListPage>
      <ListFilters title={t("ai.models.title")} description={t("ai.models.description")}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <div className="min-w-72 grow">
            <ListSearch key={query} query={query} label={t("ai.models.search")} placeholder={t("ai.models.search")} />
          </div>
          <FilterSelect
            id="models-vendor"
            label={t("ai.models.columns.vendor")}
            value={search.vendor}
            options={(list?.ownedByValues ?? []).map((name) => ({ value: name, text: name }))}
            onChange={(vendor) => change({ vendor })}
          />
          <FilterSelect
            id="models-capability"
            label={t("ai.models.columns.capabilities")}
            value={search.capability}
            options={CAPABILITY_NAMES.map((name) => ({ value: name, text: t(`ai.models.capability.${name}`) }))}
            onChange={(capability) => change({ capability })}
          />
          <FilterSelect
            id="models-state"
            label={t("ai.models.columns.state")}
            value={search.state}
            options={MODEL_STATES.map((name) => ({ value: name, text: t(`ai.models.state.${name}`) }))}
            onChange={(state) => change({ state })}
          />
        </div>
      </ListFilters>

      {!list ? (
        <AiNotAvailable />
      ) : (
        <ListResults
          footer={
            list.totalCount > 0 && (
              <ListPagination page={search.page ?? 1} total={list.totalCount} shown={list.models.length} />
            )
          }
        >
          {list.models.length === 0 ? (
            filtered ? (
              <ListEmpty>{t("ai.models.noResults")}</ListEmpty>
            ) : (
              <NoCatalogue providers={providers} aiEnabled={aiEnabled} />
            )
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("ai.models.columns.id")}</TableHead>
                  <TableHead>{t("ai.models.columns.state")}</TableHead>
                  <TableHead>{t("ai.models.columns.input")}</TableHead>
                  <TableHead>{t("ai.models.columns.output")}</TableHead>
                  <TableHead>{t("ai.models.columns.vendor")}</TableHead>
                  <TableHead>{t("ai.models.columns.capabilities")}</TableHead>
                  <TableHead>{t("ai.models.columns.limits")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {list.models.map((model) => {
                  const can = CAPABILITY_NAMES.filter((name) => support(model.capabilities, name) === "yes");
                  const price = (value: string | undefined) => (value ? format.usdDecimal(value, 6) : t("common.empty"));
                  return (
                    <TableRow key={uuidToString(model.id)}>
                      <TableCell>
                        <Button
                          variant="link"
                          className="h-auto max-w-64 justify-start p-0 text-foreground"
                          title={model.modelId}
                          onClick={() => setOpenId(uuidToString(model.id))}
                        >
                          <span dir="ltr" className="truncate font-mono text-xs">
                            {model.modelId}
                          </span>
                        </Button>
                        <span className="block text-xs text-muted-foreground">
                          <bdi>{model.mode}</bdi>
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex flex-wrap gap-1">
                          <Badge variant={model.enabled ? "default" : "outline"}>{t(model.enabled ? "ai.on" : "ai.off")}</Badge>
                          {!model.listed && <Badge variant="destructive">{t("ai.models.state.notListed")}</Badge>}
                        </span>
                      </TableCell>
                      <TableCell>{price(model.price?.inputUsdPerMtokDec)}</TableCell>
                      <TableCell>{price(model.price?.outputUsdPerMtokDec)}</TableCell>
                      <TableCell>
                        <bdi>{model.ownedBy || t("common.empty")}</bdi>
                      </TableCell>
                      <TableCell className="min-w-40 whitespace-normal">
                        {can.map((name) => t(`ai.models.capability.${name}`)).join(t("common.listSeparator")) || t("common.empty")}
                      </TableCell>
                      <TableCell>
                        {model.contextTokens ? format.number(model.contextTokens) : t("ai.models.support.unknown")}
                        {" / "}
                        {model.maxOutputTokens ? format.number(model.maxOutputTokens) : t("ai.models.support.unknown")}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </ListResults>
      )}

      {open && (
        <AiModelDialog
          model={open}
          models={enabled}
          providers={providers}
          routing={routing}
          onOpenChange={(next) => !next && setOpenId(null)}
        />
      )}
    </ListPage>
  );
}

/** Before the first refresh: the refresh itself, or what has to be done before it can run. */
function NoCatalogue({ providers, aiEnabled }: { providers: AiProvider[]; aiEnabled: boolean }) {
  const { t } = useTranslation();
  const usable = providers.filter(isUsable);
  if (usable.length === 0 || !aiEnabled) {
    return (
      <ListEmpty>
        {t(usable.length === 0 ? "ai.models.noProvider" : "ai.providers.switchedOff")}{" "}
        {usable.length === 0 ? (
          <Link to="/ai/providers" className="underline underline-offset-4">
            {t("nav.ai.providers")}
          </Link>
        ) : (
          <Link to="/ai/limits" className="underline underline-offset-4">
            {t("nav.ai.limits")}
          </Link>
        )}
      </ListEmpty>
    );
  }
  return (
    <div className="flex flex-col items-center gap-2 pb-8">
      <ListEmpty>{t("ai.catalogue.empty")}</ListEmpty>
      {usable.map((provider) => (
        <AiCatalogueRefresh key={provider.id} provider={provider} />
      ))}
    </div>
  );
}
