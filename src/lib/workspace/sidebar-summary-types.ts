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
};

export function summarizeSidebar(input: {
  attempts: number;
  todoRollup: { todo: number; inProgress: number; overdue: number };
  schedules: number;
  completedTaskKeys: readonly string[];
  validTaskKeys: ReadonlySet<string>;
}): SidebarSummary {
  const totalAssignments = input.validTaskKeys.size;
  const completedAssignments = new Set(
    input.completedTaskKeys.filter((key) => input.validTaskKeys.has(key)),
  ).size;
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
  };
}
