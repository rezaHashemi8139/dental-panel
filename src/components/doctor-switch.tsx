import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import type { User } from "@/gen/dental/v1/auth_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { Switch } from "@/components/ui/switch";

interface DoctorSwitchProps {
  user: User;
  /** The server's value, as last loaded. */
  isDoctor: boolean;
}

/**
 * Marks a desktop-app account as a doctor or not (AdminService.SetUserDoctor): only
 * doctors can be chosen as who performed a treatment in the app. The flag belongs to
 * the account, in every clinic. Clinic admins can change it from the app too, so the
 * page is reloaded afterwards to show the server's value.
 */
export function DoctorSwitch({ user, isDoctor }: DoctorSwitchProps) {
  const { t } = useTranslation();
  const router = useRouter();
  // The value being saved; null when idle.
  const [pending, setPending] = useState<boolean | null>(null);
  const [error, setError] = useState<Message | null>(null);

  async function change(checked: boolean) {
    setPending(checked);
    setError(null);
    try {
      await adminClient.setUserDoctor({ id: user.id, isDoctor: checked });
      await router.invalidate({ sync: true });
    } catch (e) {
      setError(toMessage(e));
    } finally {
      setPending(null);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <Switch
        checked={pending ?? isDoctor}
        disabled={pending !== null}
        onCheckedChange={change}
        title={t("users.doctor.hint")}
        aria-label={t("users.doctor.toggle", { name: user.fullName || user.username })}
      />
      {error && <span className="text-xs text-destructive">{translateMessage(error)}</span>}
    </span>
  );
}
