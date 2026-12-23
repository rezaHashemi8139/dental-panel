import { useEffect, useState } from "react";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { MessageInitShape } from "@bufbuild/protobuf";
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { adminClient } from "@/api/client";
import { isUnsupported, toMessage } from "@/api/errors";
import {
  AiModelFilter,
  type AiModel,
  type AiPricingTermsSchema,
  type PreviewAiPricingResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { Detail } from "@/components/detail";
import { FormField } from "@/components/form-field";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Waits this long after the last key before asking the server. */
const TYPING_MS = 400;
/** An ordinary question to the assistant and its answer. */
const EXAMPLE = { input: "3000", output: "500" };

export type PricingTerms = MessageInitShape<typeof AiPricingTermsSchema>;

/** Whether the example of exactly these terms is on the screen, is still to come, or cannot be had. */
export interface PreviewState {
  kind: "waiting" | "shown" | "unavailable";
  /** Whether these terms sell below cost; false while that is not known. */
  belowCost: boolean;
}

interface AiPricingPreviewProps {
  /** What is typed in the form; null while it is not valid yet. */
  terms: PricingTerms | null;
  /** Whose own price is edited; none for the general one. */
  ownerId?: Uint8Array;
  /** When it starts; none for now. */
  startsAt?: Date;
  onState: (state: PreviewState) => void;
}

type Result =
  | { kind: "loading" }
  | { kind: "error"; message: Message }
  | { kind: "unsupported" }
  | { kind: "done"; preview: PreviewAiPricingResponse };

/**
 * What an example request costs and what a clinic pays for it, before and after the
 * change. The server computes all of it. The change can be saved without the preview.
 */
export function AiPricingPreview({ terms, ownerId, startsAt, onState }: AiPricingPreviewProps) {
  const { t } = useTranslation();
  const format = useFormat();
  // Undefined while they load; null when they cannot be read.
  const [models, setModels] = useState<AiModel[] | null | undefined>(undefined);
  const [modelId, setModelId] = useState("");
  const [tokens, setTokens] = useState(EXAMPLE);
  const [result, setResult] = useState<Result>({ kind: "loading" });

  useEffect(() => {
    const abort = new AbortController();
    adminClient
      .listAiModels({ filter: AiModelFilter.ENABLED, page: 1, pageSize: 100 }, { signal: abort.signal })
      .then((response) => {
        setModels(response.models);
        if (response.models.length > 0) setModelId(uuidToString(response.models[0].id));
      })
      .catch(() => {
        if (!abort.signal.aborted) setModels(null);
      });
    return () => abort.abort();
  }, []);

  const model = models?.find((item) => uuidToString(item.id) === modelId);
  const validTokens = /^[0-9]{1,7}$/.test(tokens.input) && /^[0-9]{1,7}$/.test(tokens.output);
  // Only its content decides when to ask again, not the identity of the objects.
  const question =
    terms && model && validTokens
      ? JSON.stringify([terms, modelId, tokens, ownerId && uuidToString(ownerId), startsAt?.getTime()])
      : null;

  useEffect(() => {
    const noModel = models === null || models?.length === 0;
    onState({ kind: noModel ? "unavailable" : "waiting", belowCost: false });
    if (question === null || !terms || !model) return;
    setResult({ kind: "loading" });
    const abort = new AbortController();
    const timer = setTimeout(() => {
      adminClient
        .previewAiPricing(
          {
            terms,
            modelId: model.id,
            tokens: {
              input: BigInt(tokens.input),
              output: BigInt(tokens.output),
              total: BigInt(tokens.input) + BigInt(tokens.output),
            },
            ownerId,
            effectiveAt: startsAt && timestampFromDate(startsAt),
          },
          { signal: abort.signal },
        )
        .then((preview) => {
          if (abort.signal.aborted) return;
          setResult({ kind: "done", preview });
          onState({ kind: "shown", belowCost: preview.belowCost });
        })
        .catch((error: unknown) => {
          if (abort.signal.aborted) return;
          onState({ kind: "unavailable", belowCost: false });
          setResult(isUnsupported(error) ? { kind: "unsupported" } : { kind: "error", message: toMessage(error) });
        });
    }, TYPING_MS);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
    // `question` holds everything that is asked.
  }, [question, models]);

  return (
    <section className="flex flex-col gap-3 rounded-lg border bg-muted/40 p-3" aria-label={t("ai.pricing.preview.title")}>
      <h3 className="text-sm font-medium">{t("ai.pricing.preview.title")}</h3>
      {models === undefined ? (
        <Working />
      ) : models === null ? (
        <Note>{t("ai.pricing.preview.unavailable")}</Note>
      ) : models.length === 0 ? (
        <Note>{t("ai.pricing.preview.noModel")}</Note>
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="preview-model" className="mb-1">
                {t("ai.pricing.preview.model")}
              </Label>
              <Select value={modelId} onValueChange={setModelId}>
                <SelectTrigger id="preview-model" className="h-9 w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {models.map((item) => (
                    <SelectItem key={uuidToString(item.id)} value={uuidToString(item.id)}>
                      <span dir="ltr" className="font-mono text-xs">
                        {item.modelId}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <FormField
              id="preview-input"
              label={t("ai.pricing.preview.inputTokens")}
              inputMode="numeric"
              latin
              maxLength={7}
              value={tokens.input}
              onChange={(event) => setTokens({ ...tokens, input: event.target.value.trim() })}
            />
            <FormField
              id="preview-output"
              label={t("ai.pricing.preview.outputTokens")}
              inputMode="numeric"
              latin
              maxLength={7}
              value={tokens.output}
              onChange={(event) => setTokens({ ...tokens, output: event.target.value.trim() })}
            />
          </div>

          {question === null ? (
            <Note>{t("ai.pricing.preview.incomplete")}</Note>
          ) : result.kind === "loading" ? (
            <Working />
          ) : result.kind === "unsupported" ? (
            <Note>{t("ai.pricing.preview.unavailable")}</Note>
          ) : result.kind === "error" ? (
            <p className="text-xs text-destructive">{translateMessage(result.message)}</p>
          ) : (
            <>
              <dl className="grid gap-3 sm:grid-cols-3">
                <Detail label={t("ai.pricing.preview.cost")}>
                  {format.rialsDecimal(result.preview.providerCostRialsDec)}
                  <span className="block text-xs font-normal text-muted-foreground">
                    {format.usdDecimal(result.preview.providerCostUsdDec, 6)}
                  </span>
                </Detail>
                <Detail label={t("ai.pricing.preview.before")}>
                  {result.preview.currentChargeRialsDec
                    ? format.rialsDecimal(result.preview.currentChargeRialsDec)
                    : t("ai.pricing.preview.noPrice")}
                </Detail>
                <Detail label={t("ai.pricing.preview.after")}>
                  {format.rialsDecimal(result.preview.chargeRialsDec)}
                </Detail>
              </dl>
              {!ownerId && (
                <Note>
                  {t("ai.pricing.preview.affected", { owners: format.number(result.preview.affectedOwners) })}
                </Note>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}

function Note({ children }: { children: string }) {
  return <p className="text-xs text-muted-foreground">{children}</p>;
}

function Working() {
  const { t } = useTranslation();
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <LoaderCircleIcon className="size-3.5 animate-spin" aria-hidden />
      {t("common.loading")}
    </p>
  );
}
