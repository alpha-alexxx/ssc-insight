/**
 * The API risk model — pure, client-safe, and deliberately declarative.
 *
 * A status panel that merely lists route names tells you nothing about where to
 * look first. This module answers "what breaks worst if this endpoint
 * misbehaves" as a *derived* number: every route declares structured factors,
 * `riskScore()` sums their weights, and `riskTier()` buckets the result. The
 * weights live here as exported data, so the ordering is auditable in a diff
 * and assertable in a test — never a hand-tuned per-route number nobody can
 * argue with.
 *
 * Kept free of `server-only` and of any Prisma import so the panel's client
 * components can rank and label rows without pulling the server bundle in.
 */

export const RISK_FACTORS = [
  "destructive",
  "mutating",
  "billable",
  "core-read",
  "privileged",
  "external-dependency",
  "fanout",
  "public",
] as const;

export type RiskFactor = (typeof RISK_FACTORS)[number];

/**
 * Weights, highest consequence first.
 *
 * `destructive` dominates because a lost mock, plan or cloud file cannot be
 * reconstructed from anywhere else in the product. `fanout` is the lowest
 * positive weight on purpose: an endpoint every page reads is *visible* when it
 * breaks, which is the opposite of dangerous.
 */
export const RISK_WEIGHT: Record<RiskFactor, number> = {
  destructive: 50,
  mutating: 20,
  billable: 20,
  "core-read": 18,
  privileged: 16,
  "external-dependency": 12,
  fanout: 10,
  public: 8,
};

/** One short sentence per factor, shown in the row's detail panel. */
export const RISK_REASON: Record<RiskFactor, string> = {
  destructive: "Removes or overwrites stored data irreversibly",
  mutating: "Creates or updates stored data",
  billable: "Spends a metered third-party quota",
  "core-read": "A primary surface reads it on every load",
  privileged: "Gated by a shared secret or runs unattended",
  "external-dependency": "Depends on a third service being reachable",
  fanout: "Many screens depend on it",
  public: "Reachable without a session",
};

export type RiskTier = "critical" | "high" | "medium" | "low";

/** Tier thresholds, high to low. */
export const RISK_TIER_FLOOR: Record<RiskTier, number> = {
  critical: 68,
  high: 45,
  medium: 20,
  low: 0,
};

export const RISK_TIER_ORDER: RiskTier[] = ["critical", "high", "medium", "low"];

export const RISK_TIER_LABEL: Record<RiskTier, string> = {
  critical: "Critical",
  high: "High",
  medium: "Medium",
  low: "Low",
};

/**
 * Badge tone per tier. `danger` / `warning` / `primary` / `neutral` are the house
 * `badge.tsx` tones, so risk never introduces a colour outside the token set.
 */
export const RISK_TIER_TONE: Record<
  RiskTier,
  "danger" | "warning" | "primary" | "neutral"
> = {
  critical: "danger",
  high: "warning",
  medium: "primary",
  low: "neutral",
};

/** Scores cap here so a route declaring every factor still reads as 100. */
export const RISK_SCORE_MAX = 100;

/**
 * Sum the declared factors, ignoring duplicates, capped at `RISK_SCORE_MAX`.
 *
 * Duplicates are ignored rather than counted twice: a route that lists
 * `mutating` twice is a typo, not a riskier endpoint.
 */
export function riskScore(factors: readonly RiskFactor[]): number {
  let total = 0;
  for (const factor of new Set(factors)) total += RISK_WEIGHT[factor] ?? 0;
  return Math.min(RISK_SCORE_MAX, total);
}

export function riskTier(score: number): RiskTier {
  for (const tier of RISK_TIER_ORDER) {
    if (score >= RISK_TIER_FLOOR[tier]) return tier;
  }
  return "low";
}

/**
 * Every factor a route declared, with the weight it contributed — the detail
 * panel's whole content. Ordered heaviest first so the row explains itself.
 */
export function riskBreakdown(
  factors: readonly RiskFactor[],
): { factor: RiskFactor; weight: number; reason: string }[] {
  return [...new Set(factors)]
    .map((factor) => ({
      factor,
      weight: RISK_WEIGHT[factor] ?? 0,
      reason: RISK_REASON[factor],
    }))
    .sort((a, b) => b.weight - a.weight || a.factor.localeCompare(b.factor));
}
