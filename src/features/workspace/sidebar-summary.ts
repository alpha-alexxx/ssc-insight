import "server-only";

import { database } from "@/platform/db";
import { getStudyPlan } from "@/features/study-plan/plan";
import { planTaskKey } from "@/features/study-plan/schema";
import { countAttempts } from "@/features/attempts/server/attempt-repository";
import { storageConfig } from "@/features/storage/server";
import { usageFor } from "@/features/storage/server";
import { todoStats } from "@/features/tasks/server/task-repository";
import { summarizeSidebar, type SidebarSummary } from "@/features/workspace/sidebar-summary-types";

export type { SidebarSummary } from "@/features/workspace/sidebar-summary-types";

/** Owner-scoped, counts-only metadata for the persistent workspace sidebar. */
export async function getSidebarSummary(userId: string): Promise<SidebarSummary> {
  const storageLimits = storageConfig();
  const validTaskKeys = new Set(
    getStudyPlan().daily_targets.flatMap((day) =>
      day.tasks.map((_, index) => planTaskKey(day.day, index)),
    ),
  );
  const [attempts, schedules, todos, completed, storageUsage] = await Promise.all([
    countAttempts(userId),
    database().studyPlan.count({
      where: { userId, deletedAt: null },
    }),
    todoStats(userId),
    database().planTaskProgress.findMany({
      where: { userId, completed: true },
      select: { taskKey: true },
    }),
    storageLimits.enabled ? usageFor(userId) : null,
  ]);
  return summarizeSidebar({
    attempts,
    todoRollup: todos.rollup,
    schedules,
    completedTaskKeys: completed.map((row) => row.taskKey),
    validTaskKeys,
    storage: storageUsage
      ? {
          usedBytes: storageUsage.usedBytes,
          quotaBytes: storageLimits.quotaBytes,
        }
      : null,
  });
}
