import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { ClipboardListIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { TreatmentRecord } from "@/gen/dental/v1/patient_pb";
import { useFormat } from "@/lib/format";
import { parseToothCodes } from "@/lib/teeth";
import { uuidToString } from "@/lib/uuid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/**
 * Opens a patient's treatments page (/patients/$id/treatments). The server logs every
 * view of them, so it is a plain link: nothing is loaded before it is followed.
 */
export function PatientTreatmentsLink({ patientId }: { patientId: Uint8Array }) {
  const { t } = useTranslation();
  return (
    <Button variant="outline" size="sm" asChild>
      <Link to="/patients/$patientId/treatments" params={{ patientId: uuidToString(patientId) }}>
        <ClipboardListIcon data-icon="inline-start" />
        {t("patient.treatments.button")}
      </Link>
    </Button>
  );
}

/** Every treatment, deleted ones included, as the server orders them (latest performed first). */
export function TreatmentsTable({ records }: { records: readonly TreatmentRecord[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const empty = t("common.empty");

  if (records.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("patient.treatments.empty")}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("patient.treatments.columns.performedAt")}</TableHead>
          <TableHead>{t("patient.treatments.columns.tooth")}</TableHead>
          <TableHead>{t("patient.treatments.columns.procedure")}</TableHead>
          <TableHead>{t("patient.treatments.columns.clinic")}</TableHead>
          <TableHead>{t("patient.treatments.columns.performedBy")}</TableHead>
          <TableHead>{t("patient.treatments.columns.recordedBy")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {records.map((record) => {
          const { treatment } = record;
          if (!treatment) return null;
          const deleted = !!treatment.deletedAt;
          return (
            <TableRow key={uuidToString(treatment.id)} className={cn("align-top", deleted && "text-muted-foreground")}>
              <TableCell>{format.dateTime(treatment.performedAt)}</TableCell>
              <TableCell className="max-w-40 whitespace-normal">
                {/* FDI codes ("11,12,21") are spaced so they wrap; anything else, such as
                    free text from older versions, is shown as it is. */}
                <span dir="ltr">{(parseToothCodes(treatment.tooth)?.join(", ") ?? treatment.tooth) || empty}</span>
              </TableCell>
              <TableCell className="max-w-72 whitespace-normal">
                {/* The treatment type, with the procedure as optional extra detail. Older
                    treatments have no type, only a procedure. */}
                <span className={cn("block font-medium", deleted && "line-through")}>
                  {record.treatmentTypeName || treatment.procedure || empty}
                </span>
                {record.treatmentTypeName && treatment.procedure && (
                  <span className="block text-xs text-muted-foreground">{treatment.procedure}</span>
                )}
                {treatment.deletedAt && (
                  <span className="mt-1 flex flex-wrap items-center gap-1 text-xs">
                    <Badge variant="destructive">{t("patient.treatments.deleted")}</Badge>
                    {format.dateTime(treatment.deletedAt)}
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
                {/* The computer's name when the treatment was recorded. */}
                <span className="block text-xs text-muted-foreground">
                  {treatment.recordedInstallationName ? (
                    <span dir="ltr">{treatment.recordedInstallationName}</span>
                  ) : (
                    t("patient.treatments.unknownDevice")
                  )}
                </span>
              </TableCell>
              <TableCell>
                <Account
                  name={record.performedByName}
                  username={record.performedByUsername}
                  fallback={treatment.performedBy.length > 0 ? t("patient.log.unknownUser") : empty}
                />
              </TableCell>
              <TableCell>
                <Account
                  name={record.recordedByName}
                  username={record.recordedByUsername}
                  fallback={t("patient.log.unknownUser")}
                />
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** An account's current full name and username, or `fallback` when the server knows neither. */
export function Account({ name, username, fallback }: { name: string; username: string; fallback: string }) {
  return (
    <>
      <span className="block font-medium">{name || username || fallback}</span>
      {name && username && (
        <span className="block text-xs text-muted-foreground">
          <span dir="ltr">{username}</span>
        </span>
      )}
    </>
  );
}
