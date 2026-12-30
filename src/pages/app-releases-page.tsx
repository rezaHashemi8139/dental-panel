import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { MoreHorizontalIcon, PencilIcon, PlusIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { AppPlatform, AppRelease } from "@/gen/dental/v1/admin_pb";
import { useFormat } from "@/lib/format";
import { AppDeleteDialog } from "@/components/app-delete-dialog";
import { AppPlatformDialog } from "@/components/app-platform-dialog";
import { AppReleaseDialog } from "@/components/app-release-dialog";
import { AppReleaseEditDialog } from "@/components/app-release-edit-dialog";
import { ListEmpty, ListFilters, ListPage, ListResults } from "@/components/list-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const appReleasesRoute = getRouteApi("/app/app-releases");

/** Data of /app-releases (src/router.tsx): the systems there is an app for, each with the version on offer. */
export async function loadAppPlatforms(): Promise<AppPlatform[]> {
  return (await adminClient.listAppPlatforms({})).platforms;
}

/** The dialog that is open, and what it is about. */
type Editing =
  | { kind: "newPlatform" }
  | { kind: "editPlatform" | "deletePlatform" | "upload"; platform: AppPlatform }
  | { kind: "editRelease" | "deleteRelease"; platform: AppPlatform; release: AppRelease }
  | null;

export function AppReleasesPage() {
  const { t } = useTranslation();
  const platforms = appReleasesRoute.useLoaderData();
  const [editing, setEditing] = useState<Editing>(null);
  const close = (open: boolean) => !open && setEditing(null);

  return (
    <ListPage>
      <ListFilters
        title={t("appReleases.title")}
        description={t("appReleases.description")}
        action={
          <Button onClick={() => setEditing({ kind: "newPlatform" })}>
            <PlusIcon data-icon="inline-start" />
            {t("appReleases.platform.new")}
          </Button>
        }
      />

      <ListResults>
        {platforms.length === 0 ? (
          <ListEmpty>{t("appReleases.empty")}</ListEmpty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("appReleases.columns.system")}</TableHead>
                <TableHead>{t("appReleases.columns.version")}</TableHead>
                <TableHead>{t("appReleases.columns.forced")}</TableHead>
                <TableHead>{t("appReleases.columns.publishedAt")}</TableHead>
                <TableHead>{t("appReleases.columns.size")}</TableHead>
                <TableHead>{t("appReleases.columns.notes")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {platforms.map((platform) => (
                <PlatformRow key={platform.key} platform={platform} onEdit={setEditing} />
              ))}
            </TableBody>
          </Table>
        )}
      </ListResults>

      {/* Mounted only while open, so every opening starts with a fresh form. */}
      {(editing?.kind === "newPlatform" || editing?.kind === "editPlatform") && (
        <AppPlatformDialog
          platform={editing.kind === "editPlatform" ? editing.platform : null}
          keys={platforms.map(({ key }) => key)}
          onOpenChange={close}
        />
      )}
      {editing?.kind === "upload" && <AppReleaseDialog platform={editing.platform} onOpenChange={close} />}
      {editing?.kind === "editRelease" && (
        <AppReleaseEditDialog platform={editing.platform} release={editing.release} onOpenChange={close} />
      )}
      {editing?.kind === "deleteRelease" && (
        <AppDeleteDialog platform={editing.platform} release={editing.release} onOpenChange={close} />
      )}
      {editing?.kind === "deletePlatform" && <AppDeleteDialog platform={editing.platform} onOpenChange={close} />}
    </ListPage>
  );
}

function PlatformRow({ platform, onEdit }: { platform: AppPlatform; onEdit: (editing: Editing) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { release } = platform;

  return (
    <TableRow>
      <TableCell className="font-medium">
        {platform.name}
        <span className="block text-xs font-normal text-muted-foreground">
          <bdi className="font-mono">{platform.key}</bdi>
        </span>
      </TableCell>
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
          <TableCell className="max-w-80 whitespace-pre-line">{release.notes || t("common.empty")}</TableCell>
        </>
      ) : (
        <TableCell colSpan={5} className="text-muted-foreground">
          {t("appReleases.none")}
        </TableCell>
      )}
      <TableCell>
        <div className="flex justify-end gap-1">
          <Button variant="outline" size="sm" onClick={() => onEdit({ kind: "upload", platform })}>
            <UploadIcon data-icon="inline-start" />
            {t("appReleases.new")}
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon-sm" aria-label={t("appReleases.actions.more", { name: platform.name })}>
                <MoreHorizontalIcon />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-auto">
              {release && (
                <>
                  <DropdownMenuItem onSelect={() => onEdit({ kind: "editRelease", platform, release })}>
                    <PencilIcon />
                    {t("appReleases.actions.editRelease", { version: release.version })}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => onEdit({ kind: "deleteRelease", platform, release })}
                  >
                    <Trash2Icon />
                    {t("appReleases.actions.deleteRelease", { version: release.version })}
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                </>
              )}
              <DropdownMenuItem onSelect={() => onEdit({ kind: "editPlatform", platform })}>
                <PencilIcon />
                {t("appReleases.actions.editPlatform")}
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={() => onEdit({ kind: "deletePlatform", platform })}>
                <Trash2Icon />
                {t("appReleases.actions.deletePlatform")}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  );
}
