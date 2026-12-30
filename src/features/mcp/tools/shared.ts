import "server-only";

/**
 * Small shared helpers for the MCP tool modules.
 *
 * Nothing here decides anything a domain module already decides: it shapes a
 * tool's arguments into the same `Filters` the HTTP API uses, and it bounds
 * arrays so a tool answer stays readable instead of streaming a whole account.
 */

export type FilterInput = {
  type?: string;
  subject?: string[];
  platform?: string;
  from?: string;
  to?: string;
  search?: string;
  tier?: string;
};

/** The most recent `max` entries, and whether anything was left out. */
export function tail<T>(items: readonly T[], max: number): { items: T[]; truncated: boolean } {
  if (items.length <= max) return { items: [...items], truncated: false };
  return { items: items.slice(-max), truncated: true };
}
