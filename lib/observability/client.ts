/**
 * Client-safe helper used by the React error boundaries to report a browser
 * error to `POST /api/errors/client`. Best-effort only: it never throws and
 * sends just a short message, digest, boundary name and current path (no
 * cookies, no form values, no stack trace).
 */

export type ClientErrorBoundary =
  | "storefront"
  | "admin"
  | "global"
  | "route"
  | "client";

export function reportClientError(
  error: unknown,
  boundary: ClientErrorBoundary = "route",
): void {
  if (typeof window === "undefined") return;
  try {
    let message = "خطأ غير معروف";
    let digest: string | undefined;
    if (typeof error === "string") {
      message = error;
    } else if (error instanceof Error) {
      message = error.message || error.name || message;
      const rawDigest = (error as Error & { digest?: unknown }).digest;
      if (typeof rawDigest === "string" && rawDigest.trim()) {
        digest = rawDigest.trim();
      }
    } else if (typeof error === "object" && error !== null) {
      const record = error as Record<string, unknown>;
      if (typeof record.message === "string" && record.message.trim()) {
        message = record.message;
      }
      if (typeof record.digest === "string" && record.digest.trim()) {
        digest = record.digest.trim();
      }
    }

    const body = JSON.stringify({
      message: message.slice(0, 500),
      digest: digest?.slice(0, 100),
      path: window.location.pathname.slice(0, 200),
      boundary,
    });
    if (body.length > 4000) return;

    void fetch("/api/errors/client", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      credentials: "omit",
    }).catch(() => {
      // Ignore network errors: error reporting must never affect the page.
    });
  } catch {
    // Ignore: never let error reporting throw inside an error boundary.
  }
}
