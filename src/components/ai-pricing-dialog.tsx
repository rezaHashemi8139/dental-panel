import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "@tanstack/react-router";
import { LoaderCircleIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { timestampFromDate } from "@bufbuild/protobuf/wkt";
import { findAiOwnerPricing } from "@/api/ai";
import { adminClient } from "@/api/client";
import { hasReason, toMessage } from "@/api/errors";
import { aiPricingSchema, type AiPricingValues } from "@/auth/schemas";
import type { AiPricingTerms, AiPricingVersion } from "@/gen/dental/v1/admin_ai_pb";
import { translateMessage, type Message } from "@/i18n/message";
import { addMonths, currentMonth, parsePersianDateTime } from "@/lib/ai-month";
import {
  CUSTOM_RATES,
  fromPricingMode,
  PRICING_MODES,
  scheduledVersion,
  toPricingMode,
  trimDecimal,
} from "@/lib/ai-pricing";
import { fieldError } from "@/lib/form";
import { useFormat } from "@/lib/format";
import { AiPricingPreview, type PreviewState, type PricingTerms } from "@/components/ai-pricing-preview";
import { CancelsScheduled } from "@/components/ai-pricing-terms";
import { FormField } from "@/components/form-field";
import { OwnerPicker, type PickedOwner } from "@/components/owner-picker";
import { ReasonField } from "@/components/reason-field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

/** What is priced: every owner without a price of their own, or one owner (null: to be chosen in the dialog). */
export type PricingTarget = { kind: "general" } | { kind: "owner"; owner: PickedOwner | null };

interface AiPricingDialogProps {
  target: PricingTarget;
  /** The terms to start from; none for a first price. */
  terms?: AiPricingTerms;
  /** The change that is scheduled now, which saving cancels. Read here for an owner chosen in the dialog. */
  scheduled?: AiPricingVersion;
  onOpenChange: (open: boolean) => void;
}

function toValues(terms: AiPricingTerms | undefined): AiPricingValues {
  const next = addMonths(currentMonth(), 1);
  const rate = (value: string | undefined) => (value ? trimDecimal(value) : "");
  return {
    mode: (terms && fromPricingMode(terms.mode)) ?? "markup",
    markupPercent: rate(terms?.markupPercentDec),
    multiplier: rate(terms?.multiplierDec),
    rates: {
      inputPerMtokDec: rate(terms?.customRates?.inputPerMtokDec),
      cachedInputPerMtokDec: rate(terms?.customRates?.cachedInputPerMtokDec),
      outputPerMtokDec: rate(terms?.customRates?.outputPerMtokDec),
      audioPerMinuteDec: rate(terms?.customRates?.audioPerMinuteDec),
      imageDec: rate(terms?.customRates?.imageDec),
    },
    start: "now",
    startDate: `${next.year}/${String(next.month).padStart(2, "0")}/01`,
    startTime: "00:00",
    reason: "",
  };
}

/** Only the chosen mode's values: the server refuses values of another mode. */
function toTerms(values: AiPricingValues): PricingTerms {
  const mode = toPricingMode(values.mode);
  switch (values.mode) {
    case "markup":
      return { mode, markupPercentDec: values.markupPercent };
    case "multiplier":
      return { mode, multiplierDec: values.multiplier };
    case "customRates":
      return { mode, customRates: values.rates };
  }
}

/**
 * Changes the general price of AI, or one owner's own price: a new version from now on or
 * from a later time, with a reason and an example before and after. Selling below cost has
 * to be confirmed. The page reloads once saved. Mounted only while open.
 */
export function AiPricingDialog({ target, terms, scheduled, onOpenChange }: AiPricingDialogProps) {
  const { t } = useTranslation();
  const format = useFormat();
  const router = useRouter();
  const [error, setError] = useState<Message | null>(null);
  const [owner, setOwner] = useState(target.kind === "owner" ? target.owner : null);
  const [canceled, setCanceled] = useState(scheduled);
  const [preview, setPreview] = useState<PreviewState>({ kind: "waiting", belowCost: false });
  // The price the server refused as below cost, and the one confirmed to be below cost:
  // another price has to be confirmed again.
  const [refusedPrice, setRefusedPrice] = useState<string | null>(null);
  const [confirmedPrice, setConfirmedPrice] = useState<string | null>(null);
  // The custom rates confirmed without an example; other rates have to be confirmed again.
  const [confirmedRates, setConfirmedRates] = useState<string | null>(null);
  const {
    register,
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<AiPricingValues>({
    resolver: zodResolver(aiPricingSchema),
    defaultValues: toValues(terms),
  });

  const values = watch();
  const valid = aiPricingSchema.safeParse({ ...values, reason: "-" });
  const start = values.start === "later" ? parsePersianDateTime(values.startDate, values.startTime) : null;
  const price = valid.success ? JSON.stringify(toTerms(valid.data)) : null;
  const confirmed = price !== null && confirmedPrice === price;
  const belowCost =
    preview.belowCost ||
    (price !== null && refusedPrice === price) ||
    (values.mode === "markup" && Number(values.markupPercent) < 0) ||
    (values.mode === "multiplier" && values.multiplier.trim() !== "" && Number(values.multiplier) < 1);

  // The server has no upper limit for custom rates, so a slip of the keyboard has to be
  // seen in the example, or confirmed when there is none.
  const rates = valid.success && valid.data.mode === "customRates" ? JSON.stringify(valid.data.rates) : null;
  const askRates = rates !== null && preview.kind === "unavailable";
  const ratesUnchecked = rates !== null && preview.kind !== "shown" && !(askRates && confirmedRates === rates);

  /** The owner may already have a price of their own, with a change that is scheduled. */
  async function pick(picked: PickedOwner) {
    setError(null);
    try {
      const own = await findAiOwnerPricing(picked);
      setCanceled(own && scheduledVersion(own));
      setOwner(picked);
    } catch (e) {
      setError(toMessage(e));
    }
  }

  async function submit(submitted: AiPricingValues) {
    setError(null);
    const startsAt =
      submitted.start === "later" ? parsePersianDateTime(submitted.startDate, submitted.startTime) : null;
    const request = {
      terms: toTerms(submitted),
      effectiveAt: startsAt ? timestampFromDate(startsAt) : undefined,
      confirmBelowCost: belowCost && confirmed,
      reason: submitted.reason,
    };
    try {
      if (target.kind === "general") await adminClient.createAiPricingPolicy(request);
      else if (owner) await adminClient.setAiOwnerPricing({ ownerId: owner.id, ...request });
      else return;
      await router.invalidate({ sync: true });
      onOpenChange(false);
    } catch (e) {
      if (hasReason(e, "ai_price_below_cost")) setRefusedPrice(price);
      setError(toMessage(e));
    }
  }

  return (
    <Dialog open onOpenChange={(next) => !isSubmitting && onOpenChange(next)}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        <form className="flex flex-col gap-4" onSubmit={handleSubmit(submit)} noValidate>
          <DialogHeader>
            <DialogTitle>
              {target.kind === "general"
                ? t("ai.pricing.dialog.generalTitle")
                : owner
                  ? t("ai.pricing.dialog.ownerTitle", { name: owner.name })
                  : t("ai.pricing.dialog.newOwnerTitle")}
            </DialogTitle>
            <DialogDescription>{t("ai.pricing.dialog.description")}</DialogDescription>
          </DialogHeader>

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{translateMessage(error)}</AlertDescription>
            </Alert>
          )}

          {target.kind === "owner" && !owner ? (
            <OwnerPicker onPick={(picked) => void pick(picked)} />
          ) : (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Controller
                  control={control}
                  name="mode"
                  render={({ field }) => (
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="pricing-mode" className="mb-1">
                        {t("ai.pricing.fields.mode")}
                      </Label>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger id="pricing-mode" ref={field.ref} className="h-9 w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {PRICING_MODES.map((mode) => (
                            <SelectItem key={mode} value={mode}>
                              {t(`ai.pricing.modes.${mode}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                />
                {values.mode === "markup" && (
                  <FormField
                    id="pricing-markup"
                    label={t("ai.pricing.fields.markup")}
                    hint={t("ai.pricing.fields.markupHint")}
                    error={fieldError(errors.markupPercent)}
                    inputMode="decimal"
                    latin
                    autoFocus
                    {...register("markupPercent")}
                  />
                )}
                {values.mode === "multiplier" && (
                  <FormField
                    id="pricing-multiplier"
                    label={t("ai.pricing.fields.multiplier")}
                    hint={t("ai.pricing.fields.multiplierHint")}
                    error={fieldError(errors.multiplier)}
                    inputMode="decimal"
                    latin
                    {...register("multiplier")}
                  />
                )}
              </div>
              {values.mode === "customRates" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {CUSTOM_RATES.map((rate) => (
                    <FormField
                      key={rate}
                      id={`pricing-${rate}`}
                      label={t(`ai.pricing.rates.${rate}`)}
                      // With separators, so that a zero too many shows: the example has no voice and no photo.
                      hint={values.rates[rate].trim() ? format.rialsDecimal(values.rates[rate].trim()) : undefined}
                      error={fieldError(errors.rates?.[rate])}
                      inputMode="decimal"
                      latin
                      {...register(`rates.${rate}`)}
                    />
                  ))}
                </div>
              )}

              <Controller
                control={control}
                name="start"
                render={({ field }) => (
                  <div className="flex flex-col gap-1.5">
                    <Label htmlFor="pricing-start" className="mb-1">
                      {t("ai.pricing.fields.start")}
                    </Label>
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="pricing-start" ref={field.ref} className="h-9 w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="now">{t("ai.pricing.start.now")}</SelectItem>
                        <SelectItem value="later">{t("ai.pricing.start.later")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
              />
              {values.start === "later" && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <FormField
                    id="pricing-start-date"
                    label={t("ai.pricing.fields.startDate")}
                    hint={start ? format.dateTime(start) : undefined}
                    error={fieldError(errors.startDate)}
                    inputMode="numeric"
                    latin
                    {...register("startDate")}
                  />
                  <FormField
                    id="pricing-start-time"
                    label={t("ai.pricing.fields.startTime")}
                    inputMode="numeric"
                    latin
                    {...register("startTime")}
                  />
                </div>
              )}

              <AiPricingPreview
                terms={valid.success ? toTerms(valid.data) : null}
                ownerId={owner?.id}
                startsAt={start ?? undefined}
                onState={setPreview}
              />

              <CancelsScheduled scheduled={canceled} />
              {askRates && (
                <Alert variant="warning">
                  <AlertDescription>
                    <span className="flex items-start gap-3">
                      <Switch
                        id="pricing-rates-checked"
                        className="mt-0.5"
                        checked={confirmedRates === rates}
                        onCheckedChange={(checked) => setConfirmedRates(checked ? rates : null)}
                      />
                      <Label htmlFor="pricing-rates-checked" className="leading-normal">
                        {t("ai.pricing.dialog.ratesChecked")}
                      </Label>
                    </span>
                  </AlertDescription>
                </Alert>
              )}

              {belowCost && (
                <Alert variant="warning">
                  <AlertDescription>
                    <span className="flex items-start gap-3">
                      <Switch
                        id="pricing-below-cost"
                        className="mt-0.5"
                        checked={confirmed}
                        onCheckedChange={(checked) => setConfirmedPrice(checked ? price : null)}
                      />
                      <Label htmlFor="pricing-below-cost" className="leading-normal">
                        {t("ai.pricing.dialog.belowCost")}
                      </Label>
                    </span>
                  </AlertDescription>
                </Alert>
              )}

              <ReasonField
                id="pricing-reason"
                label={t("ai.reason.label")}
                hint={t("ai.reason.hint")}
                error={fieldError(errors.reason)}
                {...register("reason")}
              />
              <p className="text-xs text-muted-foreground">{t("ai.pricing.dialog.pastUnchanged")}</p>
            </>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            {(target.kind === "general" || owner) && (
              <Button type="submit" disabled={isSubmitting || (belowCost && !confirmed) || ratesUnchecked}>
                {isSubmitting && <LoaderCircleIcon className="animate-spin" />}
                {isSubmitting ? t("ai.saving") : t("ai.save")}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
