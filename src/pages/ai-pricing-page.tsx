import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { ClockIcon, PencilIcon, PlusIcon, Trash2Icon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { unlessUnsupported } from "@/api/errors";
import type {
  AiOwnerPricing,
  AiPricingTerms,
  AiPricingVersion,
  GetAiPricingResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { profitPercent, scheduledVersion } from "@/lib/ai-pricing";
import { useFormat } from "@/lib/format";
import { PAGE_SIZE, parsePage, parseQuery } from "@/lib/pagination";
import { uuidToString } from "@/lib/uuid";
import { AiNotAvailable } from "@/components/ai-not-available";
import { AiPricingDialog, type PricingTarget } from "@/components/ai-pricing-dialog";
import { CustomRates, useTermsText } from "@/components/ai-pricing-terms";
import { DeleteAiOwnerPricingDialog } from "@/components/delete-ai-owner-pricing-dialog";
import { Detail } from "@/components/detail";
import { ListEmpty, ListFilters, ListPage } from "@/components/list-page";
import { ListPagination } from "@/components/list-pagination";
import { ListSearch } from "@/components/list-search";
import { Alert, AlertDescription } from "@/components/ui/alert";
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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const pricingRoute = getRouteApi("/app/ai/pricing");

/** What AvalAI takes in the worked example, in rials. */
const EXAMPLE_COST = 100_000;

/** ?q=… (an owner with a price of their own) and ?page=… (none for the first) of the owners' list. */
export interface AiPricingSearch {
  q?: string;
  page?: number;
}

export function parseAiPricingSearch(search: Record<string, unknown>): AiPricingSearch {
  return { q: parseQuery(search.q), page: parsePage(search.page) };
}

export interface AiPricingData {
  query: string;
  page: number;
  /** Both are null while the server does not have them yet. */
  general: GetAiPricingResponse | null;
  owners: { items: AiOwnerPricing[]; total: number } | null;
}

/** Data of /ai/pricing (src/router.tsx): the general price with its history, and owners with their own. */
export async function loadAiPricing(search: AiPricingSearch): Promise<AiPricingData> {
  const query = search.q ?? "";
  const page = search.page ?? 1;
  const [general, owners] = await Promise.all([
    unlessUnsupported(adminClient.getAiPricing({})),
    unlessUnsupported(adminClient.listAiOwnerPricing({ query, page, pageSize: PAGE_SIZE })),
  ]);
  return { query, page, general, owners: owners && { items: owners.items, total: owners.totalCount } };
}

/** The dialog that is open, if any. */
type Editing = { kind: "price"; target: PricingTarget; terms?: AiPricingTerms; scheduled?: AiPricingVersion } | { kind: "delete"; pricing: AiOwnerPricing };

export function AiPricingPage() {
  const { t } = useTranslation();
  const { query, page, general, owners } = pricingRoute.useLoaderData();
  const [editing, setEditing] = useState<Editing | null>(null);
  const terms = general?.current?.terms;
  const close = (open: boolean) => !open && setEditing(null);

  return (
    <ListPage>
      <ListFilters title={t("ai.pricing.title")} description={t("ai.pricing.description")} />

      {!general && !owners && <AiNotAvailable />}
      {general && (
        <GeneralPrice
          pricing={general}
          onEdit={() => setEditing({ kind: "price", target: { kind: "general" }, terms, scheduled: general?.scheduled })}
        />
      )}
      {owners && (
        <OwnerPrices
          query={query}
          page={page}
          items={owners.items}
          total={owners.total}
          onNew={() => setEditing({ kind: "price", target: { kind: "owner", owner: null }, terms })}
          onEdit={(pricing) =>
            setEditing({
              kind: "price",
              target: { kind: "owner", owner: { id: pricing.ownerId, name: pricing.ownerName } },
              terms: pricing.version?.terms,
              scheduled: scheduledVersion(pricing),
            })
          }
          onDelete={(pricing) => setEditing({ kind: "delete", pricing })}
        />
      )}
      {general && <History versions={general.history.filter((version) => version.ownerId.length === 0)} />}

      {editing?.kind === "price" && (
        <AiPricingDialog target={editing.target} terms={editing.terms} scheduled={editing.scheduled} onOpenChange={close} />
      )}
      {editing?.kind === "delete" && (
        <DeleteAiOwnerPricingDialog pricing={editing.pricing} general={terms} onOpenChange={close} />
      )}
    </ListPage>
  );
}

/** The price of every owner without their own, with an example in plain amounts. */
function GeneralPrice({ pricing, onEdit }: { pricing: GetAiPricingResponse; onEdit: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const termsText = useTermsText();
  const { current, scheduled } = pricing;
  const profit = current?.terms && profitPercent(current.terms);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.pricing.general.title")}</CardTitle>
        <CardDescription>{t("ai.pricing.general.description")}</CardDescription>
        <CardAction>
          <Button variant="outline" size="sm" onClick={onEdit}>
            <PencilIcon data-icon="inline-start" />
            {t(current ? "settings.edit" : "ai.pricing.general.set")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!current?.terms ? (
          <Alert variant="warning">
            <TriangleAlertIcon />
            <AlertDescription>{t("ai.pricing.notSet.long")}</AlertDescription>
          </Alert>
        ) : (
          <>
            <p className="text-2xl font-semibold">{termsText(current.terms)}</p>
            {profit !== undefined && (
              <p className="text-sm">
                {t("ai.pricing.general.example", {
                  cost: format.rials(BigInt(EXAMPLE_COST)),
                  charge: format.rials(BigInt(Math.round(EXAMPLE_COST * (1 + profit / 100)))),
                  profit: format.rials(BigInt(Math.round((EXAMPLE_COST * profit) / 100))),
                })}
              </p>
            )}
            <CustomRates terms={current.terms} />
            <dl className="grid gap-4 sm:grid-cols-3">
              <Detail label={t("ai.pricing.columns.effectiveAt")}>{format.dateTime(current.effectiveAt)}</Detail>
              <Detail label={t("ai.pricing.columns.createdBy")}>{current.createdByName || t("common.empty")}</Detail>
              <Detail label={t("ai.reason.label")}>{current.reason || t("common.empty")}</Detail>
            </dl>
          </>
        )}
        {scheduled && (
          <Alert variant="info">
            <ClockIcon />
            <AlertDescription>
              {t("ai.pricing.general.scheduled", {
                time: format.dateTime(scheduled.effectiveAt),
                terms: termsText(scheduled.terms),
              })}
            </AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

interface OwnerPricesProps {
  query: string;
  page: number;
  items: AiOwnerPricing[];
  total: number;
  onNew: () => void;
  onEdit: (pricing: AiOwnerPricing) => void;
  onDelete: (pricing: AiOwnerPricing) => void;
}

/** The owners with a price of their own. */
function OwnerPrices({ query, page, items, total, onNew, onEdit, onDelete }: OwnerPricesProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const termsText = useTermsText();

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.pricing.owners.title")}</CardTitle>
        <CardDescription>{t("ai.pricing.owners.description")}</CardDescription>
        <CardAction>
          <Button size="sm" onClick={onNew}>
            <PlusIcon data-icon="inline-start" />
            {t("ai.pricing.owners.new")}
          </Button>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {(total > 0 || query) && (
          <ListSearch
            key={query}
            query={query}
            label={t("ai.pricing.owners.search")}
            placeholder={t("ai.pricing.owners.search")}
          />
        )}
        {items.length === 0 ? (
          <ListEmpty>{t(query ? "ai.pricing.owners.noResults" : "ai.pricing.owners.empty")}</ListEmpty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("ai.pricing.columns.owner")}</TableHead>
                <TableHead>{t("ai.pricing.columns.terms")}</TableHead>
                <TableHead>{t("ai.pricing.columns.effectiveAt")}</TableHead>
                <TableHead>{t("ai.pricing.columns.createdBy")}</TableHead>
                <TableHead>{t("ai.reason.label")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => (
                <TableRow key={uuidToString(item.ownerId)}>
                  <TableCell className="font-medium">{item.ownerName || t("common.empty")}</TableCell>
                  <TableCell>
                    {termsText(item.version?.terms)}
                    {item.scheduled && (
                      <span className="block text-xs text-muted-foreground">
                        {t("ai.pricing.owners.scheduled", {
                          time: format.dateTime(item.scheduled.effectiveAt),
                          terms: termsText(item.scheduled.terms),
                        })}
                      </span>
                    )}
                  </TableCell>
                  <TableCell>{format.dateTime(item.version?.effectiveAt)}</TableCell>
                  <TableCell>{item.version?.createdByName || t("common.empty")}</TableCell>
                  <TableCell className="max-w-64 truncate" title={item.version?.reason}>
                    {item.version?.reason || t("common.empty")}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => onEdit(item)}>
                        <PencilIcon data-icon="inline-start" />
                        {t("settings.edit")}
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => onDelete(item)}>
                        <Trash2Icon data-icon="inline-start" />
                        {t("ai.pricing.delete.button")}
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
      {total > 0 && (
        <CardFooter>
          <ListPagination page={page} total={total} shown={items.length} />
        </CardFooter>
      )}
    </Card>
  );
}

/**
 * Every version of the general price, newest first. Versions never change. Their numbers are
 * not shown: owners' own prices count in the same sequence, so the list would seem to have gaps.
 */
function History({ versions }: { versions: AiPricingVersion[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const termsText = useTermsText();
  if (versions.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.pricing.history.title")}</CardTitle>
        <CardDescription>{t("ai.pricing.history.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("ai.pricing.columns.terms")}</TableHead>
              <TableHead>{t("ai.pricing.columns.effectiveAt")}</TableHead>
              <TableHead>{t("ai.pricing.columns.createdBy")}</TableHead>
              <TableHead>{t("ai.reason.label")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {versions.map((version) => (
              <TableRow key={version.version}>
                <TableCell className="font-medium">{termsText(version.terms)}</TableCell>
                <TableCell>{format.dateTime(version.effectiveAt)}</TableCell>
                <TableCell>{version.createdByName || t("common.empty")}</TableCell>
                <TableCell className="max-w-80 truncate" title={version.reason}>
                  {version.reason || t("common.empty")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}
