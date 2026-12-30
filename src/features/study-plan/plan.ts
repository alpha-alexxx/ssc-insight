import "server-only";
import { studyPlanSchema, type PlanDay, type StudyPlan } from "./schema";
import planJson from "@/features/study-plan/data/study-plan.json";

/**
 * Static, validated access to the 50-day study plan. The JSON is source
 * data exported from the RBE PDF; it is parsed against the schema exactly
 * once at module load, so any structural drift fails fast. Nothing here
 * ever writes back — user progress lives in Prisma (plan/progress.ts).
 */

const parsed = studyPlanSchema.parse(planJson) as StudyPlan;

export function getStudyPlan(): StudyPlan {
  return parsed;
}

export function getPlanDays(): PlanDay[] {
  return parsed.daily_targets;
}
