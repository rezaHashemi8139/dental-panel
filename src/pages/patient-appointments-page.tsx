import { getRouteApi, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, SearchXIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { hasReason } from "@/api/errors";
import type { ListPatientAppointmentsResponse } from "@/gen/dental/v1/admin_pb";
import { fromPersonIdentity } from "@/lib/identity";
import { uuidFromString } from "@/lib/uuid";
import { ListPage } from "@/components/list-page";
import { AppointmentsTable } from "@/components/patient-appointments";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const patientAppointmentsRoute = getRouteApi("/app/patients/$patientId/appointments");

/**
 * Data of /patients/$patientId/appointments (src/router.tsx); null when there is no such
 * patient. The server logs every load as a view of the patient's appointments.
 */
export async function loadPatientAppointments(patientId: string): Promise<ListPatientAppointmentsResponse | null> {
  const id = uuidFromString(patientId);
  if (!id) return null;
  return adminClient.listPatientAppointments({ id }).catch((error: unknown) => {
    if (hasReason(error, "patient_not_found")) return null;
    throw error;
  });
}

/**
 * One patient's appointments from every clinic, cancelled ones included: when, where
 * (clinic and computer), with which doctor, who booked each and who changed it last.
 * "Back" is the browser's.
 */
export function PatientAppointmentsPage() {
  const data = patientAppointmentsRoute.useLoaderData();
  const { patientId } = patientAppointmentsRoute.useParams();
  const { t } = useTranslation();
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
  return (
    <ListPage>
      <Card>
        <CardHeader>
          <CardTitle>
            {t("patient.appointments.title")}
            {" · "}
            {/* The patient's page: their details and medical alerts. */}
            <Link to="/patients/$patientId" params={{ patientId }} className="underline-offset-4 hover:underline">
              {patient.firstName} {patient.lastName}
            </Link>
          </CardTitle>
          <CardDescription>
            <span dir="ltr">{code ?? t("common.empty")}</span>
            <span className="block">{t("patient.appointments.description")}</span>
          </CardDescription>
          {back && <CardAction>{back}</CardAction>}
        </CardHeader>
        <CardContent>
          <AppointmentsTable records={data.appointments} />
        </CardContent>
      </Card>
    </ListPage>
  );
}
