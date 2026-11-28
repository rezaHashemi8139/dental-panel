import { Link } from "@tanstack/react-router";
import { cn } from "cn";
import { useTranslation } from "react-i18next";
import { MedicalAlertCategory, type MedicalAlertRecord, MedicalAlertSeverity } from "@/gen/dental/v1/patient_pb";
import { useFormat } from "@/lib/format";
import { type AlertLogEntry, alertLog, currentAlerts } from "@/lib/medical-alerts";
import { uuidToString } from "@/lib/uuid";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const CATEGORY_KEYS = {
  [MedicalAlertCategory.ALLERGY]: "patient.alerts.category.allergy",
  [MedicalAlertCategory.MEDICATION]: "patient.alerts.category.medication",
  [MedicalAlertCategory.CONDITION]: "patient.alerts.category.condition",
  [MedicalAlertCategory.NOTE]: "patient.alerts.category.note",
} as const;

const CHANGE_KEYS = {
  added: "patient.log.change.added",
  edited: "patient.log.change.edited",
  removed: "patient.log.change.removed",
} as const;

const FIELD_KEYS = {
  category: "patient.alerts.columns.category",
  severity: "patient.alerts.columns.severity",
  title: "patient.alerts.columns.title",
  details: "patient.alerts.columns.details",
} as const;

function CategoryLabel({ category }: { category: MedicalAlertCategory }) {
  const { t } = useTranslation();
  return category === MedicalAlertCategory.UNSPECIFIED ? t("common.empty") : t(CATEGORY_KEYS[category]);
}

/**
 * How each severity looks: the badge, and the start edge of a current alert's row.
 * The same as the desktop app's patient page (dental-desktop/src/pages/patient-page.tsx).
 */
const SEVERITY_STYLES = {
  [MedicalAlertSeverity.CRITICAL]: {
    key: "patient.alerts.severity.critical",
    badge: "destructive",
    badgeClass: undefined,
    edge: "border-s-destructive",
  },
  [MedicalAlertSeverity.WARNING]: {
    key: "patient.alerts.severity.warning",
    badge: "secondary",
    badgeClass: "bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200",
    edge: "border-s-amber-500",
  },
  [MedicalAlertSeverity.INFO]: {
    key: "patient.alerts.severity.info",
    badge: "secondary",
    badgeClass: "bg-sky-100 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200",
    edge: "border-s-sky-500",
  },
} as const;

function SeverityBadge({ severity }: { severity: MedicalAlertSeverity }) {
  const { t } = useTranslation();
  if (severity === MedicalAlertSeverity.UNSPECIFIED) return t("common.empty");
  const style = SEVERITY_STYLES[severity];
  return (
    <Badge variant={style.badge} className={style.badgeClass}>
      {t(style.key)}
    </Badge>
  );
}

/** Free text as typed, in full: line breaks kept, and wrapped (even long words) instead of widening the table. */
function Details({ text }: { text: string }) {
  const { t } = useTranslation();
  return text ? (
    <span className="block max-w-md whitespace-pre-wrap wrap-anywhere">{text}</span>
  ) : (
    <span className="text-muted-foreground">{t("common.empty")}</span>
  );
}

/** An alert's title, in full, wrapped like Details. */
function Title({ text }: { text: string }) {
  return <span className="block max-w-xs font-medium whitespace-normal wrap-anywhere">{text}</span>;
}

/** The first 8 hex digits of a version's id: enough to tell versions apart on one page. */
function shortId(id: Uint8Array): string {
  return uuidToString(id).slice(0, 8);
}

function versionElementId(id: Uint8Array): string {
  return `alert-version-${uuidToString(id)}`;
}

/**
 * Who recorded a version, and where: the account, the clinic (its page, which says
 * so if the clinic was deleted since) and the computer. Names as they were then.
 */
function Source({ record }: { record: MedicalAlertRecord }) {
  const { t } = useTranslation();
  return (
    <>
      <span className="block font-medium">{record.recordedByName || t("patient.log.unknownUser")}</span>
      {record.recordedByUsername && (
        <span className="block text-xs text-muted-foreground">
          <span dir="ltr">{record.recordedByUsername}</span>
        </span>
      )}
      {/* No account by that id when it was received: the id itself is all there is. */}
      {!record.recordedByName && !record.recordedByUsername && record.alert && (
        <span className="block font-mono text-xs text-muted-foreground">
          <span dir="ltr">{uuidToString(record.alert.recordedBy)}</span>
        </span>
      )}
    </>
  );
}

function ClinicLink({ record }: { record: MedicalAlertRecord }) {
  const { t } = useTranslation();
  const name = record.clinicName || t("common.empty");
  return record.clinicId.length === 16 ? (
    <Link
      to="/clinics/$clinicId"
      params={{ clinicId: uuidToString(record.clinicId) }}
      className="underline-offset-4 hover:underline"
    >
      {name}
    </Link>
  ) : (
    name
  );
}

/** The alerts that apply now, most severe first. */
export function CurrentAlertsTable({ records }: { records: readonly MedicalAlertRecord[] }) {
  const { t } = useTranslation();
  const format = useFormat();
  const current = currentAlerts(records);

  if (current.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("patient.alerts.empty")}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("patient.alerts.columns.title")}</TableHead>
          <TableHead>{t("patient.alerts.columns.category")}</TableHead>
          <TableHead>{t("patient.alerts.columns.severity")}</TableHead>
          <TableHead>{t("patient.alerts.columns.details")}</TableHead>
          <TableHead>{t("patient.alerts.columns.lastChange")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {current.map((record) => {
          const alert = record.alert;
          if (!alert) return null;
          return (
            <TableRow key={uuidToString(alert.entryId)}>
              <TableCell
                className={cn(
                  "border-s-4",
                  alert.severity !== MedicalAlertSeverity.UNSPECIFIED && SEVERITY_STYLES[alert.severity].edge,
                )}
              >
                <Title text={alert.title} />
              </TableCell>
              <TableCell>
                <CategoryLabel category={alert.category} />
              </TableCell>
              <TableCell>
                <SeverityBadge severity={alert.severity} />
              </TableCell>
              <TableCell>
                <Details text={alert.details} />
              </TableCell>
              <TableCell>
                {format.dateTime(alert.recordedAt)}
                <span className="block text-xs text-muted-foreground">
                  {t("patient.alerts.changedBy", {
                    name: record.recordedByName || t("patient.log.unknownUser"),
                    clinic: record.clinicName || t("common.empty"),
                  })}
                </span>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

/** Every version of every alert, latest first: what changed, who, where and when. */
export function AlertLogTable({ records }: { records: readonly MedicalAlertRecord[] }) {
  const { t } = useTranslation();
  const log = alertLog(records);

  if (log.length === 0) {
    return <p className="text-sm text-muted-foreground">{t("patient.log.empty")}</p>;
  }
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{t("patient.log.columns.time")}</TableHead>
          <TableHead>{t("patient.log.columns.version")}</TableHead>
          <TableHead>{t("patient.log.columns.change")}</TableHead>
          <TableHead>{t("patient.alerts.columns.title")}</TableHead>
          <TableHead>{t("patient.alerts.columns.severity")}</TableHead>
          <TableHead>{t("patient.alerts.columns.details")}</TableHead>
          <TableHead>{t("patient.log.columns.recordedBy")}</TableHead>
          <TableHead>{t("patient.log.columns.clinic")}</TableHead>
          <TableHead>{t("patient.log.columns.device")}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {log.map((entry) => (
          <AlertLogRow key={uuidToString(entry.record.alert?.id ?? new Uint8Array())} entry={entry} />
        ))}
      </TableBody>
    </Table>
  );
}

function AlertLogRow({ entry }: { entry: AlertLogEntry }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { record, change, changed, concurrent } = entry;
  const alert = record.alert;
  if (!alert) return null;

  return (
    <TableRow
      id={versionElementId(alert.id)}
      // Focused when another row's "replaces" link points here.
      tabIndex={-1}
      className={cn("scroll-mt-4 outline-none focus:bg-muted", change === "removed" && "text-muted-foreground")}
    >
      <TableCell>
        {format.dateTime(alert.recordedAt)}
        {/* Recorded offline, it may reach the server much later. */}
        <span className="block text-xs text-muted-foreground">
          {t("patient.log.receivedAt", { time: format.dateTime(record.receivedAt) })}
        </span>
      </TableCell>
      <TableCell>
        <span dir="ltr" className="font-mono text-xs" title={uuidToString(alert.id)}>
          {shortId(alert.id)}
        </span>
        {alert.replacesId.length > 0 && (
          <span className="block text-xs text-muted-foreground">
            {t("patient.log.replaces")}{" "}
            <button
              type="button"
              dir="ltr"
              className="font-mono underline underline-offset-4"
              title={uuidToString(alert.replacesId)}
              onClick={() => showVersion(alert.replacesId)}
            >
              {shortId(alert.replacesId)}
            </button>
          </span>
        )}
      </TableCell>
      <TableCell>
        <span className="flex flex-wrap items-center gap-1">
          <Badge variant={change === "removed" ? "destructive" : change === "added" ? "default" : "secondary"}>
            {t(CHANGE_KEYS[change])}
          </Badge>
          {concurrent && <Badge variant="outline">{t("patient.log.concurrent")}</Badge>}
        </span>
        {changed.length > 0 && (
          <span className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
            {t("patient.log.changedFields")}
            {changed.map((field) => (
              <Badge key={field} variant="outline">
                {t(FIELD_KEYS[field])}
              </Badge>
            ))}
          </span>
        )}
      </TableCell>
      <TableCell>
        <Title text={alert.title} />
        <span className="block text-xs text-muted-foreground">
          <CategoryLabel category={alert.category} />
        </span>
      </TableCell>
      <TableCell>
        <SeverityBadge severity={alert.severity} />
      </TableCell>
      <TableCell>
        <Details text={alert.details} />
      </TableCell>
      <TableCell>
        <Source record={record} />
      </TableCell>
      <TableCell>
        <ClinicLink record={record} />
      </TableCell>
      <TableCell>
        {record.installationName ? (
          <span dir="ltr">{record.installationName}</span>
        ) : record.installationId.length > 0 ? (
          <span dir="ltr" className="font-mono text-xs">
            {uuidToString(record.installationId)}
          </span>
        ) : (
          t("common.empty")
        )}
      </TableCell>
    </TableRow>
  );
}

/**
 * Scrolls to a version's row and highlights it. Not a #hash link: changing the URL
 * would make the router load the page again.
 */
function showVersion(id: Uint8Array) {
  const row = document.getElementById(versionElementId(id));
  if (!row) return;
  row.scrollIntoView({ behavior: "smooth", block: "center" });
  row.focus({ preventScroll: true });
}
