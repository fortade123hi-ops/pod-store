/**
 * Shared, client-safe types for the admin dashboard.
 * Server-only helpers live in `lib/admin/auth.ts`, queries and `*-actions.ts`.
 */

export type AdminActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const IDLE_ADMIN_ACTION_STATE: AdminActionState = { status: "idle" };

/**
 * State returned by the admin login + MFA verification Server Actions.
 * `mfa_required` means the password was correct and this admin has a verified
 * authenticator factor, so the login form must ask for the 6-digit code.
 */
export type AdminLoginState = {
  status: "idle" | "error" | "success" | "mfa_required";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Account email shown on the MFA step. */
  email?: string;
};

export const IDLE_ADMIN_LOGIN_STATE: AdminLoginState = { status: "idle" };

/** State returned by the TOTP enrollment / disable Server Actions. */
export type MfaEnrollmentState = {
  status: "idle" | "error" | "success" | "enroll_pending";
  message?: string;
  fieldErrors?: Record<string, string>;
  /** Pending (unverified) factor id once enrollment has started. */
  factorId?: string;
  /** `data:image/svg+xml` QR code returned by Supabase Auth. */
  qrCode?: string;
  /** Base32 setup secret for manual entry in authenticator apps. */
  secret?: string;
};

export const IDLE_MFA_ENROLLMENT_STATE: MfaEnrollmentState = { status: "idle" };

export type AdminFieldErrors = Record<string, string>;

/** Signature shared by every admin Server Action used with `useActionState`. */
export type AdminFormAction = (
  prevState: AdminActionState,
  formData: FormData,
) => Promise<AdminActionState>;
