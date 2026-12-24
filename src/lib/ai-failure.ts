import type { ParseKeys } from "i18next";

/** Why a user's request got no answer: the reason codes a turn can end with (dental-server, "F" codes). */
const FAILURES: Record<string, ParseKeys> = {
  ai_disabled: "ai.failure.disabled",
  ai_clinic_not_enabled: "ai.failure.clinicNotEnabled",
  ai_voice_not_enabled: "ai.failure.voiceNotEnabled",
  ai_no_subscription: "ai.failure.noSubscription",
  // No longer sent since the prepaid balance; kept for turns that ended with them before.
  ai_payment_overdue: "ai.failure.paymentOverdue",
  ai_budget_reached: "ai.failure.budgetReached",
  ai_daily_cap_reached: "ai.failure.dailyCapReached",
  ai_balance_empty: "ai.failure.balanceEmpty",
  ai_no_model: "ai.failure.noModel",
  ai_audio_format_unsupported: "ai.failure.audioFormat",
  ai_unavailable: "ai.failure.unavailable",
  ai_turn_limit: "ai.failure.turnLimit",
  ai_invalid_model_output: "ai.failure.invalidOutput",
  ai_content_rejected: "ai.failure.contentRejected",
};

/** The text of a turn's failure; none for a code this panel does not know. */
export function failureKey(code: string): ParseKeys | undefined {
  return FAILURES[code];
}
