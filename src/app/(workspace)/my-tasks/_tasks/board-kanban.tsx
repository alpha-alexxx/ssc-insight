"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ListKanbanGrouped,
  type KanbanGroup,
  type KanbanTask,
} from "@/features/tasks/client/grouped-task-list";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu } from "@/components/ui/dropdown-menu";
import { PlainIcon } from "@/components/ui/icon";
import { ProgressRule, statusOf } from "@/features/study-plan/client/plan-shared";
import { addIsoDays, linkHost, safeHttpUrlCore } from "@/features/study-plan/view-model";
import { describeDeadline } from "@/platform/deadline-descriptor";
import { cn } from "@/components/ui/class-names";
import { shortDate } from "@/platform/format";
import { groupColor } from "@/features/tasks/client/group-color";
import { toast } from "@/components/ui/toast-stack";
import type { Task, TaskGroup, TaskStatus } from "@/features/tasks/client/types";

/** The board's fixed sections, in work order. Overdue and Undated are
 * derived states, not statuses — dropping into them snaps back. */
const SECTIONS: KanbanGroup[] = [
  { id: "overdue", label: "Overdue", color: "var(--destructive)" },
  { id: "todo", label: "To do", color: "var(--muted-foreground)" },
  {
    id: "in_progress",
    label: "In progress",
    color: "var(--primary)",
    limit: 5,
  },
  { id: "completed", label: "Done", color: "var(--success)", done: true },
  { id: "undated", label: "Undated", color: "var(--muted)" },
];

function sectionOf(task: Task, today: string): string {
  const display = statusOf(task, today);
  if (display === "overdue") return "overdue";
  if (display === "completed") return "completed";
  if (display === "in_progress") return "in_progress";
  return task.dueDate ? "todo" : "undated";
}

/**
 * The board: Hyperblur's grouped task list carrying the task pool —
 * Overdue → To do → In progress (WIP 5) → Done (collapsed) → Undated.
 * Dragging between sections changes status through the version-checked PATCH
 * (derived sections snap back); dragging inside a section is visual only
 * because card order is a fixed priority→due sort. Appends load on scroll,
 * paused while a drag is active.
 */
export function BoardKanban({
  tasks,
  today,
  groups,
  pendingIds,
  hasMore,
  total,
  loaded,
  loadingMore,
  onLoadMore,
  onStatus,
  onEdit,
  onReschedule,
  onTrash,
}: {
  tasks: Task[];
  today: string;
  groups: TaskGroup[];
  pendingIds: Set<string>;
  hasMore: boolean;
  total: number;
  loaded: number;
  loadingMore: boolean;
  onLoadMore: () => void;
  onStatus: (task: Task, next: TaskStatus) => void;
  onEdit: (task: Task) => void;
  onReschedule: (task: Task) => void;
  onTrash: (task: Task) => void;
}) {
  const groupNames = useMemo(
    () => new Map(groups.map((group) => [group.id, group.name])),
    [groups],
  );
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);

  const cards = useMemo(
    () =>
      tasks.map((task) => {
        const section = sectionOf(task, today);
        const display = statusOf(task, today);
        const done = display === "completed";
        const name = task.groupId ? groupNames.get(task.groupId) : undefined;
        const color = name ? groupColor(name) : undefined;
        const host = task.url && safeHttpUrlCore(task.url) ? linkHost(task.url) : null;
        const subtasksDone = task.subtasks.filter((s) => s.completed).length;
        const deadline = done ? null : describeDeadline(task.dueDate, today);
        const dueLabel = !task.dueDate
          ? null
          : task.dueDate === today && !done
            ? "Today"
            : task.dueDate === addIsoDays(today, 1) && !done
              ? "Tomorrow"
              : shortDate(task.dueDate);
        const pending = pendingIds.has(task.id);
        const card: KanbanTask = {
          id: task.id,
          title: task.title,
          group: section,
          done,
          onOpen: () => onEdit(task),
          leading: (
            <Checkbox
              size="sm"
              checked={done}
              disabled={pending}
              aria-label={done ? `Reopen ${task.title}` : `Mark ${task.title} done`}
              onCheckedChange={() => onStatus(task, done ? "todo" : "completed")}
            />
          ),
          chips: (
            <>
              {name && color ? (
                <span className="inline-flex max-w-36 items-center gap-1 truncate rounded-full bg-muted px-1.5 py-0.5">
                  <span
                    aria-hidden="true"
                    className="size-1.5 shrink-0 rounded-full"
                    style={{ background: color }}
                  />
                  <span className="truncate">{name}</span>
                </span>
              ) : null}
              {task.subtasks.length > 0 && (
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  {subtasksDone}/{task.subtasks.length}
                  <ProgressRule
                    done={subtasksDone}
                    total={task.subtasks.length}
                    label={`${task.title} subtasks`}
                    className="w-10"
                  />
                </span>
              )}
              {host && (
                <a
                  href={task.url ?? "#"}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  aria-label={`Open ${host} link for ${task.title} in a new tab`}
                  title={`Open ${host}`}
                  className="inline-flex max-w-32 items-center gap-1 truncate rounded-full bg-card px-1.5 py-0.5 shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent hover:text-primary"
                >
                  <span
                    className="flex size-5 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-muted text-xs font-semibold uppercase"
                    aria-hidden="true"
                  >
                    {host.replace(/^www\./, "").charAt(0)}
                  </span>
                  <span className="truncate">{task.resourceLabel || "Open resource"}</span>
                </a>
              )}
              {section === "undated" && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onReschedule(task);
                  }}
                  className="inline-flex items-center rounded-full bg-warning/15 px-1.5 py-0.5 font-medium text-foreground"
                >
                  Set date
                </button>
              )}
            </>
          ),
          meta: (
            <>
              {deadline ? (
                <span
                  className={cn(
                    "font-medium tabular-nums",
                    deadline.tone === "warning"
                      ? "text-warning"
                      : deadline.tone === "primary"
                        ? "text-primary"
                        : "text-muted-foreground",
                  )}
                >
                  {deadline.label}
                  {deadline.days < 0 && task.dueDate ? ` · ${shortDate(task.dueDate)}` : ""}
                </span>
              ) : dueLabel ? (
                <span
                  className={
                    dueLabel === "Today" || dueLabel === "Tomorrow"
                      ? "font-medium text-primary"
                      : undefined
                  }
                >
                  {done && task.dueDate ? `Was due ${dueLabel}` : dueLabel}
                </span>
              ) : null}
              <span
                className={cnPriority(task.priority, done)}
                title={`Priority: ${task.priority}`}
              >
                {task.priority === "high" ? "High" : task.priority === "low" ? "Low" : "·"}
              </span>
            </>
          ),
          actions: (
            <DropdownMenu
              trigger={
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7"
                  aria-label={`More actions for ${task.title}`}
                  disabled={pending}
                >
                  <PlainIcon name="more" size={14} />
                </Button>
              }
              align="end"
              label={`More actions for ${task.title}`}
              items={[
                {
                  type: "item",
                  id: "edit",
                  label: "Edit task",
                  icon: <PlainIcon name="edit" size={13} />,
                  onSelect: () => onEdit(task),
                },
                !done
                  ? {
                      type: "item" as const,
                      id: "start",
                      label: display === "in_progress" ? "Move to To do" : "Start now",
                      icon: <PlainIcon name="check" size={13} />,
                      onSelect: () =>
                        onStatus(task, display === "in_progress" ? "todo" : "in_progress"),
                    }
                  : {
                      type: "item" as const,
                      id: "reopen",
                      label: "Reopen",
                      icon: <PlainIcon name="check" size={13} />,
                      onSelect: () => onStatus(task, "todo"),
                    },
                {
                  type: "item",
                  id: "reschedule",
                  label: "Reschedule…",
                  icon: <PlainIcon name="calendarPlus" size={13} />,
                  onSelect: () => onReschedule(task),
                },
                ...(task.url
                  ? ([
                      {
                        type: "item" as const,
                        id: "copy-link",
                        label: "Copy link",
                        icon: <PlainIcon name="copy" size={13} />,
                        onSelect: () => {
                          void navigator.clipboard
                            ?.writeText(task.url ?? "")
                            .then(() =>
                              toast.success("Link copied", {
                                description: host ?? undefined,
                              }),
                            )
                            .catch(() => toast.error("Could not copy the link"));
                        },
                      },
                    ] satisfies import("@/components/ui/dropdown-menu").MenuEntry[])
                  : []),
                { type: "separator" },
                {
                  type: "item",
                  id: "trash",
                  label: "Move to Trash",
                  icon: <PlainIcon name="trash" size={13} />,
                  destructive: true,
                  onSelect: () => onTrash(task),
                },
              ]}
            />
          ),
        };
        return card;
      }),
    [tasks, today, groupNames, pendingIds, onStatus, onEdit, onReschedule, onTrash],
  );

  // The component reorders its list live during a drag (that is what makes
  // rows make room). Card order on this board is a fixed sort, so the echo is
  // display-only state keyed to the server identity: when the data changes
  // (refetch, status patch), the key no longer matches and the echo is simply
  // not rendered — no reset effect needed. A drop into a derived section
  // (Overdue/Undated) clears the echo directly.
  const serverKey = useMemo(() => cards.map((c) => `${c.id}:${c.group}`).join("|"), [cards]);
  const [echoState, setEchoState] = useState<{
    key: string;
    list: KanbanTask[];
  } | null>(null);
  const echo = echoState && echoState.key === serverKey ? echoState.list : null;

  // Scroll appends pause while a pointer drag is active anywhere on the page.
  const draggingRef = useRef(false);
  useEffect(() => {
    const down = () => {
      draggingRef.current = true;
    };
    const up = () => {
      draggingRef.current = false;
    };
    window.addEventListener("pointerdown", down, { capture: true });
    window.addEventListener("pointerup", up, { capture: true });
    window.addEventListener("pointercancel", up, { capture: true });
    return () => {
      window.removeEventListener("pointerdown", down, { capture: true });
      window.removeEventListener("pointerup", up, { capture: true });
      window.removeEventListener("pointercancel", up, { capture: true });
    };
  }, []);

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting) && !loadingMore && !draggingRef.current)
          onLoadMore();
      },
      { rootMargin: "320px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, loadingMore, onLoadMore]);

  return (
    <div>
      <ListKanbanGrouped
        groups={SECTIONS}
        tasks={echo ?? cards}
        defaultCollapsed={["completed"]}
        accent="var(--primary)"
        aria-label="Task board"
        onChange={(next) => {
          setEchoState({ key: serverKey, list: next });
          let snapped = false;
          for (const item of next) {
            const current = (echo ?? cards).find((c) => c.id === item.id);
            if (!current || current.group === item.group) continue;
            const task = byId.get(item.id);
            if (!task) continue;
            if (item.group === "todo") onStatus(task, "todo");
            else if (item.group === "in_progress") onStatus(task, "in_progress");
            else if (item.group === "completed") onStatus(task, "completed");
            else snapped = true; // derived section — the echo never renders
          }
          if (snapped) setEchoState(null);
        }}
      />
      {hasMore && (
        <div ref={sentinelRef}>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="mt-3 w-full"
            disabled={loadingMore}
            onClick={onLoadMore}
          >
            {loadingMore ? "Loading…" : `Load 100 more · ${loaded} of ${total}`}
          </Button>
        </div>
      )}
      {total > loaded && (
        <p className="mt-2 text-center text-xs text-muted-foreground">
          {total - loaded} more beyond the loaded pages
        </p>
      )}
    </div>
  );
}

function cnPriority(priority: string, done: boolean) {
  if (done) return "text-muted-foreground/50";
  if (priority === "high")
    return "rounded-full bg-primary/10 px-1.5 py-0.5 font-medium text-primary";
  if (priority === "low") return "text-muted-foreground/70";
  return "text-muted-foreground/50";
}
