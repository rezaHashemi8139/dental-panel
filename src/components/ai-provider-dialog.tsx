import { useState } from "react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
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
  models: AiModel[];
  routing: GetAiRoutingResponse | null;
  onOpenChange: (open: boolean) => void;
}

/** Switches an AI company on or off, or makes it the default one. */
export function AiProviderDialog({ action, provider, providers, models, routing, onOpenChange }: AiProviderDialogProps) {
  const { t } = useTranslation();
  const [typed, setTyped] = useState("");
  const impacts =
    action === "disable" && routing
      ? routeImpacts(
          routing,
          models,
          providers,
          models.filter((model) => model.providerId === provider.id),
        )
      : [];

  return (
    <AiActionDialog
      title={t(`ai.providers.${action}.title`, { name: provider.name })}
      description={t(`ai.providers.${action}.description`)}
      submitLabel={t(action === "makeDefault" ? "ai.providers.makeDefault.button" : action === "enable" ? "ai.turnOn" : "ai.turnOff")}
      destructive={action === "disable"}
      blocked={stopsRequests(impacts) && typed.trim() !== provider.name}
      onSubmit={(reason) =>
        adminClient.updateAiProvider({
          id: provider.id,
          enabled: action === "makeDefault" ? provider.enabled : action === "enable",
          isDefault: action === "makeDefault" || provider.isDefault,
          reason,
        })
      }
      onOpenChange={onOpenChange}
    >
      {action === "disable" && (
        <AiRouteImpact impacts={impacts} name={provider.name} typed={typed} onType={setTyped} />
      )}
    </AiActionDialog>
  );
}
