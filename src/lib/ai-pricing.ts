import { timestampDate } from "@bufbuild/protobuf/wkt";
import {
  AiPricingMode,
  type AiOwnerPricing,
  type AiPricingTerms,
  type AiPricingVersion,
} from "@/gen/dental/v1/admin_ai_pb";

/** How an owner's price is made from what AvalAI charges. Only one is in force at a time. */
export const PRICING_MODES = ["markup", "multiplier", "customRates"] as const;
export type PricingModeName = (typeof PRICING_MODES)[number];

const MODES: Record<PricingModeName, AiPricingMode> = {
  markup: AiPricingMode.MARKUP,
  multiplier: AiPricingMode.MULTIPLIER,
  customRates: AiPricingMode.CUSTOM_RATES,
};

export function toPricingMode(name: PricingModeName): AiPricingMode {
  return MODES[name];
}

export function fromPricingMode(mode: AiPricingMode): PricingModeName | undefined {
  return PRICING_MODES.find((name) => MODES[name] === mode);
}

/** What custom rates charge for, in rials: tokens per million, audio per minute, and each image. */
export const CUSTOM_RATES = [
  "inputPerMtokDec",
  "cachedInputPerMtokDec",
  "outputPerMtokDec",
  "audioPerMinuteDec",
  "imageDec",
] as const;

/** A decimal as typed by a person: "25.0000" reads "25", "1.500000" reads "1.5". */
export function trimDecimal(text: string): string {
  return text.includes(".") ? text.replace(/\.?0+$/, "") : text;
}

/**
 * The profit these terms make on what AvalAI charges, in percent (25 for a markup of 25%
 * or a multiplier of 1.25); undefined for custom rates, which do not follow the cost.
 */
export function profitPercent(terms: AiPricingTerms): number | undefined {
  switch (terms.mode) {
    case AiPricingMode.MARKUP:
      return Number(terms.markupPercentDec);
    case AiPricingMode.MULTIPLIER:
      // Rounded, so that 1.1 gives 10 and not 10.000000000000009.
      return Math.round((Number(terms.multiplierDec) - 1) * 1e6) / 1e4;
    default:
      return undefined;
  }
}

/**
 * The change of an owner's own price that is waiting for its time, which a new save cancels.
 * An owner without a price in force is listed with the scheduled one itself.
 */
export function scheduledVersion({ version, scheduled }: AiOwnerPricing): AiPricingVersion | undefined {
  if (scheduled) return scheduled;
  const later = version?.effectiveAt && timestampDate(version.effectiveAt).getTime() > Date.now();
  return later ? version : undefined;
}
