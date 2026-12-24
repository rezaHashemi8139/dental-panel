import {
  AiCapability,
  AiModelFilter,
  AiRouteMode,
  AiSupport,
  type AiModel,
  type AiModelCapabilities,
  type AiModelPrice,
  type AiProvider,
  type GetAiRoutingResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { fromTask, type TaskName } from "@/lib/ai-usage";
import { parsePage, parseQuery } from "@/lib/pagination";
import { uuidToString } from "@/lib/uuid";

const CAPABILITIES = {
  vision: AiCapability.VISION,
  functionCalling: AiCapability.FUNCTION_CALLING,
  parallelFunctionCalling: AiCapability.PARALLEL_FUNCTION_CALLING,
  structuredOutput: AiCapability.STRUCTURED_OUTPUT,
  promptCaching: AiCapability.PROMPT_CACHING,
  transcription: AiCapability.TRANSCRIPTION,
} as const;
export type CapabilityName = keyof typeof CAPABILITIES;
export const CAPABILITY_NAMES = Object.keys(CAPABILITIES) as CapabilityName[];

const STATES = { enabled: AiModelFilter.ENABLED, notListed: AiModelFilter.NOT_LISTED } as const;
export type ModelStateName = keyof typeof STATES;
export const MODEL_STATES = Object.keys(STATES) as ModelStateName[];

/** The published prices, in US dollars. */
export const MODEL_PRICES = [
  "inputUsdPerMtokDec",
  "cachedInputUsdPerMtokDec",
  "outputUsdPerMtokDec",
  "audioUsdPerMinuteDec",
  "audioInputUsdPerMtokDec",
  "imageUsdDec",
  "imageInputUsdPerMtokDec",
] as const satisfies readonly (keyof AiModelPrice)[];

/** What the server accepts a recording as (UpdateAiModelRequest). */
export const AUDIO_FORMATS = ["audio/webm", "audio/mpeg", "audio/wav"] as const;

export const toCapability = (name: CapabilityName | undefined) =>
  name ? CAPABILITIES[name] : AiCapability.UNSPECIFIED;
export const toModelFilter = (name: ModelStateName | undefined) => (name ? STATES[name] : AiModelFilter.UNSPECIFIED);

/** What the provider says about a capability; what it does not say counts as "no" for the server. */
export function support(capabilities: AiModelCapabilities | undefined, name: CapabilityName): "yes" | "no" | "unknown" {
  switch (capabilities?.[name]) {
    case AiSupport.YES:
      return "yes";
    case AiSupport.NO:
      return "no";
    default:
      return "unknown";
  }
}

/** ?q=… (part of the model's ID), ?vendor=… (its maker), ?capability=…, ?state=… and ?page=…; none: all. */
export interface AiModelsSearch {
  q?: string;
  vendor?: string;
  capability?: CapabilityName;
  state?: ModelStateName;
  page?: number;
}

export function parseAiModelsSearch(search: Record<string, unknown>): AiModelsSearch {
  return {
    q: parseQuery(search.q),
    // The server's limit (ListAiModelsRequest.owned_by).
    vendor: parseQuery(search.vendor)?.slice(0, 64),
    capability: CAPABILITY_NAMES.find((name) => name === search.capability),
    state: MODEL_STATES.find((name) => name === search.state),
    page: parsePage(search.page),
  };
}

/** Whether requests can go to this provider at all. */
export const isUsable = (provider: AiProvider | undefined) => !!provider?.enabled && provider.keyConfigured;

/** Why a model cannot be chosen for a kind of request. */
export type ModelProblem =
  | "notListed"
  | "disabled"
  | "providerOff"
  | "otherKind"
  | "noTools"
  | "noVision"
  | "noStructured"
  | "noPrice"
  | "tokenPrice"
  | "imagePrice"
  | "noAudioFormat";

/**
 * Why this model cannot do the task; null when it can. The same rules as the server
 * (aiModelCan in admin_ai_route.go), which checks again: here they only explain.
 */
export function modelProblem(model: AiModel, task: TaskName, providers: AiProvider[]): ModelProblem | null {
  if (!model.listed) return "notListed";
  if (!model.enabled) return "disabled";
  if (!isUsable(providers.find((provider) => provider.id === model.providerId))) return "providerOff";
  if (model.mode !== (task === "transcription" || task === "decision" ? task : "chat")) return "otherKind";
  const can = (name: CapabilityName) => support(model.capabilities, name) === "yes";
  if (task === "tools" && !can("functionCalling")) return "noTools";
  if (task === "vision" && !can("vision")) return "noVision";
  if (task === "structured" && !can("structuredOutput")) return "noStructured";
  if (task === "transcription") {
    const price = model.price;
    if (!price?.audioUsdPerMinuteDec || Number(price.audioUsdPerMinuteDec) === 0) return "noPrice";
    // Where tokens have a price too, or an unknown one, it is not certain what is billed.
    const free = (value: string) => value !== "" && Number(value) === 0;
    const tokensAreFree =
      free(price.inputUsdPerMtokDec) &&
      free(price.outputUsdPerMtokDec) &&
      [price.cachedInputUsdPerMtokDec, price.audioInputUsdPerMtokDec].every((value) => value === "" || free(value));
    if (!tokensAreFree) return "tokenPrice";
    return model.acceptedAudioFormats.length > 0 ? null : "noAudioFormat";
  }
  if (!model.price?.inputUsdPerMtokDec) return "noPrice";
  // A call's usage does not say how many of its tokens were of photos, so they must cost like text.
  if (
    task === "vision" &&
    (Number(model.price.imageUsdDec) > 0 || Number(model.price.imageInputUsdPerMtokDec) > Number(model.price.inputUsdPerMtokDec))
  )
    return "imagePrice";
  // The decision model answers with one word and is priced by its input only.
  return task === "decision" || model.price.outputUsdPerMtokDec ? null : "noPrice";
}

/** What happens to a kind of request when models go away. */
export interface RouteImpact {
  task: TaskName;
  /**
   * "fallback": the fallback model answers. "automatic": the server chooses another model.
   * "rules": the decision engine only stops helping to choose. "noFallback": the model in
   * use stays, but nothing is left to take over from it. "stops": no answer any more.
   */
  next: "fallback" | "automatic" | "rules" | "noFallback" | "stops";
  /** The fallback model that answers. */
  model?: AiModel;
}

/**
 * The kinds of request that use one of the models in `gone`, and what takes over.
 * `models` has at least every model that is switched on.
 */
export function routeImpacts(
  routing: GetAiRoutingResponse,
  models: AiModel[],
  providers: AiProvider[],
  gone: AiModel[],
): RouteImpact[] {
  const goneIds = new Set(gone.map((model) => uuidToString(model.id)));
  const isGone = (id: Uint8Array) => id.length > 0 && goneIds.has(uuidToString(id));

  return routing.routes.flatMap((route): RouteImpact[] => {
    const task = fromTask(route.task);
    if (!task) return [];
    if (task === "decision") {
      return routing.decisionEngineEnabled && isGone(routing.decisionModelId) ? [{ task, next: "rules" }] : [];
    }
    if (!isGone(route.effectiveModelId)) {
      return route.effectiveModelId.length > 0 && isGone(route.fallbackModelId) ? [{ task, next: "noFallback" }] : [];
    }
    const others = models.filter((model) => !isGone(model.id) && !modelProblem(model, task, providers));
    // A chosen model that left the catalogue is replaced automatically, like an automatic route.
    if (route.mode === AiRouteMode.FIXED && route.warning !== "ai_model_not_listed") {
      const fallback =
        route.fallbackModelId.length > 0 &&
        others.find((model) => uuidToString(model.id) === uuidToString(route.fallbackModelId));
      return [fallback ? { task, next: "fallback", model: fallback } : { task, next: "stops" }];
    }
    return [{ task, next: others.length > 0 ? "automatic" : "stops" }];
  });
}
