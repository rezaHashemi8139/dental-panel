import { useState } from "react";
import { getRouteApi, Link, useCanGoBack, useRouter } from "@tanstack/react-router";
import { AlertTriangleIcon, ArrowLeftIcon, SearchXIcon, WalletIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { hasReason } from "@/api/errors";
import type { GetClinicResponse } from "@/gen/dental/v1/admin_pb";
import type { EmploymentEvent } from "@/gen/dental/v1/member_pb";
import { useFormat } from "@/lib/format";
import { fromPersonIdentity } from "@/lib/identity";
import { uuidFromString, uuidToString } from "@/lib/uuid";
import { AiAdjustmentDialog } from "@/components/ai-adjustment-dialog";
import { ClinicFacts, DevicesTable, MembersTable } from "@/components/clinic-details";
import { Detail } from "@/components/detail";
import { EmploymentHistoryDialog } from "@/components/employment-history-dialog";
import { ListEmpty, ListPage } from "@/components/list-page";
import { Username } from "@/components/username";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const clinicRoute = getRouteApi("/app/clinics/$clinicId");

/** ?member=… (a member's UUID): whose employment history is open; none when closed. */
export interface ClinicSearch {
  member?: string;
}

export function parseClinicSearch(search: Record<string, unknown>): ClinicSearch {
  const { member } = search;
  return { member: typeof member === "string" && uuidFromString(member) ? member.toLowerCase() : undefined };
}

export interface ClinicData {
  /** Null when there is no such clinic. */
  clinic: GetClinicResponse | null;
  /** The employment history open (?member=…), oldest first; null when none is or that account never worked here. */
  history: { userId: string; events: EmploymentEvent[] } | null;
}

/** Data of /clinics/$clinicId (src/router.tsx). */
export async function loadClinic(clinicId: string, search: ClinicSearch): Promise<ClinicData> {
  const id = uuidFromString(clinicId);
  if (!id) return { clinic: null, history: null };
  const userId = search.member && uuidFromString(search.member);
  const [clinic, events] = await Promise.all([
    adminClient.getClinic({ id }).catch((error: unknown) => {
      if (hasReason(error, "clinic_not_found")) return null;
      throw error;
    }),
    userId
      ? adminClient
          .listClinicEmploymentHistory({ clinicId: id, userId })
          .then((response) => response.events)
          .catch((error: unknown) => {
            // The account never worked at this clinic, or there is no such clinic (shown as such).
            if (hasReason(error, "user_not_found") || hasReason(error, "clinic_not_found")) return null;
            throw error;
          })
      : null,
  ]);
  return { clinic, history: search.member && events ? { userId: search.member, events } : null };
}

/**
 * One clinic in full: its details, its owner with the subscription in force now, every
 * member with their employment (and one member's employment history, read-only), and
 * every device. The limit flags are the ones Login checks now, so a device marked
 * beyond the limit really cannot log in. Opened from anywhere a clinic is shown, so
 * "back" is the browser's.
 */
export function ClinicPage() {
  const { clinic: data, history } = clinicRoute.useLoaderData();
  const { t } = useTranslation();
  const router = useRouter();
  const navigate = clinicRoute.useNavigate();
  const canGoBack = useCanGoBack();
  const [toppingUp, setToppingUp] = useState(false);

  const back = canGoBack && (
    <Button variant="ghost" size="sm" onClick={() => router.history.back()}>
      <ArrowLeftIcon className="rtl:rotate-180" data-icon="inline-start" />
      {t("clinic.back")}
    </Button>
  );

  if (!data?.clinic) {
    return (
      <ListPage>
        {back && <div>{back}</div>}
        <Alert>
          <SearchXIcon />
          <AlertDescription>{t("clinic.notFound")}</AlertDescription>
        </Alert>
      </ListPage>
    );
  }

  const { clinic } = data;
  // The member whose employment history is open, if any.
  const historyMember =
    history && data.members.find((member) => member.user && uuidToString(member.user.id) === history.userId);
  return (
    <ListPage>
      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center gap-2">
            {clinic.name}
            {clinic.overClinicLimit && <Badge variant="destructive">{t("clinic.overLimit")}</Badge>}
          </CardTitle>
          <CardDescription>
            <span dir="ltr">{t("clinic.licenseNumber", { number: clinic.licenseNumber })}</span>
          </CardDescription>
          {back && <CardAction>{back}</CardAction>}
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <ClinicFacts clinic={clinic} maxDevices={data.maxDevicesPerClinic} />
          <div className="flex flex-wrap items-center gap-3">
            <Link
              to="/ai/usage"
              search={{ clinic: uuidToString(clinic.id) }}
              className="w-fit text-sm underline underline-offset-4"
            >
              {t("clinic.aiUsage")}
            </Link>
            {data.owner && (
              <Button variant="outline" size="sm" onClick={() => setToppingUp(true)}>
                <WalletIcon data-icon="inline-start" />
                {t("ai.account.topUp")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
      {toppingUp && data.owner && (
        // This clinic's own balance at first; the owner's shared one can still be chosen.
        <AiAdjustmentDialog
          ownerId={data.owner.id}
          ownerName={data.owner.fullName}
          canGrantTrial={false}
          topUp
          clinics={[{ id: clinic.id, name: clinic.name }]}
          clinicId={clinic.id}
          onOpenChange={(open) => !open && setToppingUp(false)}
        />
      )}

      <OwnerCard data={data} />

      <Card>
        <CardHeader>
          <CardTitle>{t("clinic.members.title")}</CardTitle>
          <CardDescription>{t("clinic.members.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {data.members.length === 0 ? (
            <ListEmpty>{t("clinic.members.empty")}</ListEmpty>
          ) : (
            <MembersTable clinicId={uuidToString(clinic.id)} members={data.members} />
          )}
        </CardContent>
      </Card>
      {historyMember && history && (
        <EmploymentHistoryDialog
          member={historyMember}
          events={history.events}
          // Replaced, like opening it, so the page's "back" still leaves the clinic.
          onOpenChange={(open) => !open && navigate({ search: {}, replace: true, resetScroll: false })}
        />
      )}

      <Card>
        <CardHeader>
          <CardTitle>{t("clinic.devices.title")}</CardTitle>
          <CardDescription>{t("clinic.devices.description")}</CardDescription>
        </CardHeader>
        <CardContent>
          {clinic.installations.length === 0 ? (
            <ListEmpty>{t("clinic.devices.empty")}</ListEmpty>
          ) : (
            <DevicesTable installations={clinic.installations} />
          )}
        </CardContent>
      </Card>
    </ListPage>
  );
}

/** Who owns the clinic, and the subscription in force now (its limits are the ones applied). */
function OwnerCard({ data }: { data: GetClinicResponse }) {
  const { t } = useTranslation();
  const format = useFormat();
  const code = fromPersonIdentity(data.ownerIdentity);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("clinic.owner.title")}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {!data.paidUntil && (
          <Alert variant="destructive">
            <AlertTriangleIcon />
            <AlertDescription>{t("clinic.owner.noSubscription")}</AlertDescription>
          </Alert>
        )}
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label={t("clinic.owner.name")}>
            <span className="flex flex-wrap items-center gap-2">
              {code ? (
                <Link to="/subscriptions" search={{ code }} className="underline-offset-4 hover:underline">
                  {data.owner?.fullName || code}
                </Link>
              ) : (
                data.owner?.fullName
              )}
              {data.ownerDisabled && <Badge variant="destructive">{t("subscriptions.user.disabled")}</Badge>}
            </span>
          </Detail>
          <Detail label={t("subscriptions.user.username")}>
            <Username username={data.owner?.username} />
          </Detail>
          <Detail label={t("subscriptions.user.identityCode")} ltr>
            {code ?? t("common.empty")}
          </Detail>
          <Detail label={t("subscriptions.user.phone")} ltr>
            {data.ownerPhone || t("common.empty")}
          </Detail>
          <Detail label={t("subscriptions.user.email")} ltr>
            {data.ownerEmail || t("common.empty")}
          </Detail>
          <Detail label={t("clinic.owner.subscription")}>
            {data.paidUntil ? t("clinic.owner.paidUntil", { date: format.dateTime(data.paidUntil) }) : t("users.noSubscription")}
          </Detail>
          {data.paidUntil && (
            <Detail label={t("clinic.owner.limits")}>
              {format.limits(data.maxClinics, data.maxDevicesPerClinic)}
            </Detail>
          )}
        </dl>
      </CardContent>
    </Card>
  );
}
