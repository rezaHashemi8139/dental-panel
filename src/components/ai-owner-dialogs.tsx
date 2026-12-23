import { useState } from "react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { AiOwner } from "@/gen/dental/v1/admin_ai_pb";
import { useFormat } from "@/lib/format";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { FormField } from "@/components/form-field";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";

interface AiOwnerDialogProps {
  owner: AiOwner;
  onOpenChange: (open: boolean) => void;
}

/**
 * Saves one setting of an owner. The server replaces both, so the other one is read again
 * just before: another administrator may have changed it since the page was loaded.
 */
async function updateOwner(
  { userId }: AiOwner,
  change: { aiEnabled?: boolean; monthlyBudgetRials?: bigint },
  reason: string,
) {
  const { owner } = await adminClient.getAiOwner({ userId });
  await adminClient.updateAiOwner({
    userId,
    aiEnabled: owner?.aiEnabled,
    monthlyBudgetRials: owner?.monthlyBudgetRials,
    ...change,
    reason,
  });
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
      onSubmit={(reason) => updateOwner(owner, { aiEnabled: turnOn }, reason)}
      onOpenChange={onOpenChange}
    />
  );
}

/** The owner's own monthly budget, or the default one. */
export function AiOwnerBudgetDialog({ owner, onOpenChange }: AiOwnerDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const [useDefault, setUseDefault] = useState(owner.monthlyBudgetRials === undefined);
  const [text, setText] = useState(owner.monthlyBudgetRials?.toString() ?? "");
  const amount = text.trim();
  // Up to 18 digits always fits the server's int64.
  const valid = /^[0-9]{1,18}$/.test(amount);
  return (
    <AiActionDialog
      title={t("ai.account.budgetTitle", { name: owner.fullName })}
      description={t("ai.account.budgetDescription")}
      submitLabel={t("ai.save")}
      blocked={!useDefault && !valid}
      onSubmit={(reason) =>
        updateOwner(owner, { monthlyBudgetRials: useDefault ? undefined : BigInt(amount) }, reason)
      }
      onOpenChange={onOpenChange}
    >
      <div className="flex items-center gap-3">
        <Switch id="budget-default" checked={useDefault} onCheckedChange={setUseDefault} />
        <Label htmlFor="budget-default">{t("ai.account.useDefault")}</Label>
      </div>
      {!useDefault && (
        <FormField
          id="budget-amount"
          label={t("ai.account.budgetField")}
          hint={valid ? format.rials(BigInt(amount)) : undefined}
          error={amount && !valid ? t("ai.account.budgetInvalid") : null}
          inputMode="numeric"
          latin
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      )}
    </AiActionDialog>
  );
}
