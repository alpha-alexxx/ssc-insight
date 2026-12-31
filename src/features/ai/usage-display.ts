import type { AiUsageSummary } from "@/features/ai/client-types";

/**
 * Shared presentation helpers for the daily AI usage summary.
 *
 * Personal keys have no daily caps (`limits.* === null`), so the Ask usage
 * panel and the dashboard coach card render honest counts instead of ratios.
 * Client-safe: no server-only imports.
 */

export type UsageLimitRow = {
  id: "requests" | "tokens";
  label: string;
  used: number;
  /** `null` means no daily cap. */
  limit: number | null;
  unit: "requests" | "tokens";
  /** Only set for capped dimensions; resets never apply to unlimited usage. */
  resetsAt?: Date;
};

export function usageLimitRows(usage: AiUsageSummary | null | undefined): UsageLimitRow[] {
  if (!usage) return [];
  const resets = usage.resetAt ? new Date(usage.resetAt) : undefined;
  const validReset = resets && !Number.isNaN(resets.getTime()) ? resets : undefined;
  const requestsLimit = usage.limits.requests ?? null;
  const tokensLimit = usage.limits.tokens ?? null;
  return [
    {
      id: "requests",
      label: "Requests today",
      used: usage.requests,
      limit: requestsLimit,
      unit: "requests",
      ...(requestsLimit != null && validReset ? { resetsAt: validReset } : {}),
    },
    {
      id: "tokens",
      label: "Tokens today",
      used: usage.tokens,
      limit: tokensLimit,
      unit: "tokens",
      ...(tokensLimit != null && validReset ? { resetsAt: validReset } : {}),
    },
  ];
}

/** One-line dashboard coach usage summary. Personal keys read "No daily cap". */
export function coachUsageLine(usage: AiUsageSummary): string {
  const requestsLimit = usage.limits.requests ?? null;
  const tokensLimit = usage.limits.tokens ?? null;
  const requestsText =
    requestsLimit != null
      ? `${usage.requests} / ${requestsLimit} requests`
      : `${usage.requests} requests`;
  const tokensText = `${usage.tokens.toLocaleString("en-IN")} tokens charged`;
  const noCap = requestsLimit == null && tokensLimit == null ? " · No daily cap" : "";
  return `Today: ${requestsText} · ${tokensText}${noCap}`;
}
