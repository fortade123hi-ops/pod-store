import "server-only";

import { after } from "next/server";

/**
 * Run a best-effort background task after the response has been sent.
 *
 * Uses Next.js `after()` so notifications and other side effects never block
 * the user's response. Falls back to fire-and-forget when called outside a
 * request scope (e.g. scripts or tests).
 */
export function runAfterResponse(task: () => Promise<void>): void {
  const run = async () => {
    try {
      await task();
    } catch (error) {
      console.error(
        "[after] background task failed:",
        error instanceof Error ? error.message : String(error),
      );
    }
  };

  try {
    after(run);
  } catch {
    void run();
  }
}
