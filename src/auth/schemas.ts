import { z } from "zod";
import type { ParseKeys } from "i18next";
import type { AppPlatform } from "@/gen/dental/v1/admin_pb";
import { parsePersianDate, parsePersianDateTime } from "@/lib/ai-month";
import { CUSTOM_RATES, PRICING_MODES } from "@/lib/ai-pricing";
import { APK_EXTENSION, APP_KINDS, appKind, MAX_INSTALLER_MEGABYTES } from "@/lib/app-release";
import { DURATION_UNITS, durationSeconds, MAX_DURATION_SECONDS, MIN_DURATION_SECONDS } from "@/lib/duration";
import { CARD_NUMBER_PATTERN, IBAN_PATTERN, normalizeCardNumber, normalizeIban } from "@/lib/payment";
import type { ReleaseDescription } from "@/lib/release-description";
import { isNewerVersion } from "@/lib/version";

/**
 * Form rules. Error messages are translation keys, translated while rendering
 * (see `fieldError` in src/lib/form.ts) so they follow language changes.
 * The server checks everything again.
 */
const message = (key: ParseKeys) => key;

const required = z.string().min(1, message("auth.validation.required"));

export const loginSchema = z.object({
  username: required,
  password: required,
});
export type LoginValues = z.infer<typeof loginSchema>;

// --- The administrator's own account (src/components/profile-dialog.tsx, change-password-dialog.tsx) ---

/** Same rules as the server (CreateAdminRequest in admin.proto). */
const USERNAME_PATTERN = /^[A-Za-z0-9._-]{3,32}$/;

export const profileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(1, message("auth.validation.required"))
    .refine((v) => [...v].length <= 100, message("account.validation.fullNameLength")),
  username: z.string().trim().regex(USERNAME_PATTERN, message("account.validation.username")),
});
export type ProfileValues = z.infer<typeof profileSchema>;

/** At least 8 characters, a lowercase letter, an uppercase letter and a digit; at most 256. */
const strongPassword = z
  .string()
  .refine(
    (v) => v.length >= 8 && v.length <= 256 && /[a-z]/.test(v) && /[A-Z]/.test(v) && /[0-9]/.test(v),
    message("account.validation.weakPassword"),
  );

export const changePasswordSchema = z
  .object({
    currentPassword: required,
    newPassword: strongPassword,
    confirmPassword: required,
  })
  .superRefine((v, ctx) => {
    if (v.confirmPassword !== v.newPassword) {
      ctx.addIssue({ code: "custom", path: ["confirmPassword"], message: message("account.validation.passwordMismatch") });
    }
  });
export type ChangePasswordValues = z.infer<typeof changePasswordSchema>;

// --- Users (src/components/reset-password-dialog.tsx) ------------------------

/** Same rules as the server (ResetUserPasswordRequest in admin.proto). */
export const resetPasswordSchema = z.object({
  temporaryPassword: strongPassword,
});
export type ResetPasswordValues = z.infer<typeof resetPasswordSchema>;

// --- Doctors (src/components/medical-code-dialog.tsx) -----------------------

/** Same rule as the server (SetUserDoctorRequest.medical_code in admin.proto). It stores the code as sent. */
const MEDICAL_CODE_PATTERN = /^[A-Za-z0-9./-]{3,32}$/;

export const medicalCodeSchema = z.object({
  medicalCode: z.string().trim().regex(MEDICAL_CODE_PATTERN, message("users.doctor.code.invalid")),
});
export type MedicalCodeValues = z.infer<typeof medicalCodeSchema>;

// --- Plans (src/components/plan-dialog.tsx) ---------------------------------

/** A whole number typed as text, from `min` to `max`. Same limits as the server (admin.proto). */
const wholeNumber = (min: number, max: number, key: ParseKeys) =>
  z
    .string()
    .trim()
    .refine((v) => /^[0-9]{1,9}$/.test(v) && Number(v) >= min && Number(v) <= max, message(key));

/** Numbers stay text in the form, so the inputs can hold what is typed; converted on submit. */
export const planSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, message("auth.validation.required"))
    // Counted in characters (code points) like the server, not UTF-16 units.
    .refine((v) => [...v].length <= 100, message("plans.validation.nameLength")),
  maxClinics: wholeNumber(1, 1000, "plans.validation.limit"),
  maxDevicesPerClinic: wholeNumber(1, 1000, "plans.validation.limit"),
  durationDays: wholeNumber(1, 3650, "plans.validation.durationDays"),
  // Up to 18 digits always fits the server's int64.
  priceRials: z.string().trim().regex(/^[0-9]{1,18}$/, message("plans.validation.price")),
  // Empty (or 0) means unlimited.
  maxPurchasesPerOwner: z
    .string()
    .trim()
    .refine((v) => v === "" || (/^[0-9]{1,9}$/.test(v) && Number(v) <= 1000), message("plans.validation.maxPurchases")),
  active: z.boolean(),
});
export type PlanValues = z.infer<typeof planSchema>;

// --- Server settings (src/components/duration-dialog.tsx) --------------------

/**
 * A whole number of hours or days, from 1 hour to 30 days like the server. With
 * `useDefault` (a device following the server-wide value) nothing else is checked.
 */
export const durationSchema = z
  .object({
    useDefault: z.boolean(),
    amount: z.string().trim(),
    unit: z.enum(DURATION_UNITS),
  })
  .superRefine((v, ctx) => {
    if (v.useDefault) return;
    const seconds = /^[0-9]{1,6}$/.test(v.amount) ? durationSeconds(Number(v.amount), v.unit) : 0;
    if (seconds < MIN_DURATION_SECONDS || seconds > MAX_DURATION_SECONDS) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: message("duration.validation.range") });
    }
  });
export type DurationValues = z.infer<typeof durationSchema>;

// --- Speech model (src/components/speech-model-dialog.tsx) -------------------

/** Same rule as the server (PublishSpeechModelRequest in admin.proto). */
const VERSION_PATTERN = /^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$/;

/** Checked before the upload, which is long: the version has to be newer than `current`. */
export const speechModelSchema = (current: string | undefined) =>
  z.object({
    files: z.instanceof(FileList).refine((files) => files.length === 1, message("settings.speechModel.validation.file")),
    version: z
      .string()
      .trim()
      .regex(VERSION_PATTERN, { error: message("settings.speechModel.validation.version"), abort: true })
      .refine((v) => isNewerVersion(v, current), message("errors.speechModelNotNewer")),
  });
export type SpeechModelValues = z.infer<ReturnType<typeof speechModelSchema>>;

// --- App releases (src/pages/app-releases-page.tsx) ---------------------------

/** Same rules as the server (CreateAppPlatformRequest and AppPlatform in admin.proto). */
const PLATFORM_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const DESKTOP_KEY_PATTERN = /^(?!phone-)[a-z0-9][a-z0-9_]*-[a-z0-9_]+$/;
const EXTENSION_PATTERN = /^(\.[A-Za-z0-9]{1,10}){1,3}$/;
/** What the apps that exist ask with; the server fixes their kind. */
const FIXED_KINDS: Partial<Record<string, (typeof APP_KINDS)[number]>> = { "windows-x86_64": "desktop", android: "phoneApk" };

/** `taken`: the keys that a new system cannot have. */
export const appPlatformSchema = (taken: string[]) =>
  z
    .object({
      name: z
        .string()
        .trim()
        .refine((v) => v !== "" && [...v].length <= 60, message("appReleases.validation.name")),
      key: z
        .string()
        .trim()
        .regex(PLATFORM_KEY_PATTERN, message("appReleases.validation.key"))
        .refine((v) => !taken.includes(v), message("errors.appPlatformKeyTaken")),
      kind: z.enum(APP_KINDS),
      fileExtension: z.string().trim().regex(EXTENSION_PATTERN, message("appReleases.validation.fileExtension")),
    })
    .superRefine(({ key, kind, fileExtension }, ctx) => {
      const refuse = (path: string, text: ParseKeys) => ctx.addIssue({ code: "custom", path: [path], message: message(text) });
      if (kind === "desktop" && !DESKTOP_KEY_PATTERN.test(key)) refuse("key", "appReleases.validation.desktopKey");
      if ((FIXED_KINDS[key] ?? kind) !== kind) refuse("key", "appReleases.validation.fixedKind");
      if (kind === "phoneApk" && fileExtension !== APK_EXTENSION) refuse("fileExtension", "appReleases.validation.fileExtension");
    });
export type AppPlatformValues = z.infer<ReturnType<typeof appPlatformSchema>>;

/** Same rules as the server (PublishAppReleaseRequest in admin.proto). */
const APP_VERSION_PATTERN = /^(0|[1-9][0-9]{0,3})(\.(0|[1-9][0-9]{0,3})){2}$/;
const appReleaseNotes = z
  .string()
  .trim()
  .refine((v) => [...v].length <= 2000, message("appReleases.validation.notes"));

/** Checked before the upload, which is long. */
export const appReleaseSchema = (platform: AppPlatform) =>
  z
    .object({
      platformKey: z.string(),
      installer: z.instanceof(File, { error: message("appReleases.validation.installer") }),
      /** For the kind "desktop" only: the build's release.json, with the installer's signature. */
      description: z.custom<ReleaseDescription>().optional(),
      version: z.string().trim().regex(APP_VERSION_PATTERN, message("appReleases.validation.version")),
      forced: z.boolean(),
      notes: appReleaseNotes,
    })
    .superRefine(({ installer, description, version }, ctx) => {
      const refuse = (path: string, key: ParseKeys) => ctx.addIssue({ code: "custom", path: [path], message: message(key) });
      const kind = appKind(platform);
      if (!installer.name.toLowerCase().endsWith(platform.fileExtension.toLowerCase()))
        refuse("installer", "appReleases.validation.extension");
      else if (installer.size > MAX_INSTALLER_MEGABYTES[kind] * 1024 * 1024) refuse("installer", "appReleases.validation.size");
      if (!isNewerVersion(version, platform.release?.version)) refuse("version", "errors.appReleaseNotNewer");
      if (kind !== "desktop") return;
      if (!description) return refuse("description", "appReleases.validation.description");
      if (installer.name !== description.file) refuse("installer", "appReleases.validation.otherFile");
      if (version !== description.version) refuse("version", "appReleases.validation.otherVersion");
    });
export type AppReleaseValues = z.infer<ReturnType<typeof appReleaseSchema>>;

export const appReleaseEditSchema = z.object({
  notes: appReleaseNotes,
  /** Older apps have to update; empty: none has to. */
  minimumVersion: z.string(),
});
export type AppReleaseEditValues = z.infer<typeof appReleaseEditSchema>;

// --- Subscriptions (src/pages/subscriptions-page.tsx) -------------------------

export const sellSubscriptionSchema = z.object({
  planId: z.string().min(1, message("subscriptions.validation.plan")),
  note: z
    .string()
    .trim()
    .refine((v) => [...v].length <= 500, message("subscriptions.validation.noteLength")),
});
export type SellSubscriptionValues = z.infer<typeof sellSubscriptionSchema>;

// --- Payments (src/components/approve-payment-dialog.tsx, reject-payment-dialog.tsx) ---

export const approvePaymentSchema = z.object({
  note: z
    .string()
    .trim()
    .refine((v) => [...v].length <= 500, message("subscriptions.validation.noteLength")),
});
export type ApprovePaymentValues = z.infer<typeof approvePaymentSchema>;

export const rejectPaymentSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, message("payments.validation.reasonRequired"))
    .refine((v) => [...v].length <= 500, message("payments.validation.reasonLength")),
});
export type RejectPaymentValues = z.infer<typeof rejectPaymentSchema>;

// --- Treatment types (src/components/treatment-type-dialog.tsx) --------------

/**
 * Same rules as the server (CreateTreatmentTypeRequest.name in admin.proto): 1–200
 * characters on one line, sent trimmed. Whether the name is taken, compared as the
 * server compares names, only the server can tell.
 */
export const treatmentTypeSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, message("auth.validation.required"))
    .refine((v) => [...v].length <= 200 && !/\n/.test(v), message("treatmentTypes.validation.nameLength")),
  active: z.boolean(),
});
export type TreatmentTypeValues = z.infer<typeof treatmentTypeSchema>;

// --- Payment accounts (src/components/payment-account-dialog.tsx) ------------

const accountName = z
  .string()
  .trim()
  .min(1, message("auth.validation.required"))
  .refine((v) => [...v].length <= 100, message("paymentAccounts.validation.nameLength"));

/** Card number and IBAN as typed; normalized (src/lib/payment.ts) before checking and on submit. */
export const paymentAccountSchema = z
  .object({
    bankName: accountName,
    holderName: accountName,
    cardNumber: z
      .string()
      .refine((v) => v.trim() === "" || CARD_NUMBER_PATTERN.test(normalizeCardNumber(v)), {
        message: message("paymentAccounts.validation.cardNumber"),
      }),
    iban: z
      .string()
      .refine((v) => v.trim() === "" || IBAN_PATTERN.test(normalizeIban(v)), {
        message: message("paymentAccounts.validation.iban"),
      }),
    // The server's int32.
    position: z
      .string()
      .trim()
      .refine((v) => /^-?[0-9]{1,9}$/.test(v), message("paymentAccounts.validation.position")),
    active: z.boolean(),
  })
  .superRefine((v, ctx) => {
    if (v.cardNumber.trim() === "" && v.iban.trim() === "") {
      ctx.addIssue({
        code: "custom",
        path: ["cardNumber"],
        message: message("paymentAccounts.validation.destinationRequired"),
      });
    }
  });
export type PaymentAccountValues = z.infer<typeof paymentAccountSchema>;

// --- AI pricing (src/components/ai-pricing-dialog.tsx) -------------------------

/** Why an administrator changes something of the AI gateway; goes to its audit log. */
const aiReason = z
  .string()
  .trim()
  .min(1, message("ai.validation.reasonRequired"))
  .refine((v) => [...v].length <= 500, message("ai.validation.reasonLength"));

/** Within `min` (left out itself) and `max`, with at most `digits` decimals. */
const isDecimal = (value: string, digits: number, min: number, max: number) =>
  new RegExp(`^-?[0-9]{1,6}(\\.[0-9]{1,${digits}})?$`).test(value) && Number(value) > min && Number(value) <= max;

/** Up to 18 digits and 6 decimals, like the server (AiCustomRates). */
const RATE_PATTERN = /^[0-9]{1,18}(\.[0-9]{1,6})?$/;

/** Only the fields of the chosen mode, and the start only when it is not "now", are checked. */
export const aiPricingSchema = z
  .object({
    mode: z.enum(PRICING_MODES),
    markupPercent: z.string().trim(),
    multiplier: z.string().trim(),
    rates: z.object({
      inputPerMtokDec: z.string().trim(),
      cachedInputPerMtokDec: z.string().trim(),
      outputPerMtokDec: z.string().trim(),
      audioPerMinuteDec: z.string().trim(),
      imageDec: z.string().trim(),
    }),
    start: z.enum(["now", "later"]),
    startDate: z.string().trim(),
    startTime: z.string().trim(),
    reason: aiReason,
  })
  .superRefine((v, ctx) => {
    const issue = (path: (string | number)[], key: ParseKeys) =>
      ctx.addIssue({ code: "custom", path, message: message(key) });
    if (v.mode === "markup" && !isDecimal(v.markupPercent, 4, -100, 10_000)) {
      issue(["markupPercent"], "ai.validation.markup");
    }
    if (v.mode === "multiplier" && !isDecimal(v.multiplier, 6, 0, 1000)) {
      issue(["multiplier"], "ai.validation.multiplier");
    }
    if (v.mode === "customRates") {
      for (const rate of CUSTOM_RATES) {
        if (!RATE_PATTERN.test(v.rates[rate])) issue(["rates", rate], "ai.validation.rate");
      }
    }
    if (v.start === "later") {
      const start = parsePersianDateTime(v.startDate, v.startTime);
      if (!start) issue(["startDate"], "ai.validation.startDate");
      else if (start.getTime() <= Date.now()) issue(["startDate"], "ai.validation.startPast");
    }
  });
export type AiPricingValues = z.infer<typeof aiPricingSchema>;

export const aiReasonSchema = z.object({ reason: aiReason });
export type AiReasonValues = z.infer<typeof aiReasonSchema>;

// --- AI statements (src/components/pay-ai-statement-dialog.tsx, ai-adjustment-dialog.tsx) ---

/** A payment is always the full amount, so only when, how and why are typed. */
export const aiPaymentSchema = z.object({
  paidOn: z.string().superRefine((v, ctx) => {
    const day = parsePersianDate(v);
    if (!day) ctx.addIssue({ code: "custom", message: message("ai.validation.date") });
    else if (day.getTime() > Date.now()) ctx.addIssue({ code: "custom", message: message("ai.validation.dateFuture") });
  }),
  reference: z
    .string()
    .trim()
    .min(1, message("ai.validation.reference"))
    .refine((v) => [...v].length <= 100, message("ai.validation.reference")),
  reason: aiReason,
});
export type AiPaymentValues = z.infer<typeof aiPaymentSchema>;

export const aiAdjustmentSchema = z.object({
  kind: z.enum(["topUp", "credit", "debit", "trialCredit"]),
  /** "shared" for the balance of all the owner's clinics, or one clinic's ID. */
  balance: z.string(),
  // Up to 18 digits always fits the server's int64.
  amountRials: z.string().trim().regex(/^(?!0+$)[0-9]{1,18}$/, message("ai.validation.amount")),
  reason: aiReason,
});
export type AiAdjustmentValues = z.infer<typeof aiAdjustmentSchema>;
