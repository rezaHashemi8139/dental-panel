import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { PencilIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { ServerSettings } from "@/gen/dental/v1/admin_pb";
import { useFormat } from "@/lib/format";
import { Detail } from "@/components/detail";
import { ListFilters, ListPage } from "@/components/list-page";
import { OfflineAccessDialog } from "@/components/offline-access-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const settingsRoute = getRouteApi("/app/settings");

/** Data of /settings (src/router.tsx): the settings of the whole server. */
export async function loadSettings(): Promise<ServerSettings | undefined> {
  return (await adminClient.getServerSettings({})).settings;
}

export function SettingsPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const settings = settingsRoute.useLoaderData();
  const [editing, setEditing] = useState(false);

  return (
    <ListPage>
      <ListFilters title={t("settings.title")} description={t("settings.description")} />

      <Card>
        <CardHeader>
          <CardTitle>{t("settings.offlineAccess.title")}</CardTitle>
          <CardDescription>{t("settings.offlineAccess.description")}</CardDescription>
          {settings && (
            <CardAction>
              <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                <PencilIcon data-icon="inline-start" />
                {t("settings.offlineAccess.edit")}
              </Button>
            </CardAction>
          )}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label={t("settings.offlineAccess.value")}>{format.duration(settings?.offlineAccess)}</Detail>
            <Detail label={t("settings.offlineAccess.updatedAt")}>{format.dateTime(settings?.updatedAt)}</Detail>
          </dl>
          <ul className="list-disc space-y-1 ps-5 text-sm text-muted-foreground">
            <li>{t("settings.offlineAccess.rules.nextLogin")}</li>
            <li>{t("settings.offlineAccess.rules.subscriptionEnd")}</li>
            <li>{t("settings.offlineAccess.rules.perDevice")}</li>
          </ul>
        </CardContent>
      </Card>

      {editing && settings && (
        <OfflineAccessDialog
          target={{ kind: "server", settings }}
          onOpenChange={(open) => !open && setEditing(false)}
        />
      )}
    </ListPage>
  );
}
