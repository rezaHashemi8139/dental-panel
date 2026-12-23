import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage, unlessUnsupported } from "@/api/errors";
import type { AiModel, AiModelPrice, AiProvider, GetAiRoutingResponse } from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { AUDIO_FORMATS, CAPABILITY_NAMES, routeImpacts, support } from "@/lib/ai-models";
import { fromTask } from "@/lib/ai-usage";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { AiModelPrices } from "@/components/ai-model-prices";
import { AiRouteImpact, stopsRequests } from "@/components/ai-route-impact";
import { Detail } from "@/components/detail";
import { IdText } from "@/components/id-text";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface AiModelDialogProps {
  model: AiModel;
  /** At least every model that is switched on. */
  models: AiModel[];
  providers: AiProvider[];
  routing: GetAiRoutingResponse | null;
  onOpenChange: (open: boolean) => void;
}

/** One model in full; switches it on or off and says which recordings it may get. Mounted only while open. */
export function AiModelDialog({ model, models, providers, routing, onOpenChange }: AiModelDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const [enabled, setEnabled] = useState(model.enabled);
  const [formats, setFormats] = useState(model.acceptedAudioFormats);
  const [typed, setTyped] = useState("");
  const isTranscription = model.mode === "transcription";
  const losesAudio = isTranscription && model.acceptedAudioFormats.length > 0 && formats.length === 0;
  const changed =
    enabled !== model.enabled || [...formats].sort().join() !== [...model.acceptedAudioFormats].sort().join();
  const impacts =
    routing && model.enabled && (!enabled || losesAudio) ? routeImpacts(routing, models, providers, [model]) : [];

  const uses = (routing?.routes ?? []).flatMap((route) => {
    const task = fromTask(route.task);
    const used = [route.effectiveModelId, route.fixedModelId, route.fallbackModelId].some(
      (id) => id.length > 0 && uuidToString(id) === uuidToString(model.id),
    );
    return task && used ? [t(`ai.task.${task}`)] : [];
  });

  return (
    <AiActionDialog
      wide
      title={model.modelId}
      description={t("ai.models.dialogDescription", { vendor: model.ownedBy || t("common.empty") })}
      submitLabel={t("ai.save")}
      destructive={!enabled && model.enabled}
      blocked={!changed || (stopsRequests(impacts) && typed.trim() !== model.modelId)}
      onSubmit={(reason) =>
        adminClient.updateAiModel({ id: model.id, enabled, acceptedAudioFormats: formats, reason })
      }
      onOpenChange={onOpenChange}
    >
      <dl className="grid gap-4 sm:grid-cols-3">
        <Detail label={t("ai.models.columns.id")}>
          <IdText value={model.modelId} />
        </Detail>
        <Detail label={t("ai.models.columns.vendor")}>
          <bdi>{model.ownedBy || t("common.empty")}</bdi>
        </Detail>
        <Detail label={t("ai.models.columns.mode")}>
          <bdi>{model.mode || t("common.empty")}</bdi>
        </Detail>
        <Detail label={t("ai.models.contextTokens")}>
          {model.contextTokens ? format.number(model.contextTokens) : t("ai.models.support.unknown")}
        </Detail>
        <Detail label={t("ai.models.outputTokens")}>
          {model.maxOutputTokens ? format.number(model.maxOutputTokens) : t("ai.models.support.unknown")}
        </Detail>
        <Detail label={t("ai.models.tier")}>
          {model.minTier ? format.number(Number(model.minTier)) : t("ai.models.support.unknown")}
        </Detail>
        {CAPABILITY_NAMES.map((name) => (
          <Detail key={name} label={t(`ai.models.capability.${name}`)}>
            {t(`ai.models.support.${support(model.capabilities, name)}`)}
          </Detail>
        ))}
        <Detail label={t("ai.models.listed")}>{t(model.listed ? "ai.yes" : "ai.no")}</Detail>
        <Detail label={t("ai.models.refreshedAt")}>{format.dateTime(model.refreshedAt)}</Detail>
        <Detail label={t("ai.models.uses")}>{uses.join(t("common.listSeparator")) || t("ai.models.noUse")}</Detail>
      </dl>

      <Prices model={model} />

      <div className="flex items-start gap-3 border-t pt-4">
        <Switch
          id="model-enabled"
          className="mt-0.5"
          checked={enabled}
          // One that left the catalogue can only be switched off.
          disabled={!model.listed && !model.enabled}
          onCheckedChange={setEnabled}
        />
        <Label htmlFor="model-enabled" className="leading-normal">
          {t("ai.models.enable")}
        </Label>
      </div>
      {!model.listed && <p className="text-xs text-muted-foreground">{t("ai.models.notListedHint")}</p>}
      {isTranscription && (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{t("ai.models.audioFormats")}</legend>
          <div className="flex flex-wrap gap-4">
            {AUDIO_FORMATS.map((name) => (
              <span key={name} className="flex items-center gap-2">
                <Switch
                  id={`format-${name}`}
                  size="sm"
                  checked={formats.includes(name)}
                  onCheckedChange={(on) => setFormats(on ? [...formats, name] : formats.filter((item) => item !== name))}
                />
                <Label htmlFor={`format-${name}`} dir="ltr">
                  {name}
                </Label>
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t("ai.models.audioFormatsHint")}</p>
        </fieldset>
      )}
      {enabled && !model.enabled && (
        <Alert variant="warning">
          <AlertDescription>
            {t("ai.models.vendorWarning", { vendor: model.ownedBy || t("common.empty") })}
          </AlertDescription>
        </Alert>
      )}
      {model.enabled && (!enabled || losesAudio) && (
        <AiRouteImpact impacts={impacts} name={model.modelId} typed={typed} onType={setTyped} />
      )}
    </AiActionDialog>
  );
}

type History = { kind: "loading" } | { kind: "unsupported" } | { kind: "error"; message: Message } | { kind: "done"; prices: AiModelPrice[] };

/** The price now, and every earlier one. */
function Prices({ model }: { model: AiModel }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [history, setHistory] = useState<History>({ kind: "loading" });

  useEffect(() => {
    const abort = new AbortController();
    unlessUnsupported(adminClient.getAiModel({ id: model.id }, { signal: abort.signal }))
      .then((response) =>
        setHistory(response ? { kind: "done", prices: response.priceHistory } : { kind: "unsupported" }),
      )
      .catch((error: unknown) => {
        if (!abort.signal.aborted) setHistory({ kind: "error", message: toMessage(error) });
      });
    return () => abort.abort();
  }, [model.id]);

  return (
    <div className="flex flex-col gap-2 text-sm">
      <h3 className="font-medium">{t("ai.models.pricesTitle")}</h3>
      <AiModelPrices price={model.price} />
      {history.kind === "unsupported" && (
        <p className="text-xs text-muted-foreground">{t("ai.models.noHistory")}</p>
      )}
      {history.kind === "error" && <p className="text-xs text-destructive">{translateMessage(history.message)}</p>}
      {history.kind === "done" && history.prices.length > 1 && (
        <details>
          <summary className="cursor-pointer text-xs">{t("ai.models.history")}</summary>
          <ul className="mt-2 flex flex-col gap-3">
            {history.prices.map((price, index) => (
              <li key={index}>
                <span className="text-xs text-muted-foreground">
                  {t("ai.models.priceSince", { time: format.dateTime(price.validFrom) })}
                </span>
                <AiModelPrices price={price} />
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
