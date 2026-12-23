import { useState } from "react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { AiSwitchActor, type AiLimits, type AiSpendCheck } from "@/gen/dental/v1/admin_ai_pb";
import { useFormat } from "@/lib/format";
import { AiActionDialog } from "@/components/ai-action-dialog";
import { AiSetupMissing } from "@/components/ai-alerts";
import { AiTripReasonText } from "@/components/ai-spend-check-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

interface AiSwitchDialogProps {
  limits: AiLimits;
  /** The check that switched AI off by itself; none when there is none or it is not known. */
  lastTrip?: AiSpendCheck;
  onOpenChange: (open: boolean) => void;
}

/**
 * Switches AI on or off for every clinic. After an automatic stop the server wants to know
 * whether the key was replaced: somebody else may have been using it.
 */
export function AiSwitchDialog({ limits, lastTrip, onOpenChange }: AiSwitchDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const [replaced, setReplaced] = useState<"yes" | "no" | "">("");
  const turnOn = !limits.aiEnabled;
  const askKey = turnOn && limits.aiSwitchedBy === AiSwitchActor.SYSTEM;

  return (
    <AiActionDialog
      title={t(turnOn ? "ai.limits.switch.onTitle" : "ai.limits.switch.offTitle")}
      description={t(turnOn ? "ai.limits.switch.onDescription" : "ai.limits.switch.offDescription")}
      submitLabel={t(turnOn ? "ai.turnOn" : "ai.turnOff")}
      destructive={!turnOn}
      blocked={askKey && !replaced}
      onSubmit={(reason) =>
        adminClient.setAiEnabled({ enabled: turnOn, reason, keyReplaced: askKey ? replaced === "yes" : undefined })
      }
      onOpenChange={onOpenChange}
    >
      {turnOn && <AiSetupMissing missing={limits.missing} />}
      {askKey && (
        <>
          <Alert variant="destructive">
            <AlertDescription>
              {t("ai.alerts.killSwitchTripped")}
              {lastTrip && (
                <>
                  <span className="block">
                    <AiTripReasonText trip={lastTrip} />
                  </span>
                  <span className="block text-xs">
                    {t("ai.limits.switch.trippedAt", { time: format.dateTime(lastTrip.checkedAt) })}
                  </span>
                </>
              )}
            </AlertDescription>
          </Alert>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="key-replaced" className="mb-1">
              {t("ai.limits.switch.keyReplaced")}
            </Label>
            <Select value={replaced} onValueChange={(next) => setReplaced(next as typeof replaced)}>
              <SelectTrigger id="key-replaced" className="h-9 w-full">
                <SelectValue placeholder={t("ai.limits.switch.choose")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="yes">{t("ai.limits.switch.replacedYes")}</SelectItem>
                <SelectItem value="no">{t("ai.limits.switch.replacedNo")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </>
      )}
    </AiActionDialog>
  );
}
