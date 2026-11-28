import { type MedicalAlert, type MedicalAlertRecord, MedicalAlertSeverity } from "@/gen/dental/v1/patient_pb";
import { uuidToString } from "@/lib/uuid";

/** How a version changed its alert. */
export type AlertChange = "added" | "edited" | "removed";

/** The fields of an alert an edit can change, as named in the change log. */
export type AlertField = "category" | "severity" | "title" | "details";

/** One version as the change log shows it. */
export interface AlertLogEntry {
  record: MedicalAlertRecord;
  change: AlertChange;
  /** For an edit, what differs from the version it replaces (when that one is known). */
  changed: AlertField[];
  /** Another version replaces the same one: edited on two computers at the same time. */
  concurrent: boolean;
}

/** A version with its alert, as every function here needs it. */
interface Version {
  record: MedicalAlertRecord;
  alert: MedicalAlert;
  key: string;
  /** Position in the server's order (latest recorded_at first, ties: larger id first). */
  index: number;
}

function versions(records: readonly MedicalAlertRecord[]): Version[] {
  return records.flatMap((record, index) =>
    record.alert ? [{ record, alert: record.alert, key: uuidToString(record.alert.id), index }] : [],
  );
}

function replacesKey(alert: MedicalAlert): string | undefined {
  return alert.replacesId.length > 0 ? uuidToString(alert.replacesId) : undefined;
}

/** How many versions replace each version, by its id. */
function replacementCounts(all: readonly Version[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { alert } of all) {
    const key = replacesKey(alert);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/**
 * Every version, latest first, with what each one changed. A version always comes
 * before the one it replaces: recorded_at alone cannot tell, since a computer whose
 * clock runs ahead gets its times capped to the server's, so a chain of edits pushed
 * together can share one. Otherwise the server's order is kept.
 * `records` is GetPatientResponse.medical_alerts.
 */
export function alertLog(records: readonly MedicalAlertRecord[]): AlertLogEntry[] {
  const all = versions(records);
  const byKey = new Map(all.map((version) => [version.key, version]));
  const counts = replacementCounts(all);

  return chainOrder(all, byKey, counts).map(({ record, alert }) => {
    const replaced = replacesKey(alert);
    const previous = replaced ? byKey.get(replaced)?.alert : undefined;
    const change: AlertChange = alert.removed ? "removed" : replaced ? "edited" : "added";
    const changed: AlertField[] = [];
    if (change === "edited" && previous) {
      if (previous.category !== alert.category) changed.push("category");
      if (previous.severity !== alert.severity) changed.push("severity");
      if (previous.title !== alert.title) changed.push("title");
      if (previous.details !== alert.details) changed.push("details");
    }
    return { record, change, changed, concurrent: !!replaced && (counts.get(replaced) ?? 0) > 1 };
  });
}

/**
 * Orders versions so that each one comes before the version it replaces, picking
 * whichever is earliest in the server's order among those free to come next.
 */
function chainOrder(all: readonly Version[], byKey: Map<string, Version>, counts: Map<string, number>): Version[] {
  // Replacing versions not yet placed, per version.
  const waiting = new Map(counts);
  const ready = all.filter((version) => !waiting.get(version.key));
  const placed = new Set<string>();
  const order: Version[] = [];

  for (;;) {
    ready.sort((a, b) => a.index - b.index);
    const next = ready.shift();
    if (!next) break;
    placed.add(next.key);
    order.push(next);
    const replaced = replacesKey(next.alert);
    const target = replaced ? byKey.get(replaced) : undefined;
    if (target && !placed.has(target.key)) {
      const left = (waiting.get(target.key) ?? 1) - 1;
      waiting.set(target.key, left);
      if (left === 0) ready.push(target);
    }
  }
  // Only malformed data (a loop of replacements) leaves any; show them anyway.
  return order.length === all.length ? order : [...order, ...all.filter((version) => !placed.has(version.key))];
}

/** Whether any alert that applies now is critical (the card stands out, as in the desktop app). */
export function hasCriticalAlert(records: readonly MedicalAlertRecord[]): boolean {
  return currentAlerts(records).some((record) => record.alert?.severity === MedicalAlertSeverity.CRITICAL);
}

const SEVERITY_ORDER: Record<MedicalAlertSeverity, number> = {
  [MedicalAlertSeverity.CRITICAL]: 0,
  [MedicalAlertSeverity.WARNING]: 1,
  [MedicalAlertSeverity.INFO]: 2,
  [MedicalAlertSeverity.UNSPECIFIED]: 3,
};

/**
 * The alerts that apply now, by the server's rule: of each alert, the version no other
 * version replaces; if several (edited on two computers at once), the latest
 * recorded_at, ties going to the larger id, which is the first of them in the server's
 * order. Left out when that version removes the alert. Most severe first, then the
 * server's order.
 */
export function currentAlerts(records: readonly MedicalAlertRecord[]): MedicalAlertRecord[] {
  const all = versions(records);
  const counts = replacementCounts(all);
  const current = new Map<string, Version>();
  for (const version of all) {
    if (counts.get(version.key)) continue;
    const entry = uuidToString(version.alert.entryId);
    if (!current.has(entry)) current.set(entry, version);
  }
  return [...current.values()]
    .filter(({ alert }) => !alert.removed)
    .sort((a, b) => SEVERITY_ORDER[a.alert.severity] - SEVERITY_ORDER[b.alert.severity] || a.index - b.index)
    .map(({ record }) => record);
}
