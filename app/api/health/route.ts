import { connection } from "next/server";

/**
 * Lightweight liveness endpoint used by the uptime monitor and keep-warm
 * workflow (`.github/workflows/uptime.yml`).
 *
 * Intentionally does not touch the database or any secret so it stays fast
 * and safe to call from anywhere. Always rendered at request time and never
 * cached.
 */
const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(): Promise<Response> {
  await connection();
  return Response.json(
    {
      ok: true,
      service: "stylek-store",
      timestamp: new Date().toISOString(),
    },
    { headers: NO_STORE },
  );
}
