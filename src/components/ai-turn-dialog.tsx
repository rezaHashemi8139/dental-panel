import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import type { ParseKeys } from "i18next";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { toMessage } from "@/api/errors";
import { aiReasonSchema, type AiReasonValues } from "@/auth/schemas";
import {
  AiRateSource,
  AiTurnOutcome,
  type AiHeldCost,
  type AiUsageRecord,
  type GetAiTurnResponse,
} from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { fromCostStatus } from "@/lib/ai-cost";
import { failureKey } from "@/lib/ai-failure";
import { fromHoldReason, fromOperation, fromOutcome, fromTask } from "@/lib/ai-usage";
import { fieldError } from "@/lib/form";
import { useFormat } from "@/lib/format";
import { uuidToString } from "@/lib/uuid";
import { CostStatus } from "@/components/ai-cost";
import { Detail } from "@/components/detail";
import { IdText } from "@/components/id-text";
import { ReasonField } from "@/components/reason-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

/** Why the rules chose a model (`reason_code`); one that is not here shows as it is. */
const ROUTING_REASONS: Record<string, ParseKeys> = {
  fixed: "ai.routing.fixed",
  automatic: "ai.routing.automatic",
  automatic_fixed_not_listed: "ai.turn.routing.fixedNotListed",
  fallback_fixed_not_eligible: "ai.turn.routing.fixedNotEligible",
};

/**
 * One request of a user in full: every use of AvalAI it took, how its models were chosen,
 * and what each cost. Neither the question nor the answer is stored, so neither can be shown.
 */
export function AiTurnDialog({ turn, onClose }: { turn: GetAiTurnResponse; onClose: () => void }) {
  const { t } = useTranslation();
  const format = useFormat();
  const outcome = fromOutcome(turn.outcome);
  const failure = turn.failureReason && failureKey(turn.failureReason);
  const first = turn.calls[0];

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-4xl">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2">
            {t("ai.turn.title")}
            {outcome && (
              <Badge variant={turn.outcome === AiTurnOutcome.FAILED ? "destructive" : "secondary"}>
                {t(`ai.outcome.${outcome}`)}
              </Badge>
            )}
          </DialogTitle>
          <DialogDescription>{t("ai.turn.description")}</DialogDescription>
        </DialogHeader>

        {turn.failureReason && (
          <Alert variant="warning">
            <AlertDescription>
              {failure ? t(failure) : t("ai.failure.other", { code: turn.failureReason })}
            </AlertDescription>
          </Alert>
        )}

        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Detail label={t("ai.dimension.owner")}>{first?.ownerName || t("common.empty")}</Detail>
          <Detail label={t("ai.dimension.clinic")}>{first?.clinicName || t("common.empty")}</Detail>
          <Detail label={t("ai.dimension.user")}>{first?.userName || t("common.empty")}</Detail>
          <Detail label={t("ai.usage.columns.time")}>{format.dateTime(first?.createdAt)}</Detail>
          <Detail label={t("ai.amounts.cost")}>{format.rialsDecimal(turn.totals?.providerCostRialsDec ?? "")}</Detail>
          <Detail label={t("ai.usage.columns.charge")}>{format.rialsDecimal(turn.totals?.chargeRialsDec ?? "")}</Detail>
          <Detail label={t("ai.amounts.profit")}>{format.rialsDecimal(turn.totals?.marginRialsDec ?? "")}</Detail>
          <Detail label={t("ai.turn.id")}>
            <IdText value={uuidToString(turn.turnId)} />
          </Detail>
        </dl>

        <h3 className="text-sm font-medium">{t("ai.turn.calls")}</h3>
        {turn.calls.map((call) => (
          <Call key={uuidToString(call.id)} call={call} />
        ))}

        {turn.routing.length > 0 && (
          <>
            <h3 className="text-sm font-medium">{t("ai.turn.routing.title")}</h3>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("ai.turn.routing.model")}</TableHead>
                  <TableHead>{t("ai.turn.routing.stage")}</TableHead>
                  <TableHead>{t("ai.turn.routing.candidates")}</TableHead>
                  <TableHead>{t("ai.turn.routing.reason")}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {turn.routing.map((decision, index) => (
                  // Decisions have no ID and never change.
                  <TableRow key={index}>
                    <TableCell>
                      <span dir="ltr" className="font-mono text-xs">
                        {decision.chosenModelId}
                      </span>
                      {decision.fallbackUsed && (
                        <Badge variant="outline" className="ms-2">
                          {t("ai.turn.routing.fallback")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {t(decision.stage === "decision_engine" ? "ai.turn.routing.engine" : "ai.turn.routing.rules")}
                    </TableCell>
                    <TableCell>{format.number(decision.candidates)}</TableCell>
                    <TableCell>
                      {ROUTING_REASONS[decision.reasonCode] ? (
                        t(ROUTING_REASONS[decision.reasonCode])
                      ) : (
                        <span dir="ltr" className="font-mono text-xs">
                          {[decision.category, decision.reasonCode].filter(Boolean).join(" · ") || t("common.empty")}
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** One use of AvalAI. A repeated attempt is one of its own. */
function Call({ call }: { call: AiUsageRecord }) {
  const { t } = useTranslation();
  const format = useFormat();
  const status = fromCostStatus(call.costStatus);
  const operation = fromOperation(call.operation);
  const task = fromTask(call.task);
  const usage = [
    call.tokens && call.tokens.total > 0n
      ? t("ai.turn.tokens", { input: format.number(call.tokens.input), output: format.number(call.tokens.output) })
      : null,
    call.audioSeconds > 0 ? t("ai.turn.audioSeconds", { seconds: format.number(call.audioSeconds) }) : null,
    call.images > 0 ? t("ai.turn.images", { images: format.number(call.images) }) : null,
  ].filter(Boolean);

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-3">
      <h4 className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium">
          {operation ? t(`ai.operation.${operation}`) : t("common.empty")}
          {task && ` (${t(`ai.task.${task}`)})`}
        </span>
        <span dir="ltr" className="font-mono text-xs">
          {call.modelId}
        </span>
        {call.attempt > 1 && (
          <Badge variant="outline">{t("ai.turn.attempt", { attempt: format.number(call.attempt) })}</Badge>
        )}
        {!call.succeeded && (
          <Badge variant="destructive">
            {t("ai.turn.callFailed")}
            {call.errorCategory && <span dir="ltr">{call.errorCategory}</span>}
          </Badge>
        )}
      </h4>
      <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Detail label={t("ai.amounts.cost")}>
          {format.rialsDecimal(call.providerCostRialsDec)}
          {status && <CostStatus status={status} className="ms-2 text-xs font-normal text-muted-foreground" />}
          <span className="block text-xs font-normal text-muted-foreground">
            {format.usdDecimal(call.exactCostDec || call.estimatedCostDec, 6)}
          </span>
        </Detail>
        <Detail label={t("ai.usage.columns.charge")}>{format.rialsDecimal(call.chargeRialsDec)}</Detail>
        <Detail label={t("ai.turn.rate")}>
          {format.rialsDecimal(call.exchangeRateDec)}
          {call.exchangeRateSource !== AiRateSource.UNSPECIFIED && (
            <span className="block text-xs font-normal text-muted-foreground">
              {t(call.exchangeRateSource === AiRateSource.PROVIDER ? "ai.turn.rateProvider" : "ai.turn.rateAdmin")}
            </span>
          )}
        </Detail>
        <Detail label={t("ai.turn.usage")}>{usage.join(t("common.listSeparator")) || t("common.empty")}</Detail>
        <Detail label={t("ai.usage.columns.time")}>{format.dateTime(call.createdAt)}</Detail>
        <Detail label={t("ai.turn.requestId")}>
          <IdText value={call.providerRequestId} />
        </Detail>
      </dl>
      {call.held && <HeldCost call={call} held={call.held} />}
    </section>
  );
}

/**
 * A cost from AvalAI that does not look right: the estimate stays in force until an
 * administrator takes AvalAI's figure or keeps the estimate.
 */
function HeldCost({ call, held }: { call: AiUsageRecord; held: AiHeldCost }) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AiReasonValues>({ resolver: zodResolver(aiReasonSchema), defaultValues: { reason: "" } });

  const resolve = (accept: boolean) =>
    handleSubmit(async ({ reason }) => {
      setError(null);
      try {
        await adminClient.resolveAiHeldCost({ usageId: call.id, accept, reason });
        await router.invalidate({ sync: true });
      } catch (e) {
        setError(toMessage(e));
      }
    });

  return (
    <form className="flex flex-col gap-3 border-t pt-3" onSubmit={(event) => event.preventDefault()} noValidate>
      <Alert variant="warning">
        <AlertDescription>
          {t("ai.held.title")}
          <ul className="list-disc ps-5">
            {held.reasons.map((reason) => {
              const name = fromHoldReason(reason);
              return <li key={reason}>{t(name ? `ai.held.reasons.${name}` : "ai.held.reasons.other")}</li>;
            })}
          </ul>
        </AlertDescription>
      </Alert>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{translateMessage(error)}</AlertDescription>
        </Alert>
      )}
      <dl className="grid gap-3 sm:grid-cols-2">
        <Detail label={t("ai.held.keep")}>
          {t("ai.held.amounts", {
            cost: format.rialsDecimal(call.providerCostRialsDec),
            charge: format.rialsDecimal(call.chargeRialsDec),
          })}
        </Detail>
        <Detail label={t("ai.held.accept")}>
          {t("ai.held.amounts", {
            cost: format.rialsDecimal(held.costRialsDec),
            charge: format.rialsDecimal(held.chargeRialsDec),
          })}
        </Detail>
      </dl>
      <ReasonField
        id={`held-${uuidToString(call.id)}`}
        label={t("ai.reason.label")}
        hint={t("ai.reason.hint")}
        error={fieldError(errors.reason)}
        {...register("reason")}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" disabled={isSubmitting} onClick={() => void resolve(false)()}>
          {t("ai.held.keep")}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={isSubmitting || !held.canAccept}
          onClick={() => void resolve(true)()}
        >
          {t("ai.held.accept")}
        </Button>
        {!held.canAccept && <p className="text-xs text-muted-foreground">{t("ai.held.cannotAccept")}</p>}
      </div>
    </form>
  );
}
