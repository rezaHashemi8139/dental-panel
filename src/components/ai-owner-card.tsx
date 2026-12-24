import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { PencilIcon, PlusIcon, PowerIcon, WalletIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { findAiOwnerPricing } from "@/api/ai";
import { adminClient } from "@/api/client";
import { unlessUnsupported } from "@/api/errors";
import type {
  AiClinicOptIn,
  AiOwner,
  AiPricingTerms,
  AiPricingVersion,
  AiStatementSummary,
} from "@/gen/dental/v1/admin_ai_pb";
import { scheduledVersion } from "@/lib/ai-pricing";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { AiAdjustmentDialog, balanceClinics } from "@/components/ai-adjustment-dialog";
import { AmountSplit } from "@/components/ai-cost";
import { AiNotAvailable } from "@/components/ai-not-available";
import { AiOwnerSwitchDialog } from "@/components/ai-owner-dialogs";
import { AiPricingDialog } from "@/components/ai-pricing-dialog";
import { useTermsText } from "@/components/ai-pricing-terms";
import { StatementStatus } from "@/components/ai-statement-status";
import { Detail } from "@/components/detail";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const STATEMENTS_SHOWN = 5;

export interface AiOwnerData {
  owner: AiOwner;
  /** The general price; none while it is not set or not known. */
  general?: AiPricingTerms;
  /** The change of the owner's own price that is waiting for its time. */
  scheduled?: AiPricingVersion;
  /** The latest ones; null while the server does not have them yet. */
  statements: AiStatementSummary[] | null;
}

/** What AiOwnerCard shows; null while the server does not have it yet. */
export async function loadAiOwner(userId: Uint8Array, name: string): Promise<AiOwnerData | null> {
  const [owner, pricing, own, statements] = await Promise.all([
    unlessUnsupported(adminClient.getAiOwner({ userId })),
    unlessUnsupported(adminClient.getAiPricing({})),
    findAiOwnerPricing({ id: userId, name }),
    unlessUnsupported(adminClient.listAiStatements({ ownerId: userId, page: 1, pageSize: STATEMENTS_SHOWN })),
  ]);
  if (!owner?.owner) return null;
  return {
    owner: owner.owner,
    general: pricing?.current?.terms,
    scheduled: own && scheduledVersion(own),
    statements: statements?.items ?? null,
  };
}

/** The dialog that is open, if any. */
type Editing = "switch" | "price" | "adjust" | TopUp | null;

/** A top-up of one clinic's own balance, or (no clinic) of the shared one. */
interface TopUp {
  clinicId?: Uint8Array;
}

/**
 * AI for one clinic owner: the switch, the prepaid balances and their top-ups, this month's use,
 * the price, and the latest statements. A clinic can use AI while its own balance or the shared
 * one is above 0; budgets and overdue statements no longer stop it.
 */
export function AiOwnerCard({ data }: { data: AiOwnerData | null }) {
  const { t } = useTranslation();
  const [editing, setEditing] = useState<Editing>(null);
  const close = (open: boolean) => !open && setEditing(null);

  if (!data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{t("ai.account.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <AiNotAvailable />
        </CardContent>
      </Card>
    );
  }

  const { owner, general, scheduled, statements } = data;
  const neverUsed =
    owner.balanceRials === 0n &&
    owner.monthChargeRials === 0n &&
    owner.trialCreditGrantedRials === 0n &&
    !statements?.length &&
    !owner.clinics.some((clinic) => clinic.changedAt);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2">
          {t("ai.account.title")}
          <Badge variant={owner.aiEnabled ? "default" : "outline"}>{t(owner.aiEnabled ? "ai.on" : "ai.off")}</Badge>
        </CardTitle>
        <CardDescription>{t(neverUsed ? "ai.account.neverUsed" : "ai.account.description")}</CardDescription>
        <CardAction>
          <Button
            size="sm"
            variant={owner.aiEnabled ? "destructive" : "default"}
            onClick={() => setEditing("switch")}
          >
            <PowerIcon data-icon="inline-start" />
            {t(owner.aiEnabled ? "ai.turnOff" : "ai.turnOn")}
          </Button>
        </CardAction>
      </CardHeader>
      {/* Shown even before the first use: a top-up is how an owner starts. */}
      <CardContent className="flex flex-col gap-6">
        <Facts data={data} onEdit={setEditing} />
        <Clinics owner={owner} onTopUp={(clinicId) => setEditing({ clinicId })} />
        <LatestStatements statements={statements} ownerName={owner.fullName} onAdjust={() => setEditing("adjust")} />
      </CardContent>

      {editing === "switch" && <AiOwnerSwitchDialog owner={owner} onOpenChange={close} />}
      {editing === "price" && (
        <AiPricingDialog
          target={{ kind: "owner", owner: { id: owner.userId, name: owner.fullName } }}
          terms={owner.pricingOverride?.terms ?? general}
          scheduled={scheduled}
          onOpenChange={close}
        />
      )}
      {editing && editing !== "switch" && editing !== "price" && (
        <AiAdjustmentDialog
          ownerId={owner.userId}
          ownerName={owner.fullName}
          canGrantTrial={owner.trialCreditGrantedRials === 0n}
          clinics={balanceClinics(owner)}
          topUp={editing !== "adjust"}
          clinicId={editing === "adjust" ? undefined : editing.clinicId}
          onOpenChange={close}
        />
      )}
    </Card>
  );
}

function Facts({ data, onEdit }: { data: AiOwnerData; onEdit: (editing: Editing) => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const termsText = useTermsText();
  const { owner, general } = data;
  const own = owner.pricingOverride?.terms;
  const usable = anyBalance(owner);

  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Detail label={t("ai.account.monthCharge")}>
        <span className="flex w-fit flex-col gap-1">
          {format.rials(owner.monthChargeRials)}
          <AmountSplit split={owner.monthChargeSplit} />
          <Link
            to="/ai/usage"
            search={{ owner: uuidToString(owner.userId) }}
            className="text-xs font-normal underline underline-offset-4"
          >
            {t("ai.statement.usage")}
          </Link>
        </span>
      </Detail>
      <Detail label={t("ai.account.balance")}>
        <span className={usable ? undefined : "text-destructive"}>{format.rials(owner.balanceRials)}</span>
        {owner.balances && (
          <span className="block text-xs font-normal">
            {t("ai.account.sharedBalance", { amount: format.rials(owner.balances.sharedRials) })}
          </span>
        )}
        <span className="block text-xs font-normal text-muted-foreground">
          {t(usable ? "ai.account.balanceHint" : "ai.account.balanceEmpty")}
        </span>
        <Button variant="ghost" size="sm" className="-ms-2.5" onClick={() => onEdit({})}>
          <WalletIcon data-icon="inline-start" />
          {t("ai.account.topUp")}
        </Button>
      </Detail>
      <Detail label={t("ai.account.price")}>
        <span className="flex flex-wrap items-center gap-2">
          {own || general ? termsText(own ?? general) : t("ai.pricing.notSet.short")}
          <Badge variant="outline">{t(own ? "ai.account.ownPrice" : "ai.account.generalPrice")}</Badge>
        </span>
        <EditButton onClick={() => onEdit("price")} />
      </Detail>
      {owner.trialCreditGrantedRials > 0n && (
        <Detail label={t("ai.account.trialCredit")}>
          {format.rials(owner.trialCreditGrantedRials)}
          <span className="block text-xs font-normal text-muted-foreground">
            {t("ai.account.trialLeft", { amount: format.rials(owner.trialCreditRemainingRials) })}
          </span>
        </Detail>
      )}
    </dl>
  );
}

function EditButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="ghost" size="sm" className="-ms-2.5" onClick={onClick}>
      <PencilIcon data-icon="inline-start" />
      {t("settings.edit")}
    </Button>
  );
}

/** Some clinic of the owner can use AI: the shared balance or a clinic's own one is above 0. */
function anyBalance(owner: AiOwner): boolean {
  // Without balances (an older server) only the sum is known.
  if (!owner.balances) return owner.balanceRials > 0n;
  return owner.balances.sharedRials > 0n || owner.balances.clinics.some((clinic) => clinic.balanceRials > 0n);
}

interface ClinicsProps {
  owner: AiOwner;
  onTopUp: (clinicId: Uint8Array) => void;
}

/**
 * Each clinic: what the owner agreed to (only the owner changes it, in the desktop app) and the
 * clinic's own balance, which its calls use before the shared one.
 */
function Clinics({ owner, onTopUp }: ClinicsProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const { clinics, balances } = owner;
  if (clinics.length === 0) return null;
  const shared = balances?.sharedRials ?? 0n;
  const ownBalance = (clinicId: Uint8Array) =>
    balances?.clinics.find((clinic) => uuidToString(clinic.clinicId) === uuidToString(clinicId))?.balanceRials ?? 0n;
  const who = (on: boolean, name: string, at: AiClinicOptIn["changedAt"], version: number) => (
    <>
      {t(on ? "ai.on" : "ai.off")}
      {at && (
        <span className="block text-xs text-muted-foreground">
          {t("ai.account.optIn.by", {
            name: name || t("common.empty"),
            time: format.dateTime(at),
            version: format.number(version),
          })}
        </span>
      )}
    </>
  );
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium">{t("ai.account.optIn.title")}</h3>
      <p className="text-xs text-muted-foreground">{t("ai.account.optIn.description")}</p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("ai.dimension.clinic")}</TableHead>
            <TableHead>{t("ai.account.title")}</TableHead>
            <TableHead>{t("ai.account.optIn.voice")}</TableHead>
            {balances && <TableHead>{t("ai.account.clinicBalance")}</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {clinics.map((clinic) => (
            <TableRow key={uuidToString(clinic.clinicId)}>
              <TableCell className="font-medium">
                <Link
                  to="/ai/usage"
                  search={{ clinic: uuidToString(clinic.clinicId) }}
                  className="underline-offset-4 hover:underline"
                >
                  {clinic.clinicName || t("common.empty")}
                </Link>
              </TableCell>
              <TableCell>
                {who(clinic.enabled, clinic.changedByName, clinic.changedAt, clinic.disclosureVersion)}
              </TableCell>
              <TableCell>
                {who(
                  clinic.voiceEnabled,
                  clinic.voiceChangedByName,
                  clinic.voiceChangedAt,
                  clinic.voiceDisclosureVersion,
                )}
              </TableCell>
              {balances && (
                <TableCell>
                  <div className="flex w-fit flex-col items-start">
                    {/* Red when the clinic cannot use AI: neither its own balance nor the shared one is left. */}
                    <span className={ownBalance(clinic.clinicId) > 0n || shared > 0n ? undefined : "text-destructive"}>
                      {format.rials(ownBalance(clinic.clinicId))}
                    </span>
                    <Button variant="ghost" size="sm" className="-ms-2.5" onClick={() => onTopUp(clinic.clinicId)}>
                      <WalletIcon data-icon="inline-start" />
                      {t("ai.account.topUp")}
                    </Button>
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

interface LatestStatementsProps {
  statements: AiStatementSummary[] | null;
  ownerName: string;
  onAdjust: () => void;
}

function LatestStatements({ statements, ownerName, onAdjust }: LatestStatementsProps) {
  const { t } = useTranslation();
  const format = useFormat();
  if (!statements) return <p className="text-xs text-muted-foreground">{t("ai.account.noStatementsYet")}</p>;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3">
        <h3 className="grow text-sm font-medium">{t("ai.account.statements")}</h3>
        <Link to="/ai/statements" search={{ q: ownerName }} className="text-xs underline underline-offset-4">
          {t("ai.statement.back")}
        </Link>
        <Button size="sm" variant="outline" onClick={onAdjust}>
          <PlusIcon data-icon="inline-start" />
          {t("ai.adjustment.button")}
        </Button>
      </div>
      {statements.length === 0 ? (
        <p className="text-xs text-muted-foreground">{t("ai.statements.empty")}</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("ai.month")}</TableHead>
              <TableHead>{t("ai.statements.status")}</TableHead>
              <TableHead>{t("ai.statement.totalDue")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {statements.map((item) => (
              <TableRow key={uuidToString(item.id)}>
                <TableCell className="font-medium">
                  <Link
                    to="/ai/statements/$statementId"
                    params={{ statementId: uuidToString(item.id) }}
                    className="underline-offset-4 hover:underline"
                  >
                    {item.month ? format.month(item.month) : t("common.empty")}
                  </Link>
                </TableCell>
                <TableCell>
                  <StatementStatus status={item.status} />
                </TableCell>
                <TableCell>{format.rials(item.totalDueRials)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  );
}
