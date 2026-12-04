import { useState } from "react";
import { getRouteApi, Link, useRouter } from "@tanstack/react-router";
import { HistoryIcon, KeyRoundIcon, Trash2Icon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { hasReason } from "@/api/errors";
import type { UserClinic, UserListItem } from "@/gen/dental/v1/admin_pb";
import { ageInYears, parseBirthDate } from "@/lib/birth-date";
import { useFormat } from "@/lib/format";
import { fromPersonIdentity } from "@/lib/identity";
import { PAGE_SIZE, parsePage, parseQuery } from "@/lib/pagination";
import { uuidFromString, uuidToString } from "@/lib/uuid";
import { DeleteUserDialog } from "@/components/delete-user-dialog";
import { DoctorSwitch } from "@/components/doctor-switch";
import { ListEmpty, ListFilters, ListPage, ListResults } from "@/components/list-page";
import { ListPagination } from "@/components/list-pagination";
import { ListSearch } from "@/components/list-search";
import { ResetPasswordDialog } from "@/components/reset-password-dialog";
import { UserClinicsDialog } from "@/components/user-clinics-dialog";
import { Username } from "@/components/username";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const usersRoute = getRouteApi("/app/users");

/**
 * ?q=… (full name, username, identification code, phone or email), ?page=… (none for
 * the first) and ?user=… (an account's UUID): whose clinic history is open; none when closed.
 */
export interface UsersSearch {
  q?: string;
  page?: number;
  user?: string;
}

export function parseUsersSearch(search: Record<string, unknown>): UsersSearch {
  const { user } = search;
  return {
    q: parseQuery(search.q),
    page: parsePage(search.page),
    user: typeof user === "string" && uuidFromString(user) ? user.toLowerCase() : undefined,
  };
}

export interface UsersData {
  query: string;
  page: number;
  users: UserListItem[];
  /** Matching users on every page. */
  total: number;
  /** The clinic history open (?user=…); null when none is or there is no such account. */
  history: { userId: string; clinics: UserClinic[] } | null;
}

/** Data of /users (src/router.tsx), one page of desktop-app accounts (never admins), newest first. */
export async function loadUsers(search: UsersSearch): Promise<UsersData> {
  const query = search.q ?? "";
  const page = search.page ?? 1;
  const userId = search.user && uuidFromString(search.user);
  const [response, clinics] = await Promise.all([
    adminClient.listUsers({ query, page, pageSize: PAGE_SIZE }),
    userId
      ? adminClient
          .listUserClinics({ userId })
          .then((response) => response.clinics)
          .catch((error: unknown) => {
            // Deleted since the link was made: nothing to open.
            if (hasReason(error, "user_not_found")) return null;
            throw error;
          })
      : null,
  ]);
  return {
    query,
    page,
    users: response.users,
    total: response.totalCount,
    history: search.user && clinics ? { userId: search.user, clinics } : null,
  };
}

export function UsersPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const navigate = usersRoute.useNavigate();
  const { query, page, users, total, history } = usersRoute.useLoaderData();
  const [deleting, setDeleting] = useState<UserListItem | null>(null);
  const [resetting, setResetting] = useState<UserListItem | null>(null);
  const today = new Date();
  // The account whose clinic history is open, if it is on this page.
  const historyUser = history && users.find((item) => item.user && uuidToString(item.user.id) === history.userId)?.user;

  return (
    <ListPage>
      <ListFilters title={t("users.title")} description={t("users.description")}>
        <ListSearch
          key={query}
          query={query}
          label={t("users.search.label")}
          placeholder={t("users.search.placeholder")}
        />
      </ListFilters>

      <ListResults footer={total > 0 && <ListPagination page={page} total={total} shown={users.length} />}>
        {users.length === 0 ? (
          <ListEmpty>{t(query ? "users.noResults" : "users.empty")}</ListEmpty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("users.columns.name")}</TableHead>
                <TableHead>{t("users.columns.username")}</TableHead>
                <TableHead>{t("users.columns.identityCode")}</TableHead>
                <TableHead>{t("users.columns.phone")}</TableHead>
                <TableHead>{t("users.columns.email")}</TableHead>
                <TableHead>{t("users.columns.age")}</TableHead>
                <TableHead>{t("users.columns.doctor")}</TableHead>
                <TableHead>{t("users.columns.subscription")}</TableHead>
                <TableHead>{t("users.columns.ownedClinics")}</TableHead>
                <TableHead>{t("users.columns.memberClinics")}</TableHead>
                <TableHead>{t("users.columns.installations")}</TableHead>
                <TableHead>{t("users.columns.lastLogin")}</TableHead>
                <TableHead>{t("users.columns.createdAt")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((item) => {
                const { user } = item;
                if (!user) return null;
                const code = fromPersonIdentity(item.identity);
                const age = ageInYears(item.birthDate, today);
                return (
                  <TableRow key={uuidToString(user.id)} className={item.disabled ? "text-muted-foreground" : undefined}>
                    <TableCell>
                      <span className="flex flex-wrap items-center gap-2">
                        {/* The account's subscriptions, payments and clinics. */}
                        {code ? (
                          <Link
                            to="/subscriptions"
                            search={{ code }}
                            className="font-medium underline-offset-4 hover:underline"
                          >
                            {user.fullName || code}
                          </Link>
                        ) : (
                          <span className="font-medium">{user.fullName}</span>
                        )}
                        {item.disabled && <Badge variant="destructive">{t("users.disabled")}</Badge>}
                      </span>
                    </TableCell>
                    <TableCell>
                      <Username username={user.username} />
                    </TableCell>
                    <TableCell>
                      <span dir="ltr">{code ?? t("common.empty")}</span>
                    </TableCell>
                    <TableCell>
                      <span dir="ltr">{item.phone || t("common.empty")}</span>
                    </TableCell>
                    <TableCell>
                      <span dir="ltr">{item.email || t("common.empty")}</span>
                    </TableCell>
                    {/* The birth date itself on hover. */}
                    <TableCell title={age === undefined ? undefined : format.date(parseBirthDate(item.birthDate))}>
                      {age === undefined ? t("common.empty") : format.number(age)}
                    </TableCell>
                    <TableCell>
                      <DoctorSwitch user={user} isDoctor={item.isDoctor} medicalCode={item.medicalCode} />
                    </TableCell>
                    <TableCell>
                      {item.planName ? (
                        <>
                          <span className="font-medium">{item.planName}</span>
                          {item.paidUntil && (
                            <span className="block text-xs text-muted-foreground">
                              {t("users.paidUntil", { date: format.date(item.paidUntil) })}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-muted-foreground">{t("users.noSubscription")}</span>
                      )}
                    </TableCell>
                    <TableCell>{format.number(item.ownedClinicCount)}</TableCell>
                    <TableCell>{format.number(item.memberClinicCount)}</TableCell>
                    {/* Active devices (holding a slot), across the clinics the account owns. */}
                    <TableCell>{format.number(item.installationCount)}</TableCell>
                    <TableCell>
                      {item.lastLoginAt ? format.dateTime(item.lastLoginAt) : t("users.neverLoggedIn")}
                    </TableCell>
                    <TableCell>{format.date(item.createdAt)}</TableCell>
                    <TableCell>
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="outline"
                          size="icon-sm"
                          title={t("users.clinics.button")}
                          aria-label={t("users.clinics.button")}
                          asChild
                        >
                          <Link
                            to="."
                            search={(prev) => ({ ...prev, user: uuidToString(user.id) })}
                            // Not a page of its own: "back" still leaves the list, which stays where it was.
                            replace
                            resetScroll={false}
                          >
                            <HistoryIcon />
                          </Link>
                        </Button>
                        {/* Neither until the person signs up (no username): there is no login to reset, and
                            an account a clinic created for its patient or staff is not deleted from here. */}
                        {user.username && (
                          <>
                            <Button
                              variant="outline"
                              size="icon-sm"
                              title={t("users.resetPassword.button")}
                              aria-label={t("users.resetPassword.button")}
                              onClick={() => setResetting(item)}
                            >
                              <KeyRoundIcon />
                            </Button>
                            <Button
                              variant="destructive"
                              size="icon-sm"
                              title={t("users.delete.button")}
                              aria-label={t("users.delete.button")}
                              onClick={() => setDeleting(item)}
                            >
                              <Trash2Icon />
                            </Button>
                          </>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </ListResults>

      {historyUser && history && (
        <UserClinicsDialog
          user={historyUser}
          clinics={history.clinics}
          // Replaced, like opening it, so "back" still leaves the list.
          onOpenChange={(open) =>
            !open && navigate({ search: (prev) => ({ ...prev, user: undefined }), replace: true, resetScroll: false })
          }
        />
      )}

      {deleting?.user && (
        <DeleteUserDialog
          user={deleting.user}
          ownedClinicCount={deleting.ownedClinicCount}
          onDeleted={() => router.invalidate({ sync: true })}
          onOpenChange={(open) => !open && setDeleting(null)}
        />
      )}

      {resetting?.user && (
        <ResetPasswordDialog
          user={resetting.user}
          disabled={resetting.disabled}
          onOpenChange={(open) => !open && setResetting(null)}
        />
      )}
    </ListPage>
  );
}
