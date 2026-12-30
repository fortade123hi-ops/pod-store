import type { Instrumentation } from "next";

/**
 * Server instrumentation: initialises best-effort error alerting and forwards
 * unhandled Next.js server errors to Telegram (throttled + sanitised). Does
 * nothing when Telegram is not configured and never throws.
 */
export async function register(): Promise<void> {
  try {
    if (process.env.NEXT_RUNTIME !== "nodejs") return;
    const { isTelegramConfigured } = await import("./lib/telegram/client");
    if (isTelegramConfigured()) {
      console.log("[observability] error alerting enabled (Telegram)");
    }
  } catch (error) {
    console.error(
      "[observability] register failed:",
      error instanceof Error ? error.name : "unknown",
    );
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  try {
    if (process.env.NEXT_RUNTIME !== "nodejs") return;
    const { handleRequestError } = await import("./lib/observability/errors");
    await handleRequestError(error, request, context);
  } catch (reportError) {
    console.error(
      "[observability] onRequestError failed:",
      reportError instanceof Error ? reportError.name : "unknown",
    );
  }
};
