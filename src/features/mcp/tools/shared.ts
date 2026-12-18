import "server-only";
import type { Filters } from "@/features/attempts/domain";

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

/**
 * The client-expressible filter set. `examId` and the active tier are injected
 * by the caller from the live workspace scope, never taken from a tool argument
 * — the same rule `attemptFiltersFrom` enforces for HTTP requests.
 */
export function toFilters(input: FilterInput): Filters {
  return {
    type: input.type,
    subject: input.subject,
    platform: input.platform ? [input.platform] : undefined,
    from: input.from,
    to: input.to,
    search: input.search,
    tier: input.tier,
  };
}

/** The most recent `max` entries, and whether anything was left out. */
export function tail<T>(items: readonly T[], max: number): { items: T[]; truncated: boolean } {
  if (items.length <= max) return { items: [...items], truncated: false };
  return { items: items.slice(-max), truncated: true };
}

/** ISO dates, as every domain schema in this app spells them. */
export const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
