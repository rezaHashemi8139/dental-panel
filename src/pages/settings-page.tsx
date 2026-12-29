import { useState, type ReactNode } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { ServerSettings, SpeechModel } from "@/gen/dental/v1/admin_pb";
import { useFormat } from "@/lib/format";
import { Detail } from "@/components/detail";
import { DurationDialog } from "@/components/duration-dialog";
import { ListFilters, ListPage } from "@/components/list-page";
import { SpeechModelDialog } from "@/components/speech-model-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const settingsRoute = getRouteApi("/app/settings");

interface SettingsData {
  settings: ServerSettings | undefined;
  /** The speech model desktop apps are offered, if there is one. */
  speechModel: SpeechModel | undefined;
}

/** Data of /settings (src/router.tsx): the settings of the whole server. */
export async function loadSettings(): Promise<SettingsData> {
  const [{ settings }, { model }] = await Promise.all([
    adminClient.getServerSettings({}),
    adminClient.getSpeechModel({}),
  ]);
  return { settings, speechModel: model };
}

/** The setting whose dialog is open. */
type Editing = "offlineAccess" | "sessionTtl" | "speechModel" | null;

export function SettingsPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const { settings, speechModel } = settingsRoute.useLoaderData();
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <ListPage>
      <ListFilters title={t("settings.title")} description={t("settings.description")}>
        <p className="text-xs text-muted-foreground">
          {t("settings.updatedAt", { time: format.dateTime(settings?.updatedAt) })}
        </p>
      </ListFilters>

      <SettingCard
        title={t("settings.offlineAccess.title")}
        description={t("settings.offlineAccess.description")}
        label={t("settings.offlineAccess.value")}
        value={format.duration(settings?.offlineAccess)}
        onEdit={settings && (() => setEditing("offlineAccess"))}
        rules={[
          t("settings.offlineAccess.rules.nextLogin"),
          t("settings.offlineAccess.rules.subscriptionEnd"),
          t("settings.offlineAccess.rules.perDevice"),
        ]}
      />

      <SettingCard
        title={t("settings.session.title")}
        description={t("settings.session.description")}
        label={t("settings.session.value")}
        value={format.duration(settings?.sessionTtl)}
        onEdit={settings && (() => setEditing("sessionTtl"))}
        rules={[
          t("settings.session.rules.nextLogin"),
          t("settings.session.rules.offlineAccess"),
          t("settings.session.rules.panel"),
        ]}
      />

      <SettingCard
        title={t("settings.speechModel.title")}
        description={t("settings.speechModel.description")}
        label={t("settings.speechModel.value")}
        value={
          speechModel
            ? t("settings.speechModel.current", { version: speechModel.version, size: format.megabytes(speechModel.size) })
            : t("settings.speechModel.none")
        }
        onEdit={() => setEditing("speechModel")}
        rules={[t("settings.speechModel.rules.offered"), t("settings.speechModel.rules.meanwhile")]}
      />

      {editing === "speechModel" && (
        <SpeechModelDialog
          currentVersion={speechModel?.version}
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
      {editing && editing !== "speechModel" && settings && (
        <DurationDialog target={{ kind: editing, settings }} onOpenChange={(open) => !open && setEditing(null)} />
      )}
    </ListPage>
  );
}

interface SettingCardProps {
  title: string;
  description: string;
  label: string;
  value: ReactNode;
  /** Opens its dialog; none while the settings could not be read. */
  onEdit: (() => void) | undefined;
  /** How a change takes effect. */
  rules: string[];
}

/** One setting: its value, a button to change it, and how a change takes effect. */
function SettingCard({ title, description, label, value, onEdit, rules }: SettingCardProps) {
  const { t } = useTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
        {onEdit && (
          <CardAction>
            <Button variant="outline" size="sm" onClick={onEdit}>
              <PencilIcon data-icon="inline-start" />
              {t("settings.edit")}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <dl>
          <Detail label={label}>{value}</Detail>
        </dl>
        <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
          {rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
