import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useTranslation } from "react-i18next";
import type { UserClinic } from "@/gen/dental/v1/admin_pb";
import type { User } from "@/gen/dental/v1/auth_pb";
import { EmploymentStatus } from "@/gen/dental/v1/member_pb";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { EmploymentStatusBadge } from "@/components/employment-history-dialog";
import { Username } from "@/components/username";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Every clinic one account works or worked at, in the server's order (active ones
 * first, then the latest employment first), those whose employment ended muted.
 * Read-only. A clinic's name opens its page with this account's employment history
 * there (?member=…).
 */
export function UserClinicsDialog({
  user,
  clinics,
  onOpenChange,
}: {
  user: User;
  clinics: readonly UserClinic[];
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const format = useFormat();
  const empty = t("common.empty");
  const name = user.fullName || user.username || empty;
  const userId = uuidToString(user.id);

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t("users.clinics.title", { name })}</DialogTitle>
          <DialogDescription>{t("users.clinics.description")}</DialogDescription>
        </DialogHeader>

        {clinics.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("users.clinics.empty")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("users.clinics.clinic")}</TableHead>
                <TableHead>{t("users.clinics.owner")}</TableHead>
                <TableHead>{t("clinic.members.role")}</TableHead>
                <TableHead>{t("clinic.members.addedAt")}</TableHead>
                <TableHead>{t("clinic.employment.title")}</TableHead>
                <TableHead>{t("users.columns.lastLogin")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {clinics.map((item) => {
                const { clinic, owner } = item;
                if (!clinic) return null;
                const ended = item.employmentStatus === EmploymentStatus.ENDED;
                return (
                  <TableRow
                    key={uuidToString(clinic.id)}
                    className={cn("align-top", ended && "text-muted-foreground")}
                  >
                    <TableCell>
                      <Link
                        to="/clinics/$clinicId"
                        params={{ clinicId: uuidToString(clinic.id) }}
                        search={{ member: userId }}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {clinic.name}
                      </Link>
                      {clinic.city && <span className="block text-xs text-muted-foreground">{clinic.city}</span>}
                    </TableCell>
                    <TableCell>
                      {/* Their own clinic: the role says so. */}
                      {item.isOwner || !owner ? (
                        empty
                      ) : (
                        <>
                          {owner.fullName || <Username username={owner.username} />}
                          {owner.fullName && (
                            <span className="block text-xs text-muted-foreground">
                              <Username username={owner.username} />
                            </span>
                          )}
                        </>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.isOwner ? (
                        <Badge>{t("clinic.members.owner")}</Badge>
                      ) : item.isAdmin ? (
                        <Badge variant="secondary">{t("clinic.members.admin")}</Badge>
                      ) : (
                        <Badge variant="outline">{t("clinic.members.staff")}</Badge>
                      )}
                    </TableCell>
                    <TableCell>{item.addedAt ? format.date(item.addedAt) : empty}</TableCell>
                    <TableCell className="whitespace-normal">
                      <EmploymentStatusBadge status={item.employmentStatus} />
                      {/* The current period, or the last one if it ended. */}
                      {item.employmentStartedAt && (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {item.employmentEndedAt
                            ? t("clinic.employment.period", {
                                start: format.date(item.employmentStartedAt),
                                end: format.date(item.employmentEndedAt),
                              })
                            : t("clinic.employment.since", { date: format.date(item.employmentStartedAt) })}
                        </span>
                      )}
                      {item.employmentPeriodCount > 1 && (
                        <span className="block text-xs text-muted-foreground">
                          {t("users.clinics.periods", {
                            count: item.employmentPeriodCount,
                            periods: format.number(item.employmentPeriodCount),
                          })}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      {item.lastLoginAt ? format.dateTime(item.lastLoginAt) : t("users.neverLoggedIn")}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}
