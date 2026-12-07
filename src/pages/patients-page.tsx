import { getRouteApi, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { PatientListItem } from "@/gen/dental/v1/admin_pb";
import { BloodType, Gender } from "@/gen/dental/v1/patient_pb";
import { ageInYears, parseBirthDate } from "@/lib/birth-date";
import { useFormat } from "@/lib/format";
import { fromPersonIdentity } from "@/lib/identity";
import { PAGE_SIZE, parsePage, parseQuery } from "@/lib/pagination";
import { uuidToString } from "@/lib/uuid";
import { ListEmpty, ListFilters, ListPage, ListResults } from "@/components/list-page";
import { ListPagination } from "@/components/list-pagination";
import { ListSearch } from "@/components/list-search";
import { PatientAppointmentsLink } from "@/components/patient-appointments";
import { PatientTreatmentsLink } from "@/components/patient-treatments";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const patientsRoute = getRouteApi("/app/patients");

/** ?q=… (name, identification code, phone, landline or email) and ?page=… (none for the first). */
export interface PatientsSearch {
  q?: string;
  page?: number;
}

export function parsePatientsSearch(search: Record<string, unknown>): PatientsSearch {
  return { q: parseQuery(search.q), page: parsePage(search.page) };
}

export interface PatientsData {
  query: string;
  page: number;
  patients: PatientListItem[];
  /** Matching patients on every page. */
  total: number;
}

/** Data of /patients (src/router.tsx), one page, newest first. */
export async function loadPatients(search: PatientsSearch): Promise<PatientsData> {
  const query = search.q ?? "";
  const page = search.page ?? 1;
  const response = await adminClient.listPatients({ query, page, pageSize: PAGE_SIZE });
  return { query, page, patients: response.patients, total: response.totalCount };
}

export const GENDER_KEYS = {
  [Gender.MALE]: "patients.gender.male",
  [Gender.FEMALE]: "patients.gender.female",
} as const;

/**
 * Blood types as the same symbols in every language (U+2212 minus sign). Like a phone
 * number, they are data, not text to translate, so they are not in src/locales.
 */
const BLOOD_TYPE_SYMBOLS: Partial<Record<BloodType, string>> = {
  [BloodType.A_POSITIVE]: "A+",
  [BloodType.A_NEGATIVE]: "A−",
  [BloodType.B_POSITIVE]: "B+",
  [BloodType.B_NEGATIVE]: "B−",
  [BloodType.AB_POSITIVE]: "AB+",
  [BloodType.AB_NEGATIVE]: "AB−",
  [BloodType.O_POSITIVE]: "O+",
  [BloodType.O_NEGATIVE]: "O−",
};

/** A patient's blood type as a symbol such as "A+", or the empty mark when not recorded. */
export function BloodTypeLabel({ bloodType }: { bloodType: BloodType }) {
  const { t } = useTranslation();
  const symbol = BLOOD_TYPE_SYMBOLS[bloodType];
  if (!symbol) return t("common.empty");
  // Symbols such as "A+" keep their order in right-to-left text.
  return <bdi dir="ltr">{symbol}</bdi>;
}

export function PatientsPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const { query, page, patients, total } = patientsRoute.useLoaderData();
  const today = new Date();

  return (
    <ListPage>
      <ListFilters title={t("patients.title")} description={t("patients.description")}>
        <ListSearch
          key={query}
          query={query}
          label={t("patients.search.label")}
          placeholder={t("patients.search.placeholder")}
        />
      </ListFilters>

      <ListResults footer={total > 0 && <ListPagination page={page} total={total} shown={patients.length} />}>
        {patients.length === 0 ? (
          <ListEmpty>{t(query ? "patients.noResults" : "patients.empty")}</ListEmpty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("patients.columns.patient")}</TableHead>
                <TableHead>{t("patients.columns.identityCode")}</TableHead>
                <TableHead>{t("patients.columns.phone")}</TableHead>
                <TableHead>{t("patients.columns.landline")}</TableHead>
                <TableHead>{t("patients.columns.email")}</TableHead>
                <TableHead>{t("patients.columns.birthDate")}</TableHead>
                <TableHead>{t("patients.columns.age")}</TableHead>
                <TableHead>{t("patients.columns.gender")}</TableHead>
                <TableHead>{t("patients.columns.bloodType")}</TableHead>
                <TableHead>{t("patients.columns.clinics")}</TableHead>
                <TableHead>{t("patients.columns.treatments")}</TableHead>
                <TableHead>{t("patients.columns.medicalAlerts")}</TableHead>
                <TableHead>{t("patients.columns.createdAt")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {patients.map((patient) => {
                const age = ageInYears(patient.birthDate, today);
                return (
                  <TableRow key={uuidToString(patient.id)}>
                    <TableCell>
                      {/* Their medical alerts and every change to them. */}
                      <Link
                        to="/patients/$patientId"
                        params={{ patientId: uuidToString(patient.id) }}
                        className="font-medium underline-offset-4 hover:underline"
                      >
                        {patient.firstName} {patient.lastName}
                      </Link>
                      {/* Under the name rather than in a column of its own: the table is already wide. */}
                      {patient.fatherName && (
                        <span className="block text-xs text-muted-foreground">
                          {t("patients.fatherName", { name: patient.fatherName })}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <span dir="ltr">{fromPersonIdentity(patient.identity) ?? t("common.empty")}</span>
                    </TableCell>
                    <TableCell>
                      <span dir="ltr">{patient.phone || t("common.empty")}</span>
                    </TableCell>
                    <TableCell>
                      <span dir="ltr">{patient.landline || t("common.empty")}</span>
                    </TableCell>
                    <TableCell>
                      <span dir="ltr">{patient.email || t("common.empty")}</span>
                    </TableCell>
                    <TableCell>{format.date(parseBirthDate(patient.birthDate))}</TableCell>
                    <TableCell>{age === undefined ? t("common.empty") : format.number(age)}</TableCell>
                    <TableCell>
                      {patient.gender === Gender.MALE || patient.gender === Gender.FEMALE
                        ? t(GENDER_KEYS[patient.gender])
                        : t("common.empty")}
                    </TableCell>
                    <TableCell>
                      <BloodTypeLabel bloodType={patient.bloodType} />
                    </TableCell>
                    <TableCell>{format.number(patient.clinicCount)}</TableCell>
                    <TableCell>{format.number(patient.treatmentCount)}</TableCell>
                    <TableCell
                      title={
                        patient.medicalAlertsUpdatedAt
                          ? t("patients.updatedAt", { time: format.dateTime(patient.medicalAlertsUpdatedAt) })
                          : undefined
                      }
                    >
                      {patient.medicalAlertCount > 0 ? (
                        <Badge variant="secondary">{format.number(patient.medicalAlertCount)}</Badge>
                      ) : (
                        <span className="text-muted-foreground">{format.number(0)}</span>
                      )}
                    </TableCell>
                    <TableCell title={t("patients.updatedAt", { time: format.dateTime(patient.updatedAt) })}>
                      {format.date(patient.createdAt)}
                    </TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-2">
                        <PatientTreatmentsLink patientId={patient.id} />
                        <PatientAppointmentsLink patientId={patient.id} />
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </ListResults>
    </ListPage>
  );
}
