/**
 * TanStack Query keys for the API status panel.
 *
 * Two resources: the stored history (read on the server and prefetched into the
 * boundary, so the first paint is real HTML) and the live sweep, which is only
 * ever produced client-side because it costs the caller rate-limit tokens.
 */

export const statusKeys = {
  all: ["status"] as const,
  history: (userId: string) => [...statusKeys.all, "history", userId] as const,
  check: (userId: string) => [...statusKeys.all, "check", userId] as const,
};
