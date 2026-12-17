import "server-only";

import { database } from "@/lib/db";
import { getStudyPlan } from "@/lib/plan/plan";
import { planTaskKey } from "@/lib/plan/schema";
import { countAttempts } from "@/lib/repository";
import { todoStats } from "@/lib/todos";
import { summarizeSidebar, type SidebarSummary } from "./sidebar-summary-types";

export type { SidebarSummary } from "./sidebar-summary-types";

/** Owner-scoped, counts-only metadata for the persistent workspace sidebar. */
export async function getSidebarSummary(userId: string): Promise<SidebarSummary> {
  const validTaskKeys = new Set(
    getStudyPlan().daily_targets.flatMap((day) =>
      day.tasks.map((_, index) => planTaskKey(day.day, index)),
    ),
  );
  const [attempts, schedules, todos, completed] = await Promise.all([
    countAttempts(userId),
    database().studyPlan.count({
      where: { userId, deletedAt: null },
    }),
    todoStats(userId),
    database().planTaskProgress.findMany({
      where: { userId, completed: true },
      select: { taskKey: true },
    }),
  ]);
  return summarizeSidebar({
    attempts,
    todoRollup: todos.rollup,
    schedules,
    completedTaskKeys: completed.map((row) => row.taskKey),
    validTaskKeys,
  });
}
