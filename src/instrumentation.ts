/**
 * Next calls `register` once for each server instance. Delegate to the
 * server-only environment layer only in the Node.js runtime; the production
 * build reports the same contract from `next.config.ts`.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { initializeServerEnv } = await import("./platform/env");
  initializeServerEnv();
}
