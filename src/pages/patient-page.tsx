import { getRouteApi, useCanGoBack, useRouter } from "@tanstack/react-router";
import { cn } from "cn";
import { ArrowLeftIcon, SearchXIcon, ShieldAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { hasReason } from "@/api/errors";
import type { GetPatientResponse } from "@/gen/dental/v1/admin_pb";
import { Gender } from "@/gen/dental/v1/patient_pb";
import { ageInYears, parseBirthDate } from "@/lib/birth-date";
import { useFormat } from "@/lib/format";
import { fromPersonIdentity } from "@/lib/identity";
import { hasCriticalAlert } from "@/lib/medical-alerts";
import { uuidFromString } from "@/lib/uuid";
import { Detail } from "@/components/detail";
import { ListPage } from "@/components/list-page";
import { AlertLogTable, CurrentAlertsTable } from "@/components/medical-alerts";
import { PatientAppointmentsLink } from "@/components/patient-appointments";
import { PatientTreatmentsLink } from "@/components/patient-treatments";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { BloodTypeLabel, GENDER_KEYS } from "@/pages/patients-page";

const patientRoute = getRouteApi("/app/patients/$patientId");

/** Data of /patients/$patientId (src/router.tsx); null when there is no such patient. */
export async function loadPatient(patientId: string): Promise<GetPatientResponse | null> {
  const id = uuidFromString(patientId);
  if (!id) return null;
  return adminClient.getPatient({ id }).catch((error: unknown) => {
    if (hasReason(error, "patient_not_found")) return null;
    throw error;
  });
}

/**
 * One patient: their details, the medical alerts that apply now, and every change
 * ever made to them (who, from which clinic and computer, when). Opened from the
 * patient list, so "back" is the browser's.
 */
export function PatientPage() {
  const data = patientRoute.useLoaderData();
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const canGoBack = useCanGoBack();

  const back = canGoBack && (
    <Button variant="ghost" size="sm" onClick={() => router.history.back()}>
      <ArrowLeftIcon className="rtl:rotate-180" data-icon="inline-start" />
      {t("patient.back")}
    </Button>
  );

  if (!data?.patient) {
    return (
      <ListPage>
        {back && <div>{back}</div>}
        <Alert>
          <SearchXIcon />
          <AlertDescription>{t("patient.notFound")}</AlertDescription>
        </Alert>
      </ListPage>
    );
  }

  const { patient } = data;
  const code = fromPersonIdentity(patient.identity);
  const age = ageInYears(patient.birthDate, new Date());
  const critical = hasCriticalAlert(data.medicalAlerts);
  return (
    <ListPage>
      <Card>
        <CardHeader>
          <CardTitle>
            {patient.firstName} {patient.lastName}
          </CardTitle>
          <CardDescription>
            <span dir="ltr">{code ?? t("common.empty")}</span>
          </CardDescription>
          <CardAction className="flex flex-wrap gap-2">
            <PatientTreatmentsLink patientId={patient.id} />
            <PatientAppointmentsLink patientId={patient.id} />
            {back}
          </CardAction>
        </CardHeader>
        <CardContent>
          <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Detail label={t("patients.columns.fatherName")}>{patient.fatherName || t("common.empty")}</Detail>
            <Detail label={t("patients.columns.phone")} ltr>
              {patient.phone || t("common.empty")}
            </Detail>
            <Detail label={t("patients.columns.landline")} ltr>
              {patient.landline || t("common.empty")}
            </Detail>
            <Detail label={t("patients.columns.email")} ltr>
              {patient.email || t("common.empty")}
            </Detail>
            <Detail label={t("patients.columns.birthDate")}>
              {format.date(parseBirthDate(patient.birthDate))}
              {age !== undefined && (
                <span className="text-muted-foreground"> {t("patient.age", { age: format.number(age) })}</span>
              )}
            </Detail>
            <Detail label={t("patients.columns.gender")}>
              {patient.gender === Gender.MALE || patient.gender === Gender.FEMALE
                ? t(GENDER_KEYS[patient.gender])
                : t("common.empty")}
            </Detail>
            <Detail label={t("patients.columns.bloodType")}>
              <BloodTypeLabel bloodType={patient.bloodType} />
            </Detail>
            <Detail label={t("patients.columns.clinics")}>{format.number(patient.clinicCount)}</Detail>
            <Detail label={t("patients.columns.treatments")}>{format.number(patient.treatmentCount)}</Detail>
            <Detail label={t("patients.columns.createdAt")}>{format.dateTime(patient.createdAt)}</Detail>
            <Detail label={t("patient.updatedAt")}>{format.dateTime(patient.updatedAt)}</Detail>
          </dl>
        </CardContent>
      </Card>

      <Card className={cn(critical && "ring-destructive/50")}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlertIcon className={cn("size-5", critical ? "text-destructive" : "text-muted-foreground")} />
            {t("patient.alerts.title")}
          </CardTitle>
          <CardDescription>{t("patient.alerts.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <CurrentAlertsTable records={data.medicalAlerts} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("patient.log.title")}</CardTitle>
          <CardDescription>{t("patient.log.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          <AlertLogTable records={data.medicalAlerts} />
        </CardContent>
      </Card>
    </ListPage>
  );
}
