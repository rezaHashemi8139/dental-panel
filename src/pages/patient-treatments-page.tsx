import { getRouteApi, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { ArrowLeftIcon, SearchXIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { hasReason } from "@/api/errors";
import type { ListPatientTreatmentsResponse } from "@/gen/dental/v1/admin_pb";
import { fromPersonIdentity } from "@/lib/identity";
import { uuidFromString } from "@/lib/uuid";
import { ListPage } from "@/components/list-page";
import { TreatmentsTable } from "@/components/patient-treatments";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const patientTreatmentsRoute = getRouteApi("/app/patients/$patientId/treatments");

/**
 * Data of /patients/$patientId/treatments (src/router.tsx); null when there is no such
 * patient. The server logs every load as a view of the patient's treatments.
 */
export async function loadPatientTreatments(patientId: string): Promise<ListPatientTreatmentsResponse | null> {
  const id = uuidFromString(patientId);
  if (!id) return null;
  return adminClient.listPatientTreatments({ id }).catch((error: unknown) => {
    if (hasReason(error, "patient_not_found")) return null;
    throw error;
  });
}

/**
 * One patient's treatments from every clinic, deleted ones included: where, who
 * performed and who recorded each. Never their notes. "Back" is the browser's.
 */
export function PatientTreatmentsPage() {
  const data = patientTreatmentsRoute.useLoaderData();
  const { patientId } = patientTreatmentsRoute.useParams();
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
            {t("patient.treatments.title")}
            {" · "}
            {/* The patient's page: their details and medical alerts. */}
            <Link to="/patients/$patientId" params={{ patientId }} className="underline-offset-4 hover:underline">
              {patient.firstName} {patient.lastName}
            </Link>
          </CardTitle>
          <CardDescription>
            <span dir="ltr">{code ?? t("common.empty")}</span>
            <span className="block">{t("patient.treatments.description")}</span>
          </CardDescription>
          {back && <CardAction>{back}</CardAction>}
        </CardHeader>
        <CardContent>
          <TreatmentsTable records={data.treatments} />
        </CardContent>
      </Card>
    </ListPage>
  );
}
