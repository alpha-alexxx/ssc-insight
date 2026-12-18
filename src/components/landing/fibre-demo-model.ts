import { LANDING_SUMMARY } from "./fixtures";
import { analyze, filterAttempts } from "@/platform/analytics";
import type { AnalyticsAttempt, DashboardScope, Filters } from "@/features/attempts/domain";
import { dayAssignmentStats, type PlanDayView } from "@/features/study-plan/view-model";
import type { LandingPlanData } from "./plan-facts";

export const DEMO_TARGET = {
  marks: LANDING_SUMMARY.targetMarks,
  maxScore: LANDING_SUMMARY.latestMax,
  percentage: LANDING_SUMMARY.targetPercentage,
  tierLabel: "CGL Tier 2",
  comparable: true,
};
export function demoAnalytics(
  attempts: readonly AnalyticsAttempt[],
  scope: DashboardScope,
  from: string,
) {
  const filtered = filterAttempts([...attempts], { from });
  return analyze(filtered, scope, scope === "full" ? DEMO_TARGET : null);
}
export const demoAttempts = (attempts: readonly AnalyticsAttempt[], filters: Filters) =>
  filterAttempts([...attempts], filters).sort((a, b) => b.completedAt.localeCompare(a.completedAt));
export function toggleDemoItem(done: readonly string[], key: string) {
  return done.includes(key) ? done.filter((item) => item !== key) : [...done, key];
}
export function demoPlanStats(plan: LandingPlanData, done: readonly string[]) {
  const day = {
    tasks: plan.sampleDay.tasks.map((_, i) => ({ completed: done.includes("task-" + i) })),
    checklist: plan.sampleDay.checklist.map((_, i) => ({ done: done.includes("habit-" + i) })),
  } as PlanDayView;
  return dayAssignmentStats(day);
}
