import { defineRoute } from "@/platform/route-handler";
import { todoStats } from "@/features/tasks/server/task-repository";

/**
 * Aggregate, privacy-safe board stats for the /my-tasks KPI strip: status
 * rollup, completion streak, 7-day completion rate, and today's weighted
 * units — all computed server-side (counts only — no titles, notes, or ids).
 * The AI todo route reads the same rollup/rate/streak numbers from the same
 * helpers, so the strip and the assistant can never disagree.
 */
export const GET = defineRoute({}, async ({ user }) => ({
  data: await todoStats(user.id),
}));
