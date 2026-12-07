import { useState } from "react";
import { getRouteApi } from "@tanstack/react-router";
import { PencilIcon, PlusIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import type { TreatmentTypeListItem } from "@/gen/dental/v1/admin_pb";
import type { TreatmentType } from "@/gen/dental/v1/patient_pb";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { TreatmentTypeDialog } from "@/components/treatment-type-dialog";
import { ListEmpty, ListFilters, ListPage, ListResults } from "@/components/list-page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const treatmentTypesRoute = getRouteApi("/app/treatment-types");

/** Data of /treatment-types (src/router.tsx): every type, the active ones first, then by name. */
export async function loadTreatmentTypes(): Promise<TreatmentTypeListItem[]> {
  return (await adminClient.listTreatmentTypes({})).treatmentTypes;
}

/** Which dialog is open: a new type, or editing one. */
type Editing = { kind: "new" } | { kind: "edit"; treatmentType: TreatmentType } | null;

/**
 * The treatment types every clinic chooses from when recording a treatment. Types
 * are never deleted, only deactivated, since treatments refer to them.
 */
export function TreatmentTypesPage() {
  const { t } = useTranslation();
  const format = useFormat();
  const items = treatmentTypesRoute.useLoaderData();
  const [editing, setEditing] = useState<Editing>(null);

  return (
    <ListPage>
      <ListFilters
        title={t("treatmentTypes.title")}
        description={t("treatmentTypes.description")}
        action={
          <Button onClick={() => setEditing({ kind: "new" })}>
            <PlusIcon data-icon="inline-start" />
            {t("treatmentTypes.new")}
          </Button>
        }
      />

      <ListResults>
        {items.length === 0 ? (
          <ListEmpty>{t("treatmentTypes.empty")}</ListEmpty>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("treatmentTypes.columns.name")}</TableHead>
                <TableHead>{t("treatmentTypes.columns.status")}</TableHead>
                <TableHead>{t("treatmentTypes.columns.treatments")}</TableHead>
                <TableHead>{t("treatmentTypes.columns.createdAt")}</TableHead>
                <TableHead>{t("treatmentTypes.columns.updatedAt")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((item) => {
                const { treatmentType } = item;
                if (!treatmentType) return null;
                return (
                  <TableRow
                    key={uuidToString(treatmentType.id)}
                    className={treatmentType.active ? undefined : "text-muted-foreground"}
                  >
                    <TableCell className="max-w-96 font-medium whitespace-normal">{treatmentType.name}</TableCell>
                    <TableCell>
                      <Badge variant={treatmentType.active ? "default" : "outline"}>
                        {t(treatmentType.active ? "treatmentTypes.status.active" : "treatmentTypes.status.inactive")}
                      </Badge>
                    </TableCell>
                    <TableCell>{format.number(item.treatmentCount)}</TableCell>
                    <TableCell>{format.dateTime(item.createdAt)}</TableCell>
                    <TableCell>{format.dateTime(item.updatedAt)}</TableCell>
                    <TableCell className="text-end">
                      <Button variant="ghost" size="sm" onClick={() => setEditing({ kind: "edit", treatmentType })}>
                        <PencilIcon data-icon="inline-start" />
                        {t("treatmentTypes.edit")}
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </ListResults>

      {/* Mounted only while open, so every opening starts with a fresh form. */}
      {editing && (
        <TreatmentTypeDialog
          treatmentType={editing.kind === "edit" ? editing.treatmentType : null}
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
    </ListPage>
  );
}
