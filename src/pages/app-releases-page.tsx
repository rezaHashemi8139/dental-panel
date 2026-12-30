import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { UploadIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { AppRelease } from "@/gen/dental/v1/admin_pb";
import { APP_INSTALLERS, APP_SYSTEMS } from "@/lib/app-release";
import { useFormat } from "@/lib/format";
import { AppReleaseDialog } from "@/components/app-release-dialog";
import { ListFilters, ListPage, ListResults } from "@/components/list-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const appReleasesRoute = getRouteApi("/app/app-releases");

/** Data of /app-releases (src/router.tsx): the version on offer for each system that has one. */
export async function loadAppReleases(): Promise<AppRelease[]> {
  return (await adminClient.listAppReleases({})).releases;
}

export function AppReleasesPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const releases = appReleasesRoute.useLoaderData();
  const [uploading, setUploading] = useState(false);

  return (
    <ListPage>
      <ListFilters
        title={t("appReleases.title")}
        description={t("appReleases.description")}
        action={
          <Button onClick={() => setUploading(true)}>
            <UploadIcon data-icon="inline-start" />
            {t("appReleases.new")}
          </Button>
        }
      />

      <ListResults>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("appReleases.columns.system")}</TableHead>
              <TableHead>{t("appReleases.columns.version")}</TableHead>
              <TableHead>{t("appReleases.columns.forced")}</TableHead>
              <TableHead>{t("appReleases.columns.publishedAt")}</TableHead>
              <TableHead>{t("appReleases.columns.size")}</TableHead>
              <TableHead>{t("appReleases.columns.notes")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {APP_SYSTEMS.map((system) => {
              const release = releases.find(({ platform }) => platform === APP_INSTALLERS[system].platform);
              return (
                <TableRow key={system}>
                  <TableCell className="font-medium">{t(`appReleases.systems.${system}`)}</TableCell>
                  {release ? (
                    <>
                      <TableCell>
                        <span dir="ltr">{release.version}</span>
                      </TableCell>
                      <TableCell>
                        {release.minimumVersion ? (
                          <Badge>{t("appReleases.forcedBelow", { version: release.minimumVersion })}</Badge>
                        ) : (
                          t("appReleases.notForced")
                        )}
                      </TableCell>
                      <TableCell>{format.dateTime(release.publishedAt)}</TableCell>
                      <TableCell>{format.megabytes(release.size)}</TableCell>
                      <TableCell className="max-w-80 whitespace-pre-line">
                        {release.notes || t("common.empty")}
                      </TableCell>
                    </>
                  ) : (
                    <TableCell colSpan={5} className="text-muted-foreground">
                      {t("appReleases.none")}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </ListResults>

      {uploading && <AppReleaseDialog releases={releases} onOpenChange={setUploading} />}
    </ListPage>
  );
}
