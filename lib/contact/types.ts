/** Shared contact-form types (safe to import from client components). */

export type ContactField = "name" | "email" | "phone" | "subject" | "message";

export type ContactFieldErrors = Partial<Record<ContactField, string>>;

export const CONTACT_FIELDS: readonly ContactField[] = [
  "name",
  "email",
  "phone",
  "subject",
  "message",
];

/** Result returned by `submitContactMessageAction`. */
export type ContactActionResult =
  | {
      status: "success";
      message: string;
    }
  | {
      status: "error";
      message: string;
      fieldErrors?: ContactFieldErrors;
    };
