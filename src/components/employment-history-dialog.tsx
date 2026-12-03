import type { ParseKeys } from "i18next";
import { useTranslation } from "react-i18next";
import type { ClinicMemberDetail } from "@/gen/dental/v1/admin_pb";
import {
  EmploymentActor,
  EmploymentEventType,
  EmploymentStatus,
  type EmploymentEvent,
} from "@/gen/dental/v1/member_pb";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { Username } from "@/components/username";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Who caused an employment event, as the history names them. */
const ACTOR: Record<EmploymentActor, ParseKeys | null> = {
  [EmploymentActor.UNSPECIFIED]: null,
  [EmploymentActor.CLINIC_OWNER]: "clinic.employment.actor.clinicOwner",
  [EmploymentActor.EMPLOYEE]: "clinic.employment.actor.employee",
  [EmploymentActor.CLINIC_MEMBER]: "clinic.employment.actor.clinicMember",
  [EmploymentActor.SYSTEM]: "clinic.employment.actor.system",
};

/** Whether a member works at the clinic now (MemberService, "Employment"). */
export function EmploymentStatusBadge({ status }: { status: EmploymentStatus }) {
  const { t } = useTranslation();
  return status === EmploymentStatus.ENDED ? (
    <Badge variant="outline">{t("clinic.employment.ended")}</Badge>
  ) : (
    <Badge variant="secondary">{t("clinic.employment.active")}</Badge>
  );
}

/** One employment period: its start, and its end unless it is still going on. */
interface EmploymentPeriod {
  start?: EmploymentEvent;
  end?: EmploymentEvent;
}

/** The events (oldest first) as periods: each start opens one, each end closes the last one open. */
function toPeriods(events: readonly EmploymentEvent[]): EmploymentPeriod[] {
  const periods: EmploymentPeriod[] = [];
  for (const event of events) {
    const last = periods[periods.length - 1];
    if (event.type === EmploymentEventType.STARTED) periods.push({ start: event });
    else if (event.type === EmploymentEventType.ENDED) {
      // An end without a start recorded before it still shows, as a period of its own.
      if (last && !last.end) last.end = event;
      else periods.push({ end: event });
    }
  }
  return periods;
}

/**
 * Every start and end of one member's employment at a clinic, as periods, oldest
 * first. Read-only: the history is never changed, and administrators do not end or
 * restart anyone's employment.
 */
export function EmploymentHistoryDialog({
  member,
  events,
  onOpenChange,
}: {
  member: ClinicMemberDetail;
  events: readonly EmploymentEvent[];
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const name = member.user?.fullName || member.user?.username || t("common.empty");
  const periods = toPeriods(events);

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {t("clinic.employment.history.title", { name })}
            <EmploymentStatusBadge status={member.employmentStatus} />
          </DialogTitle>
          <DialogDescription>{t("clinic.employment.history.description")}</DialogDescription>
        </DialogHeader>

        {periods.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{t("clinic.employment.history.empty")}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("clinic.employment.history.started")}</TableHead>
                <TableHead>{t("clinic.employment.history.ended")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {periods.map(({ start, end }) => (
                <TableRow key={uuidToString((start ?? end)!.id)} className="align-top">
                  <TableCell>
                    {start ? (
                      <>
                        <span className="flex flex-wrap items-center gap-1">
                          {/* A restart: the member's employment had ended before. */}
                          {start.previousStatus === EmploymentStatus.ENDED && (
                            <Badge variant="secondary">{t("clinic.employment.history.restarted")}</Badge>
                          )}
                          <EventTime event={start} />
                        </span>
                        <EventActor event={start} />
                      </>
                    ) : (
                      t("common.empty")
                    )}
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {end ? (
                      <>
                        <EventTime event={end} />
                        <EventActor event={end} />
                        {end.reason && (
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {t("clinic.employment.history.reason", { reason: end.reason })}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-muted-foreground">{t("clinic.employment.history.ongoing")}</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  );
}

function EventTime({ event }: { event: EmploymentEvent }) {
  const format = useFormat();
  return <span className="font-medium">{format.dateTime(event.occurredAt)}</span>;
}

/** Who caused it: their part, and their account unless it is the system's or was deleted. */
function EventActor({ event }: { event: EmploymentEvent }) {
  const { t } = useTranslation();
  const roleKey = ACTOR[event.actorType];
  const role = roleKey ? t(roleKey) : null;
  const { actor } = event;
  if (!role && !actor) return null;
  return (
    <span
      className="block text-xs text-muted-foreground"
      title={event.actorType === EmploymentActor.SYSTEM ? t("clinic.employment.actor.systemHint") : undefined}
    >
      {role && t("clinic.employment.history.by", { actor: role })}
      {actor && (
        <>
          {role && " · "}
          {actor.fullName || <Username username={actor.username} />}
        </>
      )}
    </span>
  );
}
