export type SidebarSummary = {
  attempts: number;
  openTasks: number;
  overdueTasks: number;
  schedules: number;
  plan: {
    completedAssignments: number;
    totalAssignments: number;
    completionPct: number;
  };
  /**
   * Null when cloud storage is unavailable. A configured empty library keeps
   * a numeric zero so the footer can distinguish it from missing data.
   */
  storage: {
    usedBytes: number;
    quotaBytes: number;
    completionPct: number | null;
  } | null;
};

export function summarizeSidebar(input: {
  attempts: number;
  todoRollup: { todo: number; inProgress: number; overdue: number };
  schedules: number;
  completedTaskKeys: readonly string[];
  validTaskKeys: ReadonlySet<string>;
  storage?: {
    usedBytes: number;
    quotaBytes: number;
  } | null;
}): SidebarSummary {
  const totalAssignments = input.validTaskKeys.size;
  const completedAssignments = new Set(
    input.completedTaskKeys.filter((key) => input.validTaskKeys.has(key)),
  ).size;
  let storage: SidebarSummary["storage"] = null;
  if (input.storage) {
    const usedBytes = Math.max(0, input.storage.usedBytes);
    const quotaBytes = Math.max(0, input.storage.quotaBytes);
    storage = {
      usedBytes,
      quotaBytes,
      completionPct:
        quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : null,
    };
  }
  return {
    attempts: input.attempts,
    openTasks: input.todoRollup.todo + input.todoRollup.inProgress,
    overdueTasks: input.todoRollup.overdue,
    schedules: input.schedules,
    plan: {
      completedAssignments,
      totalAssignments,
      completionPct:
        totalAssignments === 0 ? 0 : Math.round((completedAssignments / totalAssignments) * 100),
    },
    storage,
  };
}
