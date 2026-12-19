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

export type AdminFieldErrors = Record<string, string>;

/** Signature shared by every admin Server Action used with `useActionState`. */
export type AdminFormAction = (
  prevState: AdminActionState,
  formData: FormData,
) => Promise<AdminActionState>;
