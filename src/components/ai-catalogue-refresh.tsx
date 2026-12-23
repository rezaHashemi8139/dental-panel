import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon, RefreshCwIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import type { AiProvider, RefreshAiModelsResponse } from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { AiModelPrices } from "@/components/ai-model-prices";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Reads the company's list of models again and says what changed. The page reloads afterwards. */
export function AiCatalogueRefresh({ provider, disabled }: { provider: AiProvider; disabled?: boolean }) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [refreshing, setRefreshing] = useState(false);
  const [result, setResult] = useState<RefreshAiModelsResponse | null>(null);
  const [error, setError] = useState<Message | null>(null);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    setResult(null);
    try {
      setResult(await adminClient.refreshAiModels({ providerId: provider.id }));
    } catch (e) {
      setError(toMessage(e));
    }
    // After a failure too: the server then shows a connection error.
    await router.invalidate({ sync: true });
    setRefreshing(false);
  }

  return (
    <div className="flex flex-col gap-4">
      <div>
        <Button size="sm" disabled={disabled || refreshing} onClick={() => void refresh()}>
          {refreshing ? (
            <LoaderCircleIcon className="animate-spin" data-icon="inline-start" />
          ) : (
            <RefreshCwIcon data-icon="inline-start" />
          )}
          {t("ai.catalogue.refresh")}
        </Button>
      </div>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{translateMessage(error)}</AlertDescription>
        </Alert>
      )}
      {result && (
        <Alert variant="info" role="status">
          <AlertDescription>
            {t("ai.catalogue.result", {
              added: format.number(result.added),
              changed: format.number(result.changed),
              removed: format.number(result.removed),
            })}
            {result.skippedInvalid > 0 && (
              <span className="block">
                {t("ai.catalogue.skipped", { skipped: format.number(result.skippedInvalid) })}
              </span>
            )}
          </AlertDescription>
        </Alert>
      )}
      {result && result.priceChanges.length > 0 && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("ai.catalogue.priceChanged")}</TableHead>
              <TableHead>{t("ai.catalogue.before")}</TableHead>
              <TableHead>{t("ai.catalogue.after")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.priceChanges.map((change) => (
              <TableRow key={uuidToString(change.modelId)}>
                <TableCell>
                  <bdi className="font-mono text-xs">{change.modelKey}</bdi>
                </TableCell>
                <TableCell>
                  <AiModelPrices price={change.old} />
                </TableCell>
                <TableCell>
                  <AiModelPrices price={change.new} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
