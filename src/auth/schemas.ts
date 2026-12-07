import { z } from "zod";
import type { ParseKeys } from "i18next";
import { DURATION_UNITS, durationSeconds, MAX_DURATION_SECONDS, MIN_DURATION_SECONDS } from "@/lib/duration";
import { CARD_NUMBER_PATTERN, IBAN_PATTERN, normalizeCardNumber, normalizeIban } from "@/lib/payment";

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
