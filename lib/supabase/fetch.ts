/**
 * `fetch` wrapper with a per-request timeout for Supabase clients.
 *
 * Prevents a stalled Supabase request from hanging a page render or Server
 * Action indefinitely. Works in Node.js (server) and modern browsers (client)
 * because `AbortSignal.timeout` and `AbortSignal.any` are available in both.
 */
export function createFetchWithTimeout(timeoutMs: number): typeof fetch {
  return ((input: RequestInfo | URL, init?: RequestInit) => {
    const timeoutSignal = AbortSignal.timeout(timeoutMs);
    const signal = init?.signal
      ? AbortSignal.any([init.signal, timeoutSignal])
      : timeoutSignal;
    return fetch(input, { ...init, signal });
  }) as typeof fetch;
}
