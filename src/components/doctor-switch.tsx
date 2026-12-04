import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import type { User } from "@/gen/dental/v1/auth_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { MedicalCodeDialog } from "@/components/medical-code-dialog";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

interface DoctorSwitchProps {
  user: User;
  /** The server's values, as last loaded. */
  isDoctor: boolean;
  /** The medical council code on file; empty for none. */
  medicalCode: string;
}

/**
 * Marks a desktop-app account as a doctor or not (AdminService.SetUserDoctor): only
 * doctors can be chosen as who performed a treatment in the app. The flag belongs to
 * the account, in every clinic. Making it a doctor asks for its medical council code
 * in the same step (MedicalCodeDialog); turning it off keeps the code on file. The
 * code is shown below, with a button to change it. Clinic admins can change the
 * flag from the app too, so the page is reloaded afterwards to show the server's value.
 */
export function DoctorSwitch({ user, isDoctor, medicalCode }: DoctorSwitchProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Message | null>(null);
  // The code dialog, when open: to make the account a doctor, or only to change its code.
  const [dialog, setDialog] = useState<"make" | "code" | null>(null);

  async function turnOff() {
    setSaving(true);
    setError(null);
    try {
      await adminClient.setUserDoctor({ id: user.id, isDoctor: false });
      await router.invalidate({ sync: true });
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Switch
        checked={saving ? false : isDoctor}
        disabled={saving}
        onCheckedChange={(checked) => {
          setError(null);
          if (checked) setDialog("make");
          else void turnOff();
        }}
        title={t("users.doctor.hint")}
        aria-label={t("users.doctor.toggle", { name: user.fullName || user.username })}
      />
      {(medicalCode || isDoctor) && (
        <span className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground">
          {medicalCode ? (
            <span dir="ltr" title={t("users.doctor.code.label")}>
              {medicalCode}
            </span>
          ) : (
            // A doctor from before codes were required: they need one the next time they are made a doctor.
            <span className="text-destructive">{t("users.doctor.code.missing")}</span>
          )}
          <Button
            variant="ghost"
            size="icon-xs"
            title={t("users.doctor.code.edit")}
            aria-label={t("users.doctor.code.edit")}
            disabled={saving}
            onClick={() => setDialog("code")}
          >
            <PencilIcon />
          </Button>
        </span>
      )}
      {error && <span className="text-xs text-destructive">{translateMessage(error)}</span>}

      {dialog && (
        <MedicalCodeDialog
          user={user}
          makeDoctor={dialog === "make"}
          isDoctor={isDoctor}
          medicalCode={medicalCode}
          onOpenChange={(open) => !open && setDialog(null)}
        />
      )}
    </span>
  );
}
