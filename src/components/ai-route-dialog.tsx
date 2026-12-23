import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { ChangedMeanwhileError } from "@/api/errors";
import { AiRouteMode, type AiModel, type AiProvider, type AiRoute } from "@/gen/dental/v1/admin_ai_pb";
import { modelProblem } from "@/lib/ai-models";
import type { TaskName } from "@/lib/ai-usage";
import { uuidFromString, uuidToString } from "@/lib/uuid";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Radix has no empty value for "no model". */
const NONE = "none";

interface AiRouteDialogProps {
  task: TaskName;
  /** As it was when the dialog was opened, like `decisionEnabled`. */
  route: AiRoute;
  /** Whether the decision engine is on; only for its own route. */
  decisionEnabled: boolean;
  models: AiModel[];
  providers: AiProvider[];
  onOpenChange: (open: boolean) => void;
}

/**
 * Refuses when the route is no longer the one the dialog was opened with: a save replaces all of
 * it, and would bring back what another administrator has just changed.
 */
async function checkUnchanged(opened: AiRoute, decisionEnabled: boolean) {
  const { routes, decisionEngineEnabled } = await adminClient.getAiRouting({});
  const newest = routes.find(({ task }) => task === opened.task);
  const settings = ({ mode, fixedModelId, fallbackModelId }: AiRoute) =>
    [mode, fixedModelId.join(), fallbackModelId.join()].join(";");
  if (!newest || settings(newest) !== settings(opened) || decisionEngineEnabled !== decisionEnabled) {
    throw new ChangedMeanwhileError();
  }
}

/**
 * Which model answers one kind of request: chosen by the server, or a fixed one with a
 * fallback. The decision engine is switched on with a model, or off.
 */
export function AiRouteDialog({ task, route, decisionEnabled, models, providers, onOpenChange }: AiRouteDialogProps) {
  const { t } = useTranslation();
  const isDecision = task === "decision";
  const idOf = (id: Uint8Array) => (id.length > 0 ? uuidToString(id) : NONE);
  const [fixed, setFixed] = useState(isDecision ? decisionEnabled : route.mode === AiRouteMode.FIXED);
  const [modelId, setModelId] = useState(idOf(route.fixedModelId));
  const [fallbackId, setFallbackId] = useState(idOf(route.fallbackModelId));
  const bytes = (id: string) => uuidFromString(id) ?? undefined;
  const canUse = (id: string) => {
    const model = models.find((item) => uuidToString(item.id) === id);
    return !!model && !modelProblem(model, task, providers);
  };
  const blocked = (fixed && (!canUse(modelId) || modelId === fallbackId)) || (fallbackId !== NONE && !canUse(fallbackId));

  async function save(reason: string) {
    await checkUnchanged(route, decisionEnabled);
    const fixedModelId = fixed ? bytes(modelId) : undefined;
    if (isDecision) return adminClient.updateAiDecisionEngine({ enabled: fixed, modelId: fixedModelId, reason });
    return adminClient.updateAiRoute({
      task: route.task,
      mode: fixed ? AiRouteMode.FIXED : AiRouteMode.AUTOMATIC,
      fixedModelId,
      fallbackModelId: bytes(fallbackId),
      reason,
    });
  }

  return (
    <AiActionDialog
      title={t("ai.routing.dialogTitle", { task: t(`ai.task.${task}`) })}
      description={t(isDecision ? "ai.routing.decisionDescription" : "ai.routing.dialogDescription")}
      submitLabel={t("ai.save")}
      blocked={blocked}
      onSubmit={save}
      onOpenChange={onOpenChange}
    >
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="route-mode" className="mb-1">
          {t("ai.routing.mode")}
        </Label>
        <Select value={fixed ? "fixed" : "automatic"} onValueChange={(next) => setFixed(next === "fixed")}>
          <SelectTrigger id="route-mode" className="h-9 w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="automatic">{t(isDecision ? "ai.off" : "ai.routing.automatic")}</SelectItem>
            <SelectItem value="fixed">{t(isDecision ? "ai.on" : "ai.routing.fixed")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      {fixed && (
        <ModelSelect
          id="route-model"
          label={t("ai.routing.model")}
          value={modelId}
          task={task}
          models={models}
          providers={providers}
          onChange={setModelId}
        />
      )}
      {!isDecision && (
        <ModelSelect
          id="route-fallback"
          label={t("ai.routing.fallback")}
          value={fallbackId}
          task={task}
          models={models}
          providers={providers}
          taken={fixed ? modelId : undefined}
          withNone
          onChange={setFallbackId}
        />
      )}
      <p className="text-xs text-muted-foreground">
        {t("ai.routing.onlyEnabled")}{" "}
        <Link to="/ai/models" className="underline underline-offset-4">
          {t("nav.ai.models")}
        </Link>
      </p>
    </AiActionDialog>
  );
}

interface ModelSelectProps {
  id: string;
  label: string;
  value: string;
  task: TaskName;
  models: AiModel[];
  providers: AiProvider[];
  /** Already chosen in the other list. */
  taken?: string;
  withNone?: boolean;
  onChange: (id: string) => void;
}

/**
 * The models that are switched on, and the one in use now. One that cannot do this kind of
 * request stays in the list with the reason, but cannot be chosen. The rest of the catalogue
 * is left out: it has hundreds of models.
 */
function ModelSelect({ id, label, value, task, models, providers, taken, withNone, onChange }: ModelSelectProps) {
  const { t } = useTranslation();
  const listed = models.filter((model) => model.enabled || uuidToString(model.id) === value);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id} className="mb-1">
        {label}
      </Label>
      <Select value={value === NONE && !withNone ? "" : value} onValueChange={onChange}>
        <SelectTrigger id={id} className="h-9 w-full">
          <SelectValue placeholder={t("ai.routing.choose")} />
        </SelectTrigger>
        <SelectContent>
          {withNone && <SelectItem value={NONE}>{t("ai.routing.noFallback")}</SelectItem>}
          {listed.map((model) => {
            const modelId = uuidToString(model.id);
            const problem = modelProblem(model, task, providers);
            return (
              <SelectItem key={modelId} value={modelId} disabled={!!problem || modelId === taken}>
                <bdi className="font-mono text-xs">{model.modelId}</bdi>
                {(problem || modelId === taken) && (
                  <span className="text-xs text-muted-foreground">
                    {problem ? t(`ai.models.problem.${problem}`) : t("ai.routing.taken")}
                  </span>
                )}
              </SelectItem>
            );
          })}
        </SelectContent>
      </Select>
    </div>
  );
}
