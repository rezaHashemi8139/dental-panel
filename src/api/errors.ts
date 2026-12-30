import { Code, ConnectError } from "@connectrpc/connect";
import type { ParseKeys } from "i18next";
import type { Message } from "@/i18n/message";

/**
 * The server never sends finished text: an error's message is a stable reason
 * code (dental-server/internal/service/common.go). Reasons the panel can meet,
 * with the text shown for them.
 */
const REASONS: Record<string, ParseKeys> = {
  invalid_argument: "errors.invalidInput",
  invalid_credentials: "errors.invalidCredentials",
  user_disabled: "errors.userDisabled",
  unauthenticated: "errors.sessionEnded",
  user_not_found: "errors.userNotFound",
  // ResetUserPassword and DeleteUser: a clinic created the account and its person has
  // not signed up yet (no username). Neither is allowed until they do.
  user_not_registered: "errors.userNotRegistered",
  plan_not_found: "errors.planNotFound",
  plan_inactive: "errors.planInactive",
  subscription_not_found: "errors.subscriptionNotFound",
  clinic_not_found: "errors.clinicNotFound",
  payment_not_found: "errors.paymentNotFound",
  // Approved, rejected or canceled by the owner meanwhile.
  payment_not_pending: "errors.paymentNotPending",
  // An upgrade, but a later subscription was sold after it was reported.
  renewal_queued: "errors.renewalQueued",
  payment_account_not_found: "errors.paymentAccountNotFound",
  patient_not_found: "errors.patientNotFound",
  // CreateTreatmentType and UpdateTreatmentType. Names are compared loosely (case,
  // repeated spaces, Arabic/Persian letter variants, ZWNJ, tatweel, Persian digits);
  // "invalid" means nothing is left of the name once those are set aside.
  treatment_type_not_found: "errors.treatmentTypeNotFound",
  treatment_type_name_taken: "errors.treatmentTypeNameTaken",
  invalid_treatment_type_name: "errors.invalidTreatmentTypeName",
  // SetInstallationOfflineAccess: the device was deleted meanwhile.
  installation_not_found: "errors.installationNotFound",
  // SetUserDoctor: a doctor needs a medical council code, and no two accounts share one.
  medical_code_required: "errors.medicalCodeRequired",
  medical_code_taken: "errors.medicalCodeTaken",
  // The administrator's own details and password (UpdateProfile, ChangePassword).
  username_taken: "errors.usernameTaken",
  weak_password: "errors.weakPassword",
  password_unchanged: "errors.passwordUnchanged",
  // RESOURCE_EXHAUSTED from Login and ChangePassword: too many wrong passwords for the
  // account or from this address in the last 15 minutes. Not a session problem.
  too_many_attempts: "errors.tooManyAttempts",
  // The upload of a speech model (UploadSpeechModelPart, PublishSpeechModel).
  speech_model_upload_broken: "errors.speechModelUploadBroken",
  speech_model_invalid: "errors.speechModelInvalid",
  speech_model_not_newer: "errors.speechModelNotNewer",
  // The systems that apps are published for.
  app_platform_not_found: "errors.appPlatformNotFound",
  app_platform_key_taken: "errors.appPlatformKeyTaken",
  app_platform_invalid: "errors.appPlatformInvalid",
  // The release on offer was changed or deleted meanwhile (UpdateAppRelease, DeleteAppRelease).
  app_release_not_found: "errors.appReleaseNotFound",
  app_release_changed: "errors.appReleaseChanged",
  app_release_minimum_invalid: "errors.appReleaseMinimumInvalid",
  // The upload of a new app version (UploadAppReleasePart, PublishAppRelease).
  app_release_upload_broken: "errors.appReleaseUploadBroken",
  app_release_invalid: "errors.appReleaseInvalid",
  app_release_other_version: "errors.appReleaseOtherVersion",
  app_release_not_newer: "errors.appReleaseNotNewer",
  // --- AI gateway (dental-server/proto/dental/v1/admin.proto) ---
  // A price at which the company would lose money, saved without confirming it.
  ai_price_below_cost: "errors.aiPriceBelowCost",
  ai_effective_at_past: "errors.aiEffectiveAtPast",
  // The owner already follows the general price.
  ai_override_not_found: "errors.aiOverrideNotFound",
  ai_value_out_of_range: "errors.aiValueOutOfRange",
  ai_model_not_found: "errors.aiModelNotFound",
  // UpdateAiModel: it left the company's catalogue meanwhile.
  ai_model_not_listed: "errors.aiModelNotListed",
  ai_model_not_eligible: "errors.aiModelNotEligible",
  // UpdateAiProvider: the server has no key for the company.
  ai_provider_not_configured: "errors.aiProviderNotConfigured",
  // CheckAiProvider and RefreshAiModels: AI is switched off, so nothing is asked of the company.
  ai_disabled: "errors.aiDisabled",
  // RunAiSpendCheck: another check is running.
  ai_rate_limited: "errors.aiSpendCheckRunning",
  // RefreshAiModels: the company did not answer.
  ai_unavailable: "errors.aiUnavailable",
  // PreviewAiPricing: no dollar rate to turn the cost into rials with.
  ai_rate_not_set: "errors.aiRateNotSet",
  // The detail of a call or turn is deleted after 24 months.
  ai_turn_not_found: "errors.aiTurnNotFound",
  ai_usage_not_found: "errors.aiTurnNotFound",
  // ResolveAiHeldCost: decided meanwhile, or a negative amount, which can only be rejected.
  ai_cost_not_held: "errors.aiCostNotHeld",
  ai_cost_negative: "errors.aiCostNegative",
  // ExportAiUsage: more than 100,000 rows.
  ai_export_too_large: "errors.aiExportTooLarge",
  // Statements: somebody else changed the statement meanwhile, or it may not change that way.
  ai_statement_not_found: "errors.aiStatementNotFound",
  ai_statement_not_provisional: "errors.aiStatementNotProvisional",
  ai_statement_has_open_costs: "errors.aiStatementHasOpenCosts",
  ai_statement_not_finalized: "errors.aiStatementNotFinalized",
  ai_statement_paid: "errors.aiStatementPaid",
  ai_statement_not_voided: "errors.aiStatementNotVoided",
  ai_statement_replaced: "errors.aiStatementReplaced",
  ai_statement_credit_carried: "errors.aiStatementCreditCarried",
  ai_amount_mismatch: "errors.aiAmountMismatch",
  ai_trial_credit_already_granted: "errors.aiTrialCreditGranted",
  // CreateAiAdjustment: an earlier save of the same dialog was booked, with other values than now.
  ai_adjustment_request_reused: "errors.aiAdjustmentRequestReused",
  // The server may not finalize before its database user is separate from the tables' owner.
  ai_database_role_required: "errors.aiDatabaseRoleRequired",
  ai_clock_difference: "errors.aiClockDifference",
  // The server is up but its database is not ready yet.
  unavailable: "errors.serverUnavailable",
};

/** Another administrator changed what a dialog was opened with, so nothing was saved. */
export class ChangedMeanwhileError extends Error {}

/** Whether an API call failed with this reason (e.g. "user_not_found"). */
export function hasReason(error: unknown, reason: string): boolean {
  return error instanceof ConnectError && error.rawMessage === reason;
}

/**
 * The answer of a call the server may not have yet; null when it does not (UNIMPLEMENTED).
 * For the AI pages, whose server part arrives in steps: they say so quietly (AiNotAvailable)
 * instead of failing. Every other error is thrown on.
 */
export async function unlessUnsupported<T>(call: Promise<T>): Promise<T | null> {
  try {
    return await call;
  } catch (error) {
    if (isUnsupported(error)) return null;
    throw error;
  }
}

/** Whether the server does not have the RPC that was called (yet). */
export function isUnsupported(error: unknown): boolean {
  return error instanceof ConnectError && error.code === Code.Unimplemented;
}

/** Whether the server may have done what was asked although the call failed: its answer was lost, or it broke off. */
export function isUncertain(error: unknown): boolean {
  if (!(error instanceof ConnectError)) return true;
  return [Code.Unknown, Code.Unavailable, Code.DeadlineExceeded, Code.Internal].includes(error.code);
}

/** Turns anything an API call threw into a message to show. */
export function toMessage(error: unknown): Message {
  if (error instanceof ChangedMeanwhileError) return { key: "errors.aiChangedMeanwhile" };
  if (!(error instanceof ConnectError)) {
    const details = error instanceof Error ? error.message : String(error);
    return { key: "errors.unknown", params: { details } };
  }

  const reason = REASONS[error.rawMessage];
  if (reason) return { key: reason };

  switch (error.code) {
    // 404: the server does not have this RPC (yet).
    case Code.Unimplemented:
      return { key: "errors.unsupported" };
    // No answer from the server: the network failed, the request timed out, or
    // something in between (e.g. the dev proxy) answered instead of the server.
    case Code.Unknown:
    case Code.Unavailable:
    case Code.DeadlineExceeded:
      return { key: "errors.serverUnreachable" };
    default:
      return { key: "errors.server", params: { details: error.rawMessage || Code[error.code] } };
  }
}
