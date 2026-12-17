import "server-only";

import { database } from "@/lib/db";
import { getStudyPlan } from "@/lib/plan/plan";
import { planTaskKey } from "@/lib/plan/schema";
import { countAttempts } from "@/lib/repository";
import { storageConfig } from "@/lib/storage/config";
import { usageFor } from "@/lib/storage/store";
import { todoStats } from "@/lib/todos";
import { summarizeSidebar, type SidebarSummary } from "./sidebar-summary-types";

export type { SidebarSummary } from "./sidebar-summary-types";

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
