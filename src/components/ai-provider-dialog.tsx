import { useState } from "react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { ChangedMeanwhileError } from "@/api/errors";
import type { AiModel, AiProvider, GetAiRoutingResponse } from "@/gen/dental/v1/admin_ai_pb";
import { routeImpacts } from "@/lib/ai-models";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { AiRouteImpact, stopsRequests } from "@/components/ai-route-impact";

/** What is done with the company. */
export type ProviderAction = "enable" | "disable" | "makeDefault";

interface AiProviderDialogProps {
  action: ProviderAction;
  provider: AiProvider;
  providers: AiProvider[];
  /** Null, like the routes, when they could not be loaded. */
  models: AiModel[] | null;
  routing: GetAiRoutingResponse | null;
  onOpenChange: (open: boolean) => void;
}

/**
 * Saves one setting of the company. The server replaces both, so the other one is read again
 * just before: making it the default one must not switch it back on.
 */
async function updateProvider(opened: AiProvider, action: ProviderAction, reason: string) {
  const { providers } = await adminClient.listAiProviders({});
  const newest = providers.find(({ id }) => id === opened.id);
  if (!newest || (action === "makeDefault" && newest.enabled !== opened.enabled)) throw new ChangedMeanwhileError();
  await adminClient.updateAiProvider({
    id: opened.id,
    enabled: action === "makeDefault" ? newest.enabled : action === "enable",
    isDefault: action === "makeDefault" || newest.isDefault,
    reason,
  });
}

/** Switches an AI company on or off, or makes it the default one. */
export function AiProviderDialog({ action, provider, providers, models, routing, onOpenChange }: AiProviderDialogProps) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");
  const impacts =
    routing &&
    models &&
    routeImpacts(
      routing,
      models,
      providers,
      models.filter((model) => model.providerId === provider.id),
    );

  return (
    <AiActionDialog
      title={t(`ai.providers.${action}.title`, { name: provider.name })}
      description={t(`ai.providers.${action}.description`)}
      submitLabel={t(action === "makeDefault" ? "ai.providers.makeDefault.button" : action === "enable" ? "ai.turnOn" : "ai.turnOff")}
      destructive={action === "disable"}
      blocked={action === "disable" && stopsRequests(impacts) && typed.trim() !== provider.name}
      onSubmit={(reason) => updateProvider(provider, action, reason)}
      onOpenChange={onOpenChange}
    >
      {action === "disable" && (
        <AiRouteImpact impacts={impacts} name={provider.name} typed={typed} onType={setTyped} />
      )}
    </AiActionDialog>
  );
}
