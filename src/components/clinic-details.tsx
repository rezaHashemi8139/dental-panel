import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ExternalLinkIcon, HistoryIcon, InfoIcon, PencilIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { ClinicDetail, ClinicMemberDetail, InstallationDetail } from "@/gen/dental/v1/admin_pb";
import type { GeoLocation } from "@/gen/dental/v1/installation_pb";
import { EmploymentStatus } from "@/gen/dental/v1/member_pb";
import { parseBirthDate } from "@/lib/birth-date";
import { useFormat } from "@/lib/format";
import { fromPersonIdentity } from "@/lib/identity";
import { toHex, uuidToString } from "@/lib/uuid";
import { Detail } from "@/components/detail";
import { DurationDialog } from "@/components/duration-dialog";
import { EmploymentStatusBadge } from "@/components/employment-history-dialog";
import { Username } from "@/components/username";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const GIB = 1024 ** 3;

/**
 * A clinic's details as a <dl>. `maxDevices` is the device limit to show the active
 * devices against; 0 shows the count alone (no subscription in force).
 */
export function ClinicFacts({ clinic, maxDevices }: { clinic: ClinicDetail; maxDevices: number }) {
  const { t } = useTranslation();
  const format = useFormat();
  // Devices holding a slot now, as the server counts them against the limit.
  const active = clinic.installations.filter((installation) => installation.active).length;

  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Detail label={t("clinic.details.phone")} ltr>
        {clinic.phone || t("common.empty")}
      </Detail>
      <Detail label={t("clinic.details.province")}>{clinic.province || t("common.empty")}</Detail>
      <Detail label={t("clinic.details.city")}>{clinic.city || t("common.empty")}</Detail>
      <Detail label={t("clinic.details.postalCode")} ltr>
        {clinic.postalCode || t("common.empty")}
      </Detail>
      <div className="sm:col-span-2">
        <Detail label={t("clinic.details.address")}>{clinic.address || t("common.empty")}</Detail>
      </div>
      <Detail label={t("clinic.details.location")}>
        {clinic.location ? <MapLink location={clinic.location} /> : t("common.empty")}
      </Detail>
      <Detail label={t("clinic.details.devices")}>
        {maxDevices > 0
          ? t("clinic.details.devicesOfLimit", { count: format.number(active), max: format.number(maxDevices) })
          : format.number(active)}
      </Detail>
      <Detail label={t("clinic.details.members")}>{format.number(clinic.memberCount)}</Detail>
      <Detail label={t("clinic.details.patients")}>{format.number(clinic.patientCount)}</Detail>
      <Detail label={t("clinic.details.createdAt")}>{format.dateTime(clinic.createdAt)}</Detail>
      <Detail label={t("clinic.details.updatedAt")}>{format.dateTime(clinic.updatedAt)}</Detail>
    </dl>
  );
}

/** The point as coordinates, opened on OpenStreetMap. */
function MapLink({ location }: { location: GeoLocation }) {
  const latitude = location.latitude.toFixed(5);
  const longitude = location.longitude.toFixed(5);
  return (
    <a
      href={`https://www.openstreetmap.org/?mlat=${latitude}&mlon=${longitude}#map=17/${latitude}/${longitude}`}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1 underline-offset-4 hover:underline"
    >
      <span dir="ltr">
        {latitude}, {longitude}
      </span>
      <ExternalLinkIcon className="size-3.5" />
    </a>
  );
}

/**
 * Every device of a clinic, in the server's order (active first, then newest
 * first), with only what tells them apart; a row opens the device's full specs.
 */
export function DevicesTable({ installations }: { installations: readonly InstallationDetail[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const [open, setOpen] = useState<InstallationDetail | null>(null);
  // The device whose offline access is being changed.
  const [editing, setEditing] = useState<InstallationDetail | null>(null);

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("clinic.devices.columns.computer")}</TableHead>
            <TableHead>{t("clinic.devices.columns.status")}</TableHead>
            <TableHead>{t("clinic.devices.columns.appVersion")}</TableHead>
            <TableHead>{t("clinic.devices.columns.lastSeen")}</TableHead>
            <TableHead>{t("clinic.devices.columns.offlineAccess")}</TableHead>
            <TableHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {installations.map((installation) => (
            <TableRow
              key={uuidToString(installation.id)}
              onClick={() => setOpen(installation)}
              className={cn("cursor-pointer", !installation.active && "text-muted-foreground")}
            >
              <TableCell>
                <span dir="ltr" className="font-medium">
                  {installation.hostname || t("common.empty")}
                </span>
                <span className="block text-xs text-muted-foreground">
                  <span dir="ltr">{installation.osName || t("common.empty")}</span>
                </span>
              </TableCell>
              <TableCell>
                <DeviceStatus installation={installation} />
                <DeviceStatusDate installation={installation} />
              </TableCell>
              <TableCell>
                <span dir="ltr">{installation.appVersion || t("common.empty")}</span>
              </TableCell>
              <TableCell>{format.dateTime(installation.lastSeenAt)}</TableCell>
              <TableCell>
                <span className="flex items-center gap-1">
                  <OfflineAccess installation={installation} />
                  <Button
                    variant="ghost"
                    size="icon-sm"
                    title={t("offlineAccess.edit")}
                    aria-label={t("offlineAccess.edit")}
                    onClick={(event) => {
                      event.stopPropagation();
                      setEditing(installation);
                    }}
                  >
                    <PencilIcon />
                  </Button>
                </span>
              </TableCell>
              <TableCell className="text-end">
                {/* The row opens it too; the button is there for the keyboard. */}
                <Button
                  variant="outline"
                  size="sm"
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpen(installation);
                  }}
                >
                  <InfoIcon data-icon="inline-start" />
                  {t("clinic.devices.details")}
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {open && <DeviceDialog installation={open} onOpenChange={(next) => !next && setOpen(null)} />}
      {editing && (
        <DurationDialog
          target={{ kind: "installation", installation: editing }}
          onOpenChange={(next) => !next && setEditing(null)}
        />
      )}
    </>
  );
}

/** How long a login on the device keeps working, and whether it is the device's own value. */
function OfflineAccess({ installation }: { installation: InstallationDetail }) {
  const { t } = useTranslation();
  const format = useFormat();
  const custom = !!installation.offlineAccessOverride;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {format.duration(installation.offlineAccess)}
      <Badge variant={custom ? "secondary" : "outline"}>
        {t(custom ? "offlineAccess.custom" : "offlineAccess.default")}
      </Badge>
    </span>
  );
}

type DeviceState = "revoked" | "deactivated" | "active" | "expired";

/**
 * Whether a device holds a slot of the clinic's device limit, most decisive first:
 * revoked by an admin, deactivated by the clinic owner, active (the server's own
 * clock decides), or its access expired until it logs in again.
 */
function deviceState(installation: InstallationDetail): DeviceState {
  if (installation.revokedAt) return "revoked";
  if (installation.deactivatedAt) return "deactivated";
  return installation.active ? "active" : "expired";
}

/** The state as a badge, and whether it is beyond the device limit. */
function DeviceStatus({ installation }: { installation: InstallationDetail }) {
  const { t } = useTranslation();
  const state = deviceState(installation);
  return (
    <span className="flex flex-wrap items-center gap-1">
      {state === "revoked" ? (
        <Badge variant="destructive">{t("clinic.devices.revoked")}</Badge>
      ) : state === "deactivated" ? (
        <Badge variant="secondary">{t("clinic.devices.deactivated")}</Badge>
      ) : state === "active" ? (
        <Badge>{t("clinic.devices.active")}</Badge>
      ) : (
        <Badge variant="outline">{t("clinic.devices.expired")}</Badge>
      )}
      {installation.overDeviceLimit && <Badge variant="destructive">{t("clinic.devices.overLimit")}</Badge>}
    </span>
  );
}

/** When the state ends (an active device's access) or since when it holds. */
function DeviceStatusDate({ installation }: { installation: InstallationDetail }) {
  const { t } = useTranslation();
  const format = useFormat();
  const state = deviceState(installation);
  const text =
    state === "revoked" && installation.revokedAt
      ? t("clinic.devices.since", { date: format.date(installation.revokedAt) })
      : state === "deactivated" && installation.deactivatedAt
        ? t("clinic.devices.since", { date: format.date(installation.deactivatedAt) })
        : state === "active" && installation.accessExpiresAt
          ? t("clinic.devices.until", { date: format.date(installation.accessExpiresAt) })
          : state === "expired" && installation.accessExpiresAt
            ? t("clinic.devices.since", { date: format.date(installation.accessExpiresAt) })
            : null;
  return text && <span className="mt-1 block text-xs text-muted-foreground">{text}</span>;
}

/** Everything the server knows about one device. */
function DeviceDialog({
  installation,
  onOpenChange,
}: {
  installation: InstallationDetail;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const empty = t("common.empty");
  const user = installation.lastLoginUser;

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            <span dir="ltr">{installation.hostname || empty}</span>
          </DialogTitle>
          <DialogDescription asChild>
            <div>
              <DeviceStatus installation={installation} />
            </div>
          </DialogDescription>
        </DialogHeader>

        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label={t("clinic.devices.fields.operatingSystem")} ltr>
            {installation.osName || empty}
          </Detail>
          <Detail label={t("clinic.devices.fields.osVersion")} ltr>
            {installation.osVersion || empty}
          </Detail>
          <Detail label={t("clinic.devices.fields.cpu")} ltr>
            {installation.cpuModel || empty}
          </Detail>
          <Detail label={t("clinic.devices.fields.cores")}>{format.number(installation.cpuCores)}</Detail>
          <Detail label={t("clinic.devices.fields.memory")}>
            {t("clinic.devices.gigabytes", { size: format.number(gibibytes(installation.memoryBytes)) })}
          </Detail>
          <Detail label={t("clinic.devices.fields.appVersion")} ltr>
            {installation.appVersion || empty}
          </Detail>
          <Detail label={t("clinic.devices.fields.offlineAccess")}>
            <OfflineAccess installation={installation} />
          </Detail>
          <Detail label={t("clinic.devices.fields.lastLogin")}>
            {installation.lastLoginAt ? format.dateTime(installation.lastLoginAt) : t("clinic.devices.neverLoggedIn")}
            {user && (
              <span className="block text-xs font-normal text-muted-foreground">
                {user.fullName} · <Username username={user.username} />
              </span>
            )}
          </Detail>
          <Detail label={t("clinic.devices.fields.lastSeen")}>{format.dateTime(installation.lastSeenAt)}</Detail>
          <Detail label={t("clinic.devices.fields.createdAt")}>{format.dateTime(installation.createdAt)}</Detail>
          <Detail label={t("clinic.devices.fields.accessExpiresAt")}>
            {installation.accessExpiresAt ? format.dateTime(installation.accessExpiresAt) : empty}
          </Detail>
          {installation.deactivatedAt && (
            <Detail label={t("clinic.devices.fields.deactivatedAt")}>
              {format.dateTime(installation.deactivatedAt)}
            </Detail>
          )}
          {installation.revokedAt && (
            <Detail label={t("clinic.devices.fields.revokedAt")}>{format.dateTime(installation.revokedAt)}</Detail>
          )}
          <div className="sm:col-span-2">
            <Detail label={t("clinic.devices.fields.mac")}>
              {installation.macAddresses.length === 0
                ? empty
                : installation.macAddresses.map((mac) => (
                    <span key={mac} className="block font-mono">
                      <span dir="ltr">{mac}</span>
                    </span>
                  ))}
            </Detail>
          </div>
          {/* The same computer keeps it across reinstalls of the app. */}
          <div className="sm:col-span-2">
            <Detail label={t("clinic.devices.fields.machineId")}>
              <span className="block font-mono text-xs break-all">
                <span dir="ltr">{toHex(installation.machineIdHash)}</span>
              </span>
            </Detail>
          </div>
        </dl>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Every member account of a clinic, in the server's order (the owner first, then
 * the others as they were added), those whose employment ended included and muted.
 * The name opens the account's subscriptions page; a button opens the member's
 * employment history on the clinic's page (?member=…).
 */
export function MembersTable({ clinicId, members }: { clinicId: string; members: readonly ClinicMemberDetail[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const empty = t("common.empty");

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("users.columns.name")}</TableHead>
          <TableHead>{t("clinic.members.role")}</TableHead>
          <TableHead>{t("users.columns.identityCode")}</TableHead>
          <TableHead>{t("users.columns.phone")}</TableHead>
          <TableHead>{t("users.columns.email")}</TableHead>
          <TableHead>{t("clinic.members.birthDate")}</TableHead>
          <TableHead>{t("clinic.members.addedAt")}</TableHead>
          <TableHead>{t("clinic.employment.title")}</TableHead>
          <TableHead>{t("users.columns.lastLogin")}</TableHead>
          <TableHead />
        </TableRow>
      </TableHeader>
      <TableBody>
        {members.map((member) => {
          const { user } = member;
          if (!user) return null;
          const code = fromPersonIdentity(member.identity);
          const ended = member.employmentStatus === EmploymentStatus.ENDED;
          return (
            <TableRow
              key={uuidToString(user.id)}
              className={member.disabled || ended ? "text-muted-foreground" : undefined}
            >
              <TableCell>
                {code ? (
                  <Link to="/subscriptions" search={{ code }} className="font-medium underline-offset-4 hover:underline">
                    {user.fullName || code}
                  </Link>
                ) : (
                  <span className="font-medium">{user.fullName}</span>
                )}
                <span className="block text-xs text-muted-foreground">
                  <Username username={user.username} />
                </span>
              </TableCell>
              <TableCell>
                <span className="flex flex-wrap items-center gap-1">
                  {member.isOwner ? (
                    <Badge>{t("clinic.members.owner")}</Badge>
                  ) : member.isAdmin ? (
                    <Badge variant="secondary">{t("clinic.members.admin")}</Badge>
                  ) : (
                    <Badge variant="outline">{t("clinic.members.staff")}</Badge>
                  )}
                  {member.isDoctor && (
                    <Badge variant="secondary">
                      {t("users.doctor.badge")}
                      {member.medicalCode && <span dir="ltr">{member.medicalCode}</span>}
                    </Badge>
                  )}
                  {member.disabled && <Badge variant="destructive">{t("users.disabled")}</Badge>}
                  {member.mustChangePassword && (
                    <Badge variant="outline">{t("clinic.members.temporaryPassword")}</Badge>
                  )}
                </span>
              </TableCell>
              <TableCell>
                <span dir="ltr">{code ?? empty}</span>
              </TableCell>
              <TableCell>
                <span dir="ltr">{member.phone || empty}</span>
              </TableCell>
              <TableCell>
                <span dir="ltr">{member.email || empty}</span>
              </TableCell>
              <TableCell>{member.birthDate ? format.date(parseBirthDate(member.birthDate)) : empty}</TableCell>
              <TableCell>{member.addedAt ? format.date(member.addedAt) : empty}</TableCell>
              <TableCell>
                <EmploymentStatusBadge status={member.employmentStatus} />
                {/* The current period, or the last one if it ended. */}
                {member.employmentStartedAt && (
                  <span className="mt-1 block text-xs text-muted-foreground">
                    {member.employmentEndedAt
                      ? t("clinic.employment.period", {
                          start: format.date(member.employmentStartedAt),
                          end: format.date(member.employmentEndedAt),
                        })
                      : t("clinic.employment.since", { date: format.date(member.employmentStartedAt) })}
                  </span>
                )}
              </TableCell>
              <TableCell>
                {member.lastLoginAt ? format.dateTime(member.lastLoginAt) : t("users.neverLoggedIn")}
              </TableCell>
              <TableCell className="text-end">
                <Button variant="outline" size="sm" asChild>
                  <Link
                    to="/clinics/$clinicId"
                    params={{ clinicId }}
                    search={{ member: uuidToString(user.id) }}
                    // Not a page of its own: "back" still leaves the clinic, and the list stays where it was.
                    replace
                    resetScroll={false}
                  >
                    <HistoryIcon data-icon="inline-start" />
                    {t("clinic.employment.history.button")}
                  </Link>
                </Button>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** Bytes of memory in GiB, to one decimal. */
function gibibytes(bytes: bigint): number {
  return Math.round((Number(bytes) / GIB) * 10) / 10;
}
