import { getRouteApi, Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { unlessUnsupported } from "@/api/errors";
import type { ListAiStatementsResponse } from "@/gen/dental/v1/admin_ai_pb";
import { allMonths, monthToString } from "@/lib/ai-month";
import { STATEMENT_STATUSES, toStatementStatus, type AiStatementsSearch } from "@/lib/ai-statement";
import { useFormat } from "@/lib/format";
import { PAGE_SIZE } from "@/lib/pagination";
import { uuidToString } from "@/lib/uuid";
import { AiMonthSelect } from "@/components/ai-month-select";
import { AiNotAvailable } from "@/components/ai-not-available";
import { StatementStatus } from "@/components/ai-statement-status";
import { ListEmpty, ListFilters, ListPage, ListResults } from "@/components/list-page";
import { ListPagination } from "@/components/list-pagination";
import { ListSearch } from "@/components/list-search";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const statementsRoute = getRouteApi("/app/ai/statements");

const monthOf = (search: AiStatementsSearch) => allMonths().find((month) => monthToString(month) === search.month);

export interface AiStatementsData {
  search: AiStatementsSearch;
  /** Null while the server does not have it yet. */
  statements: ListAiStatementsResponse | null;
}

/** Data of /ai/statements (src/router.tsx): one page of the owners' monthly statements, newest month first. */
export async function loadAiStatements(search: AiStatementsSearch): Promise<AiStatementsData> {
  const statements = await unlessUnsupported(
    adminClient.listAiStatements({
      month: monthOf(search),
      status: toStatementStatus(search.status),
      query: search.q ?? "",
      page: search.page ?? 1,
      pageSize: PAGE_SIZE,
    }),
  );
  return { search, statements };
}

export function AiStatementsPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const { search, statements } = statementsRoute.useLoaderData();
  const query = search.q ?? "";
  const filtered = !!(search.month || search.status || search.q);

  return (
    <ListPage>
      <ListFilters title={t("ai.statements.title")} description={t("ai.statements.description")}>
        <div className="flex flex-wrap items-center gap-4">
          <AiMonthSelect month={monthOf(search)} withAll />
          <div className="min-w-72 grow">
            <ListSearch
              key={query}
              query={query}
              label={t("ai.statements.search")}
              placeholder={t("ai.statements.search")}
            />
          </div>
        </div>
        <nav aria-label={t("ai.statements.status")} className="flex flex-wrap gap-1">
          {[undefined, ...STATEMENT_STATUSES].map((status) => (
            <Button key={status ?? "all"} asChild size="sm" variant={status === search.status ? "secondary" : "ghost"}>
              <Link
                to="/ai/statements"
                search={{ ...search, status, page: undefined }}
                aria-current={status === search.status ? "page" : undefined}
              >
                {status ? t(`ai.statementStatus.${status}`) : t("ai.all")}
              </Link>
            </Button>
          ))}
        </nav>
      </ListFilters>

      {!statements ? (
        <AiNotAvailable />
      ) : (
        <ListResults
          footer={
            statements.totalCount > 0 && (
              <ListPagination
                page={search.page ?? 1}
                total={statements.totalCount}
                shown={statements.items.length}
              />
            )
          }
        >
          {statements.items.length === 0 ? (
            <ListEmpty>{t(filtered ? "ai.statements.noResults" : "ai.statements.empty")}</ListEmpty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("ai.dimension.owner")}</TableHead>
                  <TableHead>{t("ai.month")}</TableHead>
                  <TableHead>{t("ai.statements.status")}</TableHead>
                  <TableHead>{t("ai.statement.totalDue")}</TableHead>
                  <TableHead>{t("ai.statement.number")}</TableHead>
                  <TableHead>{t("ai.statement.finalizedAt")}</TableHead>
                  <TableHead>{t("ai.statement.paidAt")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {statements.items.map((item) => (
                  <TableRow key={uuidToString(item.id)}>
                    <TableCell className="font-medium">
                      <Link
                        to="/ai/statements/$statementId"
                        params={{ statementId: uuidToString(item.id) }}
                        search={search}
                        className="underline-offset-4 hover:underline"
                      >
                        {item.ownerName || t("common.empty")}
                      </Link>
                    </TableCell>
                    <TableCell>{item.month ? format.month(item.month) : t("common.empty")}</TableCell>
                    <TableCell>
                      <StatementStatus status={item.status} />
                    </TableCell>
                    <TableCell>{format.rials(item.totalDueRials)}</TableCell>
                    <TableCell>
                      <span dir="ltr">{item.number || t("common.empty")}</span>
                    </TableCell>
                    <TableCell>{format.date(item.finalizedAt)}</TableCell>
                    <TableCell>{format.date(item.paidAt)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </ListResults>
      )}
    </ListPage>
  );
}
