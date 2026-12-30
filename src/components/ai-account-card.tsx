import { useEffect, useState } from "react";
import type { ParseKeys } from "i18next";
import { Link } from "@tanstack/react-router";
import { LoaderCircleIcon, RefreshCwIcon, TriangleAlertIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { adminClient } from "@/api/client";
import { isUnsupported, toMessage } from "@/api/errors";
import type { GetAiProviderAccountResponse } from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { isNonZero } from "@/lib/decimal";
import { useFormat } from "@/lib/format";
import { AiNotAvailable } from "@/components/ai-not-available";
import { Detail } from "@/components/detail";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

/** AvalAI allows few questions about the account, so the server may wait up to 25 seconds for its turn. */
const ACCOUNT_TIMEOUT_MS = 30_000;

/** Why the values are not fresh (`error_category`). */
const FAILURES: Record<string, ParseKeys> = {
  refused: "ai.providerAccount.failure.refused",
  rate_limited: "ai.providerAccount.failure.rateLimited",
  ai_disabled: "ai.providerAccount.failure.aiDisabled",
  not_configured: "ai.providerAccount.failure.notConfigured",
};

type Result =
  | { kind: "loading" }
  | { kind: "error"; message: Message }
  | { kind: "unsupported" }
  | { kind: "done"; account: GetAiProviderAccountResponse };

/**
 * What is left in the AvalAI account, and its dollar rate, which new costs are computed with. It
 * loads by itself, because AvalAI can take long: the page does not wait for it.
 */
export function AiAccountCard() {
  const { t } = useTranslation();
  const [result, setResult] = useState<Result>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setResult({ kind: "loading" });
    adminClient
      .getAiProviderAccount({}, { signal: abort.signal, timeoutMs: ACCOUNT_TIMEOUT_MS })
      .then((account) => {
        if (!abort.signal.aborted) setResult({ kind: "done", account });
      })
      .catch((error: unknown) => {
        if (abort.signal.aborted) return;
        setResult(isUnsupported(error) ? { kind: "unsupported" } : { kind: "error", message: toMessage(error) });
      });
    return () => abort.abort();
  }, [attempt]);

  const loading = result.kind === "loading";
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("ai.providerAccount.title")}</CardTitle>
        <CardDescription>{t("ai.providerAccount.description")}</CardDescription>
        {result.kind !== "unsupported" && (
          <CardAction>
            <Button size="sm" variant="outline" disabled={loading} onClick={() => setAttempt(attempt + 1)}>
              {loading ? (
                <LoaderCircleIcon className="animate-spin" data-icon="inline-start" />
              ) : (
                <RefreshCwIcon data-icon="inline-start" />
              )}
              {t("ai.providerAccount.refresh")}
            </Button>
          </CardAction>
        )}
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {result.kind === "loading" ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t("ai.providerAccount.loading")}
          </p>
        ) : result.kind === "unsupported" ? (
          <AiNotAvailable />
        ) : result.kind === "error" ? (
          <Alert variant="destructive">
            <AlertDescription>{translateMessage(result.message)}</AlertDescription>
          </Alert>
        ) : (
          <Account account={result.account} />
        )}
      </CardContent>
    </Card>
  );
}

function Account({ account }: { account: GetAiProviderAccountResponse }) {
  const { t } = useTranslation();
  const format = useFormat();
  const { rateInForce: rate, refusedUsdToRialDec: refused, errorCategory } = account;

  return (
    <>
      {errorCategory && (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription>
            {t(FAILURES[errorCategory] ?? "ai.providerAccount.failure.unavailable")}
            {account.readAt && <span className="block">{t("ai.providerAccount.lastKnown")}</span>}
          </AlertDescription>
        </Alert>
      )}
      {refused && (
        <Alert variant="warning">
          <TriangleAlertIcon />
          <AlertDescription>
            {t("ai.providerAccount.rateRefused", { rate: format.rialsDecimal(refused) })}{" "}
            <Link to="/ai/limits" className="underline underline-offset-4">
              {t("ai.providerAccount.setRate")}
            </Link>
          </AlertDescription>
        </Alert>
      )}
      <dl className="grid gap-4 sm:grid-cols-3">
        <Detail label={t("ai.providerAccount.balance")}>
          <span className="text-xl font-semibold">{format.rialsDecimal(account.balanceRialsDec)}</span>
          {/* AvalAI states 0 dollars for an account that is kept in toman. */}
          {isNonZero(account.balanceUsdDec) && (
            <span className="block text-xs font-normal text-muted-foreground">
              {format.usdDecimal(account.balanceUsdDec, 2)}
            </span>
          )}
        </Detail>
        <Detail label={t("ai.providerAccount.rate")}>
          <span className="text-xl font-semibold">{format.rialsDecimal(rate?.usdToRialDec ?? "")}</span>
          {rate && (
            <span className="block text-xs font-normal text-muted-foreground">
              {rate.fromProvider ? t("ai.exchangeRate.fromProvider") : t("ai.exchangeRate.fromAdmin", { name: rate.setByName })}
            </span>
          )}
        </Detail>
        <Detail label={t("ai.providerAccount.readAt")}>{format.dateTime(account.readAt)}</Detail>
      </dl>
    </>
  );
}
