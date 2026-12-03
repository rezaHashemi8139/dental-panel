import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { CalendarClockIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { AppointmentRecord } from "@/gen/dental/v1/patient_pb";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { Account } from "@/components/patient-treatments";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Opens a patient's appointments page (/patients/$id/appointments). The server logs every
 * view of them, so it is a plain link: nothing is loaded before it is followed.
 */
export function PatientAppointmentsLink({ patientId }: { patientId: Uint8Array }) {
  const { t } = useTranslation();
  return (
    <Button variant="outline" size="sm" asChild>
      <Link to="/patients/$patientId/appointments" params={{ patientId: uuidToString(patientId) }}>
        <CalendarClockIcon data-icon="inline-start" />
        {t("patient.appointments.button")}
      </Link>
    </Button>
  );
}

/**
 * Every appointment, cancelled ones included (deleted_at set), as the server orders
 * them (latest scheduled first).
 */
export function AppointmentsTable({ records }: { records: readonly AppointmentRecord[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const empty = t("common.empty");
  const unknown = t("patient.log.unknownUser");

  if (records.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("patient.appointments.empty")}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("patient.appointments.columns.scheduledAt")}</TableHead>
          <TableHead>{t("patient.appointments.columns.clinic")}</TableHead>
          <TableHead>{t("patient.appointments.columns.doctor")}</TableHead>
          <TableHead>{t("patient.appointments.columns.recordedBy")}</TableHead>
          <TableHead>{t("patient.appointments.columns.updatedBy")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((record) => {
          const { appointment } = record;
          if (!appointment) return null;
          const cancelled = !!appointment.deletedAt;
          return (
            <TableRow key={uuidToString(appointment.id)} className={cn("align-top", cancelled && "text-muted-foreground")}>
              <TableCell>
                <span className={cn("font-medium", cancelled && "line-through")}>
                  {format.dateTime(appointment.scheduledAt)}
                </span>
                {appointment.deletedAt && (
                  <span className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                    <Badge variant="destructive">{t("patient.appointments.cancelled")}</Badge>
                    {format.dateTime(appointment.deletedAt)}
                  </span>
                )}
              </TableCell>
              <TableCell>
                {record.clinicId.length === 16 ? (
                  <Link
                    to="/clinics/$clinicId"
                    params={{ clinicId: uuidToString(record.clinicId) }}
                    title={t("clinic.open")}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {record.clinicName || empty}
                  </Link>
                ) : (
                  <span className="font-medium">{record.clinicName || empty}</span>
                )}
                {record.clinicCity && <span className="block text-xs text-muted-foreground">{record.clinicCity}</span>}
                {/* The computer's name when the appointment was booked. */}
                <span className="block text-xs text-muted-foreground">
                  {record.recordedInstallationName ? (
                    <span dir="ltr">{record.recordedInstallationName}</span>
                  ) : (
                    t("patient.treatments.unknownDevice")
                  )}
                </span>
              </TableCell>
              <TableCell>
                <Account
                  name={record.doctorName}
                  username={record.doctorUsername}
                  fallback={appointment.doctorId.length > 0 ? unknown : empty}
                />
              </TableCell>
              <TableCell>
                <Account name={record.recordedByName} username={record.recordedByUsername} fallback={unknown} />
                {/* When the server first received it, by the server's clock. */}
                <span className="block text-xs text-muted-foreground">
                  {t("patient.appointments.receivedAt", { time: format.dateTime(record.createdAt) })}
                </span>
              </TableCell>
              <TableCell>
                <Account name={record.updatedByName} username={record.updatedByUsername} fallback={unknown} />
                <span className="block text-xs text-muted-foreground">{format.dateTime(appointment.updatedAt)}</span>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
