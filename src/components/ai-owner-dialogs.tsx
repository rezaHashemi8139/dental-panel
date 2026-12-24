import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { AiOwner } from "@/gen/dental/v1/admin_ai_pb";
import { AiActionDialog } from "@/components/ai-action-dialog";

interface AiOwnerDialogProps {
  owner: AiOwner;
  onOpenChange: (open: boolean) => void;
}

/**
 * Saves the owner's switch. The server replaces the budget too, so it is read again just before
 * and kept: another administrator may have changed it since the page was loaded. The budget is
 * no longer a limit (the prepaid balance is) and the panel no longer edits it.
 */
async function updateOwner({ userId }: AiOwner, aiEnabled: boolean, reason: string) {
  const { owner } = await adminClient.getAiOwner({ userId });
  await adminClient.updateAiOwner({ userId, aiEnabled, monthlyBudgetRials: owner?.monthlyBudgetRials, reason });
}

/** Switches AI on or off for every clinic of one owner. */
export function AiOwnerSwitchDialog({ owner, onOpenChange }: AiOwnerDialogProps) {
  const { t } = useTranslation();
  const turnOn = !owner.aiEnabled;
  return (
    <AiActionDialog
      title={t(turnOn ? "ai.account.onTitle" : "ai.account.offTitle", { name: owner.fullName })}
      description={t(turnOn ? "ai.account.onDescription" : "ai.account.offDescription")}
      submitLabel={t(turnOn ? "ai.turnOn" : "ai.turnOff")}
      destructive={!turnOn}
      onSubmit={(reason) => updateOwner(owner, turnOn, reason)}
      onOpenChange={onOpenChange}
    />
  );
}
