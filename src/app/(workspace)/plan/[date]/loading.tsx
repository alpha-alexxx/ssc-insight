import { PlanDaySkeleton } from "./_plan/day-skeleton";

/**
 * Loading skeleton for /plan/[date] — mirrors the route's real geometry:
 * the day-stepping group, the serif masthead with its three figures, the
 * two-block work section, the habits/revision pair, the notes card and the
 * attempts band beside the context rail.
 */
export default function PlanDayLoading() {
  return <PlanDaySkeleton />;
}
