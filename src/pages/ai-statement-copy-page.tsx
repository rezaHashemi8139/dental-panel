import type { ReactNode } from "react";
import { getRouteApi, Link } from "@tanstack/react-router";
import { ArrowLeftIcon, DownloadIcon, PrinterIcon, SearchXIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { hasReason, unlessUnsupported } from "@/api/errors";
import type {
  AiClinicCopyGroup,
  AiClinicCopySummary,
  AiStatementClinicCopy,
  GetAiStatementClinicCopyResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { fromStatementStatus } from "@/lib/ai-statement";
import { downloadFile } from "@/lib/download";
import { useFormat } from "@/lib/format";
import { uuidFromString, uuidToString } from "@/lib/uuid";
import { AiNotAvailable } from "@/components/ai-not-available";
import { useAdjustmentLabel } from "@/components/ai-statement-status";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

const copyRoute = getRouteApi("/app/ai/statements/$statementId/copy");

/**
 * Data of /ai/statements/$statementId/copy (src/router.tsx): only the clinic copy, which the
 * server builds without cost, profit or anything else meant for administrators. Nothing
 * else is loaded here, so nothing else can end up on the paper.
 */
export async function loadAiStatementCopy(
  statementId: string,
): Promise<GetAiStatementClinicCopyResponse | "unsupported" | null> {
  const id = uuidFromString(statementId);
  if (!id) return null;
  try {
    return (await unlessUnsupported(adminClient.getAiStatementClinicCopy({ id }))) ?? "unsupported";
  } catch (error) {
    if (hasReason(error, "ai_statement_not_found")) return null;
    throw error;
  }
}

/** The statement as the clinic gets it: to print (or save as PDF), or as a CSV file. */
export function AiStatementCopyPage() {
  const { t } = useTranslation();
  const data = copyRoute.useLoaderData();
  const search = copyRoute.useSearch();
  const { statementId } = copyRoute.useParams();
  const response = data === "unsupported" ? null : data;

  return (
    <div className="flex w-full max-w-3xl flex-col gap-6 print:max-w-none">
      <div className="flex flex-wrap items-center gap-2 print:hidden">
        <Button variant="ghost" size="sm" asChild>
          <Link to="/ai/statements/$statementId" params={{ statementId }} search={search}>
            <ArrowLeftIcon className="rtl:rotate-180" data-icon="inline-start" />
            {t("ai.copy.back")}
          </Link>
        </Button>
        {response?.copy && (
          <>
            <Button size="sm" className="ms-auto" onClick={() => window.print()}>
              <PrinterIcon data-icon="inline-start" />
              {t("ai.copy.print")}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => downloadFile(response.csvFileName, response.csv, "text/csv;charset=utf-8")}
            >
              <DownloadIcon data-icon="inline-start" />
              {t("ai.copy.csv")}
            </Button>
          </>
        )}
      </div>

      {data === "unsupported" ? (
        <AiNotAvailable />
      ) : response?.copy?.summary ? (
        <Paper copy={response.copy} summary={response.copy.summary} />
      ) : (
        <Alert>
          <SearchXIcon />
          <AlertDescription>{t("ai.statement.notFound")}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}

/** White with black text in every theme: it is the sheet that gets printed. */
function Paper({ copy, summary }: { copy: AiStatementClinicCopy; summary: AiClinicCopySummary }) {
  const { t } = useTranslation();
  const format = useFormat();
  const labelOf = useAdjustmentLabel();
  const status = fromStatementStatus(summary.status);

  return (
    <article className="flex flex-col gap-6 rounded-xl bg-white p-8 text-sm text-neutral-950 ring-1 ring-neutral-200 print:box-decoration-clone print:rounded-none print:p-[15mm] print:ring-0 print:[page:paper]">
      <header className="flex items-start justify-between gap-6 border-b border-neutral-300 pb-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">{t("ai.copy.title")}</h2>
          <p>{summary.month && format.month(summary.month)}</p>
        </div>
        <div className="flex items-center gap-2 font-medium">
          <img src="/logo.svg" alt="" className="size-7" />
          {t("app.title")}
        </div>
      </header>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 print:grid-cols-3">
        <Fact label={t("ai.dimension.owner")}>{summary.ownerName}</Fact>
        <Fact label={t("ai.statement.number")}>
          {summary.number ? <span dir="ltr">{summary.number}</span> : t("common.empty")}
        </Fact>
        <Fact label={t("ai.statements.status")}>{status ? t(`ai.copy.status.${status}`) : t("common.empty")}</Fact>
        {summary.finalizedAt && (
          <Fact label={t("ai.statement.finalizedAt")}>{format.date(summary.finalizedAt)}</Fact>
        )}
        {summary.paidAt && <Fact label={t("ai.statement.paidAt")}>{format.date(summary.paidAt)}</Fact>}
      </dl>

      <Section title={t("ai.copy.byTask")} groups={copy.byTask} nameOf={(group) => taskName(group.label)} />
      <Section title={t("ai.copy.byClinic")} groups={copy.byClinic} nameOf={(group) => group.label} />
      <Section title={t("ai.copy.byUser")} groups={copy.byUser} nameOf={(group) => group.label} />

      <table className="w-full break-inside-avoid border-t border-neutral-300">
        <tbody>
          <Line label={t("ai.copy.charges")} amount={format.rials(copy.chargesRials)} />
          {copy.adjustments.map((adjustment, index) => (
            // One line per kind and month; they have no ID.
            <Line key={index} label={labelOf(adjustment)} amount={format.rials(adjustment.amountRials)} />
          ))}
          {copy.carriedToNextRials > 0n && (
            <Line label={t("ai.copy.carriedToNext")} amount={format.rials(copy.carriedToNextRials)} />
          )}
          <tr className="border-t-2 border-neutral-950 text-base font-semibold">
            <th scope="row" className="py-3 text-start">
              {t("ai.copy.totalDue")}
            </th>
            <td className="py-3 text-end">{format.rials(summary.totalDueRials)}</td>
          </tr>
        </tbody>
      </table>
      {(status === "draft" || status === "provisional") && <p className="text-xs">{t("ai.copy.provisional")}</p>}
      {status === "void" && <p className="font-medium">{t("ai.copy.void")}</p>}
    </article>
  );

  /** The server names the two kinds of request; their texts are here. */
  function taskName(name: string): string {
    if (name === "text_voice") return t("ai.copy.task.textVoice");
    if (name === "photos") return t("ai.copy.task.photos");
    return t("common.empty");
  }
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-neutral-600">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function Section({
  title,
  groups,
  nameOf,
}: {
  title: string;
  groups: AiClinicCopyGroup[];
  nameOf: (group: AiClinicCopyGroup) => string;
}) {
  const format = useFormat();
  if (groups.length === 0) return null;
  return (
    <section>
      <h3 className="mb-1 break-after-avoid font-semibold">{title}</h3>
      <table className="w-full">
        <tbody>
          {groups.map((group, index) => (
            <Line
              key={group.id.length > 0 ? uuidToString(group.id) : index}
              label={nameOf(group)}
              amount={format.rials(group.chargeRials)}
            />
          ))}
        </tbody>
      </table>
    </section>
  );
}

function Line({ label, amount }: { label: string; amount: string }) {
  return (
    <tr className="break-inside-avoid border-b border-neutral-200">
      <th scope="row" className="py-1.5 text-start font-normal">
        {label}
      </th>
      <td className="py-1.5 text-end">{amount}</td>
    </tr>
  );
}
