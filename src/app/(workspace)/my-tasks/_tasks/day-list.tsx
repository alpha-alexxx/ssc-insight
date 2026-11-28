"use client";

import { TaskRow } from "@/components/shared/tasks/task-row";
import { groupColor } from "@/components/shared/tasks/group-color";
import { TasksEmptyState } from "./tasks-empty-state";
import { longDate } from "@/lib/format";
import type { Task, TaskGroup, TaskStatus } from "@/components/shared/tasks/types";

/**
 * The List view: the selected day's tasks, grouped under their TodoGroup
 * (persisted order, Ungrouped last) with serif group headers and counts.
 * The board owns overdue triage; this view is a clean day of work.
 */
export function DayList({
  date,
  today,
  tasks,
  groups,
  selecting,
  selectedIds,
  pendingIds,
  onToggleSelected,
  onStatus,
  onEdit,
  onReschedule,
  onPostpone,
  onDuplicate,
  onTrash,
}: {
  date: string;
  today: string;
  tasks: Task[];
  groups: TaskGroup[];
  selecting: boolean;
  selectedIds: Set<string>;
  pendingIds: Set<string>;
  onToggleSelected: (id: string) => void;
  onStatus: (task: Task, next: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onReschedule: (task: Task) => void;
  onPostpone: (task: Task) => void;
  onDuplicate: (task: Task) => void;
  onTrash: (task: Task) => void;
}) {
  const sections = groupSections(tasks, groups);
  if (tasks.length === 0) {
    return (
      <TasksEmptyState
        title={`Nothing scheduled for ${longDate(date)}`}
        detail="Add a task below and it will be due on this day."
      />
    );
  }
  return (
    <div className="space-y-5">
      {sections.map((section) => (
        <section
          key={section.key}
          aria-label={`${section.label}: ${section.tasks.length} tasks`}
        >
          <div className="flex items-baseline justify-between gap-2 border-b border-border bg-muted/30 px-3 py-2">
            <h3 className="flex min-w-0 items-center gap-2 font-serif text-[15px] text-foreground">
              {section.color ? (
                <span
                  aria-hidden="true"
                  className="size-2 shrink-0 rounded-full"
                  style={{ background: section.color }}
                />
              ) : null}
              <span className="min-w-0 truncate">{section.label}</span>
            </h3>
            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {section.tasks.length}
            </span>
          </div>
          <ul>
            {section.tasks.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                today={today}
                groupName={section.key ? section.label : undefined}
                selecting={selecting}
                selected={selectedIds.has(task.id)}
                pending={pendingIds.has(task.id)}
                onToggleSelected={() => onToggleSelected(task.id)}
                onCycleStatus={(next) => onStatus(task, next)}
                onEdit={() => onEdit(task)}
                onReschedule={() => onReschedule(task)}
                onPostpone={() => onPostpone(task)}
                onDuplicate={() => onDuplicate(task)}
                onTrash={() => onTrash(task)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

/** Group sections in persisted group order, Ungrouped last. */
function groupSections(tasks: Task[], groups: TaskGroup[]) {
  const buckets = new Map<string, Task[]>();
  for (const task of tasks) {
    const key = task.groupId ?? "";
    const bucket = buckets.get(key);
    if (bucket) bucket.push(task);
    else buckets.set(key, [task]);
  }
  const sections: {
    key: string;
    label: string;
    color?: string;
    tasks: Task[];
  }[] = [];
  for (const group of groups) {
    const items = buckets.get(group.id);
    if (items?.length)
      sections.push({
        key: group.id,
        label: group.name,
        color: groupColor(group.name),
        tasks: items,
      });
  }
  const ungrouped = buckets.get("");
  if (ungrouped?.length)
    sections.push({ key: "", label: "Ungrouped", tasks: ungrouped });
  return sections;
}
