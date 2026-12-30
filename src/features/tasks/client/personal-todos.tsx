"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PlainIcon } from "@/components/ui/icon";
import { Select } from "@/components/ui/select";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { istTodayIso, safeHttpUrlCore } from "@/features/study-plan/view-model";
import { cn } from "@/components/ui/class-names";
import { shortDate as dateLabel, longDate } from "@/platform/format";
import { PersonalCalendar } from "@/features/tasks/client/personal-calendar";
import { TaskEditor } from "@/features/tasks/client/task-editor";
import { TodoAiComposer } from "@/features/tasks/client/ai-composer";
import { useTodoList, useTodoMutations } from "@/features/tasks/client/use-todos-data";

type Subtask = { id: string; title: string; completed: boolean };
type Group = { id: string; name: string };
type Todo = {
  id: string;
  title: string;
  dueDate: string | null;
  notes: string | null;
  priority: string;
  status: string;
  groupId: string | null;
  subtasks: Subtask[];
  version: number;
  deletedAt: string | null;
  url?: string | null;
  resourceLabel?: string | null;
  /** Personal-task category (todos backend always stores a value). */
  category?: string;
};
type Response = {
  items: Todo[];
  groups: Group[];
  total: number;
  page: number;
  limit: number;
  counts: Record<string, number>;
};
type View = "day" | "today" | "overdue" | "upcoming" | "all" | "needsdate" | "completed";
const VIEWS: { id: View; label: string }[] = [
  { id: "day", label: "Selected day" },
  { id: "today", label: "Today" },
  { id: "overdue", label: "Overdue" },
  { id: "upcoming", label: "Upcoming" },
  { id: "all", label: "All" },
  { id: "completed", label: "Completed" },
  { id: "needsdate", label: "Needs date" },
];

/** Personal task categories — mirrors personalTaskCategories in
 * lib/plan/progress.ts (the /api/tasks enum) and the todos backend default. */
const TASK_CATEGORIES: { id: string; label: string; icon: string; tile: string }[] = [
  { id: "practice", label: "Practice", icon: "file", tile: "bg-primary/10 text-primary" },
  { id: "revision", label: "Revision", icon: "refresh", tile: "bg-warning/10 text-warning" },
  {
    id: "error_review",
    label: "Error review",
    icon: "warning",
    tile: "bg-destructive/10 text-destructive",
  },
  { id: "notes", label: "Notes", icon: "fileCheck", tile: "bg-success/10 text-success" },
  { id: "formula", label: "Formula sheet", icon: "quant", tile: "bg-primary/10 text-primary" },
  { id: "other", label: "Custom", icon: "layers", tile: "bg-muted text-muted-foreground" },
];

function categoryMeta(id: string) {
  return TASK_CATEGORIES.find((c) => c.id === id) ?? TASK_CATEGORIES[5];
}

/** Page-level layout (reference): List = day/filtered list, Calendar =
 * month grid + selected-day list, Kanban = pending/completed columns.
 *
 * Hairline rebuild: every surface is composed from semantic tokens — cards
 * are `rounded-2xl bg-card` with the inset hairline border, the checkboxes
 * are the Hairline Checkbox, overlays are the Hairline Dialog/Sheet, and
 * icons are the static vocabulary. All handlers, state and copy are
 * unchanged.
 */
type PageLayout = "list" | "calendar" | "kanban";
export function PersonalTodos({
  initialDate,
  onChanged,
  aiAction,
  compact = false,
  dashboardColumn = false,
  focusDate,
  onOpenAi,
}: {
  initialDate?: string;
  compact?: boolean;
  /** Renders as a single self-contained card for the dashboard column. */
  dashboardColumn?: boolean;
  /** When provided (dashboard), the selected date follows the section's day stepper. */
  focusDate?: string;
  /** Opens the shell AI chat sheet on its Plan-todos tab (no local AI UI). */
  onOpenAi?: () => void;
  onChanged?: () => void;
  aiAction?: React.ReactNode;
}) {
  const [internalDate, setInternalDate] = useState(initialDate ?? istTodayIso());
  /** Controlled when the dashboard's day stepper drives this panel. */
  const date = focusDate ?? internalDate;
  const [view, setView] = useState<View>("day");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [title, setTitle] = useState("");
  const [groupId, setGroupId] = useState("");
  const [editing, setEditing] = useState<Todo | null>(null);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [completion, setCompletion] = useState("all");
  const [priority, setPriority] = useState("all");
  const [groupFilter, setGroupFilter] = useState("all");
  const [sort, setSort] = useState("priority");
  const [confirmTrash, setConfirmTrash] = useState<Todo | null>(null);
  /** Select mode for bulk delete (list layout, full page only). */
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  /** Pending bulk confirm: "selected" ids or "all" matching the query. */
  const [bulkConfirm, setBulkConfirm] = useState<null | "selected" | "all">(null);
  const [rescheduling, setRescheduling] = useState<Todo | null>(null);
  const [newDate, setNewDate] = useState("");
  const [creating, setCreating] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  /** Page layout (reference): list / calendar / kanban. */
  const [layout, setLayout] = useState<PageLayout>("list");
  /** Kanban board data: all open todos (both columns derive from it). */
  const query = new URLSearchParams({
    view,
    date,
    search,
    page: String(page),
    limit: compact ? (dashboardColumn ? "20" : "10") : "50",
    completion,
    priority,
    group: groupFilter,
    sort,
  });
  const { mutateTodoRequest } = useTodoMutations();
  const {
    data,
    error: loadError,
    loading,
    refresh: load,
  } = useTodoList<Response>(query.toString());
  useEffect(() => {
    if (data && page > Math.max(1, Math.ceil(data.total / data.limit))) {
      const timer = window.setTimeout(
        () => setPage(Math.max(1, Math.ceil(data.total / data.limit))),
        0,
      );
      return () => window.clearTimeout(timer);
    }
  }, [data, page]);
  async function mutate(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError("");
    try {
      await mutateTodoRequest(path, method, body);
      onChanged?.();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save. Try again.");
      load();
      return false;
    } finally {
      setBusy(false);
    }
  }
  function clearSelection() {
    setSelectedIds(new Set());
  }
  function toggleSelectMode(next?: boolean) {
    const on = next ?? !selectMode;
    setSelectMode(on);
    clearSelection();
  }
  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function selectView(next: View) {
    setView(next);
    setPage(1);
    clearSelection();
  }
  function selectDate(next: string) {
    if (!next) return;
    setInternalDate(next);
    setView("day");
    setPage(1);
    clearSelection();
  }
  const visibleGroups = [
    ...(data?.groups ?? []).map((g) => ({ id: g.id, name: g.name })),
    { id: "", name: "Ungrouped" },
  ];
  const buckets = new Map<string, Todo[]>();
  for (const task of data?.items ?? []) {
    const key = `${task.dueDate ?? "undated"}|${task.groupId ?? ""}`;
    const bucket = buckets.get(key) ?? [];
    bucket.push(task);
    buckets.set(key, bucket);
  }
  const dashboardCompleted = data?.items.filter((task) => task.status === "completed").length ?? 0;
  const dashboardProgress = data?.total ? Math.round((dashboardCompleted / data.total) * 100) : 0;
  /** Selection honored only for ids on the current page — stale ids from
   * filters/search changes drop off without needing an effect. */
  const pageIds = new Set((data?.items ?? []).map((task) => task.id));
  const visibleSelected = [...selectedIds].filter((id) => pageIds.has(id));
  async function runBulkDelete() {
    if (!bulkConfirm) return;
    const ok =
      bulkConfirm === "selected"
        ? await mutate("/api/todos", "DELETE", {
            ids: visibleSelected,
          })
        : await mutate(`/api/todos?${query}`, "DELETE", { scope: true });
    if (ok) {
      setBulkConfirm(null);
      clearSelection();
    }
  }
  const body = (
    <>
      {!dashboardColumn && (
        <>
          {/* ---- Reference header: tile + title, layout switch, Add task ---- */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="grid size-12 place-items-center rounded-2xl bg-primary/10 text-primary shadow-[inset_0_0_0_1px_var(--border)]"
              >
                <PlainIcon name="check" size={22} />
              </span>
              <div className="min-w-0">
                <h2 className="text-xl font-semibold tracking-tight text-foreground">My tasks</h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Plan assignments and manage your study tasks in one place.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <div role="group" aria-label="Task layout" className="inline-flex gap-1">
                {(
                  [
                    { id: "list", label: "List", icon: "list" },
                    { id: "calendar", label: "Calendar", icon: "calendar" },
                    { id: "kanban", label: "Kanban", icon: "kanban" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={layout === item.id}
                    className={
                      layout === item.id
                        ? "inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary/10 px-3 text-[12px] font-medium text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_35%,transparent)]"
                        : "inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent hover:text-foreground"
                    }
                    onClick={() => {
                      setLayout(item.id);
                      clearSelection();
                    }}
                  >
                    <PlainIcon name={item.icon} size={14} className="shrink-0" />
                    {item.label}
                  </button>
                ))}
              </div>
              <Button type="button" size="sm" onClick={() => setCreating(true)}>
                <PlainIcon name="plus" size={14} /> Add task
              </Button>
            </div>
          </div>

          {/* ---- Clickable KPI cards (reference) ---- */}
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {(
              [
                {
                  id: "all" as View,
                  icon: "clock" as const,
                  tile: "bg-primary/10 text-primary",
                  label: "Pending",
                  value: data?.counts.pending,
                },
                {
                  id: "completed" as View,
                  icon: "success" as const,
                  tile: "bg-success/10 text-success",
                  label: "Completed",
                  value: data?.counts.completed,
                },
                {
                  id: "overdue" as View,
                  icon: "warning" as const,
                  tile: "bg-destructive/10 text-destructive",
                  label: "Overdue",
                  value: data?.counts.overdue,
                },
                {
                  id: "today" as View,
                  icon: "target" as const,
                  tile: "bg-primary/10 text-primary",
                  label: "Focus today",
                  value: data?.counts.today,
                },
              ] as const
            ).map((kpi) => (
              <button
                key={kpi.label}
                type="button"
                onClick={() => {
                  selectView(kpi.id);
                  setLayout("list");
                }}
                aria-pressed={view === kpi.id}
                className={cn(
                  "group flex items-center gap-3 rounded-2xl bg-card px-3.5 py-3 text-left shadow-[inset_0_0_0_1px_var(--border)] transition-colors",
                  view === kpi.id ? "ring-2 ring-primary" : "hover:bg-accent",
                )}
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-lg",
                    kpi.tile,
                  )}
                  aria-hidden="true"
                >
                  <PlainIcon name={kpi.icon} size={15} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-xs font-medium text-muted-foreground">
                    {kpi.label}
                  </span>
                  <span className="block font-serif text-xl leading-tight tabular-nums text-foreground">
                    {kpi.value ?? "—"}
                  </span>
                </span>
                <PlainIcon
                  name="chevronRight"
                  size={14}
                  className="shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                />
              </button>
            ))}
          </div>
        </>
      )}
      <div
        className={cn(
          "grid min-w-0 items-start gap-5",
          !dashboardColumn && "lg:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]",
        )}
      >
        {!dashboardColumn && (
          <aside className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-start-1">
            <section
              className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]"
              aria-label="Task calendar"
            >
              <PersonalCalendar
                selected={date}
                onSelect={selectDate}
                onAdd={() => setCreating(true)}
              />
            </section>
            {data && (
              <section
                className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]"
                aria-label="Tasks summary"
              >
                <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                  <PlainIcon name="report" size={14} className="text-primary" />
                  Tasks summary{" "}
                  <span className="text-xs font-normal text-muted-foreground">
                    (
                    {new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
                      month: "short",
                      year: "numeric",
                      timeZone: "UTC",
                    })}
                    )
                  </span>
                </div>
                <ul className="mt-3 divide-y divide-border text-xs">
                  {(
                    [
                      ["Pending", data.counts.pending, "bg-warning"],
                      ["Completed", data.counts.completed, "bg-success"],
                      ["Overdue", data.counts.overdue, "bg-destructive"],
                      ["Total tasks", data.counts.all, "bg-primary"],
                    ] as const
                  ).map(([label, count, dot]) => (
                    <li key={label} className="flex items-center justify-between gap-2 py-2">
                      <span className="flex items-center gap-2 text-muted-foreground">
                        <span className={cn("size-2 rounded-full", dot)} aria-hidden="true" />
                        {label}
                      </span>
                      <span className="font-medium tabular-nums text-foreground">
                        {count ?? "—"}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section
              className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]"
              aria-label="Quick add"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <PlainIcon name="flash" size={14} className="text-primary" /> Quick add
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {(
                  [
                    ["file", "bg-primary/10 text-primary", "Add mock", "mock"],
                    ["book", "bg-success/10 text-success", "Add sectional", "sectional"],
                    ["target", "bg-warning/10 text-warning", "Add topic", "topic"],
                    ["refresh", "bg-destructive/10 text-destructive", "Add revision", "revision"],
                  ] as const
                ).map(([icon, tile, label, kind]) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      setCreating(true);
                    }}
                    title={`Open the task editor${label === "Add mock" ? "" : ` (file the result under ${kind})`}`}
                    className="flex items-center gap-2 rounded-lg bg-card px-2.5 py-2 text-xs font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent hover:text-primary"
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-[var(--radius-sm)]",
                        tile,
                      )}
                      aria-hidden="true"
                    >
                      <PlainIcon name={icon} size={12} />
                    </span>
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </section>
            <section
              className="rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]"
              aria-label="Focus tools"
            >
              <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                <PlainIcon name="target" size={14} className="text-primary" /> Focus tools
              </div>
              <div className="mt-3 grid gap-2">
                <a
                  href="/calendar"
                  className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent hover:text-primary"
                >
                  <PlainIcon name="calendar" size={13} /> View study plan
                </a>
                <a
                  href="/dashboard"
                  className="inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent hover:text-primary"
                >
                  <PlainIcon name="dashboard" size={13} /> Open dashboard
                </a>
              </div>
            </section>
          </aside>
        )}
        <div
          className={cn(
            "flex min-w-0 flex-col gap-4",
            !dashboardColumn && "lg:col-start-1 lg:row-start-1",
          )}
        >
          {compact && <OverdueTodoPreview selectedDate={date} onEdit={setEditing} />}
          {!compact && !dashboardColumn && (
            <details data-ai-planner className="border-b border-border pb-3">
              <summary className="cursor-pointer text-xs font-medium text-foreground">
                Plan tasks with AI
              </summary>
              <div className="mt-3">{aiAction ?? <TodoAiComposer onChanged={onChanged} />}</div>
            </details>
          )}
          {!dashboardColumn && layout === "kanban" ? (
            <KanbanBoard
              date={date}
              busy={busy}
              onEdit={setEditing}
              groupsOpen={groupsOpen}
              onToggleGroups={() => setGroupsOpen(!groupsOpen)}
            />
          ) : (
            <>
              <div className="overflow-hidden">
                <div
                  className={cn(
                    "flex flex-wrap items-center justify-between gap-2",
                    dashboardColumn ? "mb-4" : "mb-3",
                  )}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <h3
                      id={dashboardColumn ? "dashboard-personal-date" : undefined}
                      className={cn(
                        "font-serif text-foreground",
                        dashboardColumn ? "text-[1.1875rem]" : "text-xl",
                      )}
                    >
                      {dashboardColumn ? dateLabel(date) : `Tasks for ${longDate(date)}`}
                    </h3>
                    {!dashboardColumn && (
                      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                        {new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                          timeZone: "UTC",
                        })}
                      </span>
                    )}
                  </div>
                  {dashboardColumn ? (
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {data ? `${data.total} ${data.total === 1 ? "task" : "tasks"}` : "…"}
                    </p>
                  ) : (
                    !compact && (
                      <div className="flex shrink-0 items-center gap-3">
                        <div className="flex items-center gap-2 text-xs tabular-nums text-muted-foreground">
                          <span>
                            {data?.items.filter((t) => t.status === "completed").length ?? 0}/
                            {data?.total ?? 0} completed
                          </span>
                          <span className="h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                            <span
                              className="block h-full rounded-full bg-primary tonal-track transition-[width] duration-200"
                              style={{
                                width: `${
                                  data?.total
                                    ? (data.items.filter((t) => t.status === "completed").length /
                                        data.total) *
                                      100
                                    : 0
                                }%`,
                              }}
                            />
                          </span>
                        </div>
                        {date !== istTodayIso() && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => selectDate(istTodayIso())}
                          >
                            Today
                          </Button>
                        )}
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => setGroupsOpen(!groupsOpen)}
                          aria-expanded={groupsOpen}
                        >
                          Manage groups
                        </Button>
                      </div>
                    )
                  )}
                </div>
                <div className="flex flex-col gap-2">
                  <form
                    className={cn(
                      dashboardColumn
                        ? "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(7rem,9rem)_auto]"
                        : "flex flex-wrap items-center gap-2",
                    )}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!title.trim()) return;
                      if (
                        await mutate("/api/todos", "POST", {
                          title: title.trim(),
                          dueDate: date,
                          groupId: groupId || null,
                        })
                      ) {
                        setTitle("");
                        selectView("day");
                        input.current?.focus();
                      }
                    }}
                  >
                    <label className="sr-only" htmlFor="quick-todo-title">
                      New todo title
                    </label>
                    <div
                      className={cn(
                        "relative min-w-0 flex-1",
                        dashboardColumn && "col-span-2 sm:col-span-1",
                        !dashboardColumn && "basis-48",
                      )}
                    >
                      <Input
                        ref={input}
                        id="quick-todo-title"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        maxLength={200}
                        required
                        aria-label="New todo title"
                        placeholder={`Add a todo for ${dateLabel(date)}…`}
                        leading={dashboardColumn ? <PlainIcon name="list" size={14} /> : undefined}
                        disabled={busy}
                      />
                    </div>
                    <label className="sr-only" htmlFor="quick-todo-group">
                      Todo group
                    </label>
                    <div className={cn(dashboardColumn ? "min-w-0" : "w-auto max-w-40")}>
                      <Select
                        hideLabel
                        size="sm"
                        label="Todo group"
                        value={groupId}
                        onValueChange={setGroupId}
                        disabled={busy}
                        options={visibleGroups.map((g) => ({
                          value: g.id,
                          label: g.name,
                        }))}
                      />
                    </div>
                    {dashboardColumn ? (
                      <Button
                        type="submit"
                        size="sm"
                        disabled={busy || !title.trim()}
                        className="shrink-0 px-3"
                      >
                        <PlainIcon name="plus" size={14} /> Add
                      </Button>
                    ) : (
                      <Button disabled={busy || !title.trim()}>
                        <PlainIcon name="plus" size={16} />
                        Add todo
                      </Button>
                    )}
                  </form>
                  {dashboardColumn && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Press Enter to add. Open a task to add notes, priority, or subtasks.
                    </p>
                  )}
                  {!dashboardColumn && (
                    <p className="text-xs text-muted-foreground">
                      Press Enter to add another. Add notes, priority, or subtasks using Edit.
                    </p>
                  )}
                </div>
                {!dashboardColumn && !compact && (
                  <div
                    className="mt-3 flex flex-wrap items-center gap-1.5"
                    aria-label="Personal task categories"
                  >
                    {TASK_CATEGORIES.map((cat) => (
                      <span
                        key={cat.id}
                        className="inline-flex items-center gap-1.5 rounded-full bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground shadow-[inset_0_0_0_1px_var(--border)]"
                      >
                        <span
                          className={cn(
                            "flex size-4 items-center justify-center rounded-[var(--radius-sm)]",
                            cat.tile,
                          )}
                          aria-hidden="true"
                        >
                          <PlainIcon name={cat.icon as "file"} size={10} />
                        </span>
                        {cat.label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
              {groupsOpen && (
                <section
                  className="space-y-4 rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]"
                  aria-label="Manage todo groups"
                >
                  <div>
                    <h3 className="text-base font-semibold text-foreground">Your groups</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Groups are shared across dates. Removing a group keeps its todos under
                      Ungrouped.
                    </p>
                  </div>
                  <form
                    className="flex gap-2"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (
                        await mutate("/api/todos/groups", "POST", {
                          name: groupName.trim(),
                        })
                      )
                        setGroupName("");
                    }}
                  >
                    <Input
                      aria-label="New group name"
                      placeholder="e.g. Maths revision"
                      value={groupName}
                      maxLength={80}
                      onChange={(e) => setGroupName(e.target.value)}
                      required
                      className="flex-1"
                    />
                    <Button disabled={busy || !groupName.trim()}>Create group</Button>
                  </form>
                  {data?.groups.map((g) => (
                    <GroupRow
                      key={g.id}
                      group={g}
                      busy={busy}
                      mutate={mutate}
                      onDelete={() => {
                        if (groupId === g.id) setGroupId("");
                      }}
                    />
                  ))}
                </section>
              )}
              <Sheet
                open={filtersOpen}
                onOpenChange={setFiltersOpen}
                side="right"
                width={384}
                title="Filters & sorting"
                description="Filter your task list. Calendar markers show every personal task."
              >
                <div className="grid grid-cols-2 gap-3 pb-2">
                  <Select
                    hideLabel
                    label="Status"
                    value={completion}
                    onValueChange={(value) => {
                      setCompletion(value);
                      setPage(1);
                      clearSelection();
                    }}
                    options={[
                      { value: "all", label: "All statuses" },
                      { value: "pending", label: "Pending" },
                      { value: "completed", label: "Completed" },
                    ]}
                  />
                  <Select
                    hideLabel
                    label="Priority"
                    value={priority}
                    onValueChange={(value) => {
                      setPriority(value);
                      setPage(1);
                      clearSelection();
                    }}
                    options={[
                      { value: "all", label: "All priorities" },
                      { value: "high", label: "High" },
                      { value: "normal", label: "Normal" },
                      { value: "low", label: "Low" },
                    ]}
                  />
                  <Select
                    hideLabel
                    label="Group"
                    value={groupFilter}
                    onValueChange={(value) => {
                      setGroupFilter(value);
                      setPage(1);
                      clearSelection();
                    }}
                    options={[
                      { value: "all", label: "All groups" },
                      { value: "ungrouped", label: "Ungrouped" },
                      ...(data?.groups ?? []).map((g) => ({
                        value: g.id,
                        label: g.name,
                      })),
                    ]}
                  />
                  <Select
                    hideLabel
                    label="Sort"
                    value={sort}
                    onValueChange={(value) => {
                      setSort(value);
                      setPage(1);
                      clearSelection();
                    }}
                    options={[
                      { value: "priority", label: "Priority" },
                      { value: "date", label: "Due date" },
                      { value: "newest", label: "Newest first" },
                      { value: "title", label: "Title" },
                    ]}
                  />
                </div>
              </Sheet>
              {!dashboardColumn && (
                <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
                  <div
                    role="group"
                    aria-label="Personal todo views"
                    className="flex flex-wrap items-center gap-1"
                  >
                    {(compact
                      ? VIEWS.filter((item) => item.id === "day")
                      : VIEWS.filter((item) => item.id !== "needsdate")
                    ).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={view === item.id}
                        onClick={() => selectView(item.id)}
                        className={cn(
                          "min-h-9 border-b-2 px-3 text-[13px] font-medium transition-colors",
                          view === item.id
                            ? "border-primary text-foreground"
                            : "border-transparent text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {item.label === "Selected day" ? "All tasks" : item.label}
                        {data?.counts[item.id] != null && item.id !== "day" ? (
                          <span className="ml-1 tabular-nums">{data.counts[item.id]}</span>
                        ) : null}
                      </button>
                    ))}
                  </div>
                  <div className="ml-auto flex shrink-0 flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant={selectMode ? "primary" : "outline"}
                      size="sm"
                      aria-pressed={selectMode}
                      onClick={() => toggleSelectMode()}
                    >
                      <PlainIcon name="check" size={13} /> Select
                    </Button>
                    {(data?.total ?? 0) > 0 && (
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        onClick={() => setBulkConfirm("all")}
                      >
                        <PlainIcon name="trash" size={13} /> Delete all
                        {data?.total != null ? (
                          <span className="tabular-nums">({data.total})</span>
                        ) : null}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setFiltersOpen(true)}
                    >
                      <PlainIcon name="sliders" size={13} /> Filter &amp; sort
                    </Button>
                    <div className="relative min-w-44">
                      <Input
                        aria-label="Search personal todos"
                        value={search}
                        leading={<PlainIcon name="search" size={14} />}
                        onChange={(e) => {
                          setSearch(e.target.value);
                          setPage(1);
                          clearSelection();
                        }}
                        placeholder="Search tasks…"
                      />
                    </div>
                  </div>
                </div>
              )}
              {(error || loadError) && (
                <div
                  role="alert"
                  className="rounded-xl bg-destructive/10 p-3 text-sm text-destructive shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-destructive)_30%,transparent)]"
                >
                  {error || loadError}
                  <button
                    type="button"
                    className="ml-3 underline underline-offset-4"
                    onClick={() => void load()}
                  >
                    Retry
                  </button>
                </div>
              )}
              {loading ? (
                <div className="space-y-2 py-2" role="status" aria-label="Loading your todos">
                  <span className="sr-only">Loading your todos…</span>
                  {Array.from({ length: 6 }, (_, row) => (
                    <Skeleton key={row} height={56} />
                  ))}
                </div>
              ) : !data?.items.length ? (
                <div
                  className={cn(
                    "border-y border-border text-center",
                    dashboardColumn ? "px-4 py-7" : "px-4 py-8",
                  )}
                >
                  <h3 className="font-serif text-lg text-foreground">
                    {view === "needsdate"
                      ? "Every todo has a date"
                      : search
                        ? "No matching todos"
                        : dashboardColumn
                          ? "No personal tasks for this day"
                          : "A clear page for your work"}
                  </h3>
                  <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-muted-foreground">
                    {view === "needsdate"
                      ? "Older tasks without a date will appear here. Assign a date to bring them into your planner."
                      : search
                        ? "Try another search or choose a different view."
                        : dashboardColumn
                          ? "Use the quick-add field above, or open the full task workspace for more options."
                          : "Add a title above to begin your checklist, or ask AI to prepare a draft for review."}
                  </p>
                  {!search && view !== "needsdate" && !compact && (
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <Button size="sm" onClick={() => setCreating(true)}>
                        <PlainIcon name="plus" size={14} /> Add your first task
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          const details = document.querySelector<HTMLDetailsElement>(
                            "details[data-ai-planner]",
                          );
                          if (details) {
                            details.open = true;
                            details.scrollIntoView({ block: "nearest" });
                          }
                        }}
                      >
                        <PlainIcon name="sparkles" size={14} /> Plan with AI
                      </Button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {selectMode && (
                    <div className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/40 px-3 py-2 shadow-[inset_0_0_0_1px_var(--border)]">
                      <span className="text-xs font-medium tabular-nums text-foreground">
                        {visibleSelected.length} selected
                      </span>
                      <div className="ml-auto flex flex-wrap items-center gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy || visibleSelected.length === data?.items.length}
                          onClick={() =>
                            setSelectedIds(new Set((data?.items ?? []).map((task) => task.id)))
                          }
                        >
                          <PlainIcon name="check" size={13} /> Select all
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={busy || !visibleSelected.length}
                          onClick={clearSelection}
                        >
                          Clear
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          size="sm"
                          disabled={busy || !visibleSelected.length}
                          onClick={() => setBulkConfirm("selected")}
                        >
                          <PlainIcon name="trash" size={13} /> Delete selected
                          {visibleSelected.length > 0 && (
                            <span className="tabular-nums">({visibleSelected.length})</span>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}
                  {[...buckets.entries()].map(([key, items]) => {
                    const first = items[0];
                    const group = visibleGroups.find((g) => g.id === (first.groupId ?? ""));
                    return (
                      <section
                        key={key}
                        className={cn(
                          "overflow-hidden border-y border-border",
                          dashboardColumn && "first:border-t-0",
                        )}
                      >
                        <div
                          className={cn(
                            "flex flex-wrap items-baseline justify-between gap-2 border-b border-border bg-muted/30",
                            dashboardColumn ? "px-3 py-2.5" : "px-4 py-3",
                          )}
                        >
                          <h3
                            className={cn(
                              "font-serif text-foreground",
                              dashboardColumn ? "text-[15px]" : "text-lg",
                            )}
                          >
                            {group?.name ?? "Ungrouped"}
                          </h3>
                          <p className="text-xs text-muted-foreground">
                            {first.dueDate ? dateLabel(first.dueDate) : "Needs date"} ·{" "}
                            {items.length} {items.length === 1 ? "todo" : "todos"}
                          </p>
                        </div>
                        {items.map((todo) => (
                          <article
                            key={todo.id}
                            className={cn(
                              "group/task border-b border-border last:border-b-0",
                              dashboardColumn ? "px-3 py-3" : "py-3",
                            )}
                          >
                            <div className="flex items-start gap-3">
                              {selectMode && (
                                <Checkbox
                                  size="sm"
                                  className="mt-1"
                                  aria-label={`Select ${todo.title}`}
                                  checked={selectedIds.has(todo.id)}
                                  disabled={busy}
                                  onCheckedChange={() => toggleSelected(todo.id)}
                                />
                              )}
                              <Checkbox
                                size="sm"
                                className="mt-1"
                                aria-label={`Complete ${todo.title}`}
                                checked={todo.status === "completed"}
                                disabled={busy}
                                onCheckedChange={(checked) =>
                                  void mutate(`/api/todos/${todo.id}`, "PATCH", {
                                    version: todo.version,
                                    completed: checked,
                                  })
                                }
                              />
                              <div className="min-w-0 flex-1">
                                {dashboardColumn ? (
                                  <button
                                    type="button"
                                    onClick={() => setEditing(todo)}
                                    className={cn(
                                      "block w-full break-words text-left text-sm font-medium leading-snug underline-offset-4 hover:text-primary hover:underline",
                                      todo.status === "completed" &&
                                        "text-muted-foreground line-through",
                                    )}
                                  >
                                    {todo.title}
                                    <span className="sr-only"> — open task details</span>
                                  </button>
                                ) : (
                                  <h4
                                    className={cn(
                                      "break-words text-sm font-medium text-foreground",
                                      todo.status === "completed" &&
                                        "text-muted-foreground line-through",
                                    )}
                                  >
                                    {todo.title}
                                  </h4>
                                )}
                                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                                  <span>
                                    {todo.priority === "high"
                                      ? "High priority"
                                      : todo.priority === "low"
                                        ? "Low priority"
                                        : "Normal priority"}
                                  </span>
                                  {todo.dueDate &&
                                    todo.dueDate < istTodayIso() &&
                                    todo.status !== "completed" && (
                                      <span className="text-destructive">Overdue</span>
                                    )}
                                  {todo.subtasks.length > 0 && (
                                    <span>
                                      {todo.subtasks.filter((s) => s.completed).length}/
                                      {todo.subtasks.length} subtasks
                                    </span>
                                  )}
                                </div>
                                {todo.url && safeHttpUrlCore(todo.url) && (
                                  <a
                                    href={todo.url}
                                    target="_blank"
                                    rel="noopener noreferrer nofollow"
                                    className="mt-1 block break-all text-xs text-primary underline underline-offset-4"
                                  >
                                    {todo.resourceLabel || "Open resource"}
                                  </a>
                                )}
                                {todo.notes && (
                                  <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-relaxed text-muted-foreground">
                                    {todo.notes}
                                  </p>
                                )}
                              </div>
                              {!dashboardColumn && (
                                <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label={`Edit ${todo.title}`}
                                    disabled={busy}
                                    onClick={() => setEditing(todo)}
                                  >
                                    <PlainIcon name="edit" size={15} />
                                  </Button>
                                  <Button
                                    type="button"
                                    size="icon"
                                    variant="ghost"
                                    aria-label={`Reschedule ${todo.title}`}
                                    disabled={busy}
                                    onClick={() => {
                                      setRescheduling(todo);
                                      setNewDate(todo.dueDate ?? date);
                                    }}
                                  >
                                    <PlainIcon name="calendarPlus" size={15} />
                                  </Button>
                                  <Button
                                    size="icon"
                                    variant="ghost"
                                    aria-label={`Move ${todo.title} to Trash`}
                                    disabled={busy}
                                    onClick={() => setConfirmTrash(todo)}
                                  >
                                    <PlainIcon name="trash" size={15} />
                                  </Button>
                                </div>
                              )}
                            </div>
                            {todo.subtasks.length > 0 && (
                              <ul className="mt-3 space-y-2 pl-7">
                                {todo.subtasks.map((sub) => (
                                  <li key={sub.id}>
                                    <Checkbox
                                      size="sm"
                                      checked={sub.completed}
                                      disabled={busy}
                                      label={
                                        <span
                                          className={
                                            sub.completed
                                              ? "text-muted-foreground line-through"
                                              : "text-foreground"
                                          }
                                        >
                                          {sub.title}
                                        </span>
                                      }
                                      onCheckedChange={(checked) =>
                                        void mutate(`/api/todos/${todo.id}`, "PATCH", {
                                          version: todo.version,
                                          subtasks: todo.subtasks.map((s) =>
                                            s.id === sub.id
                                              ? {
                                                  ...s,
                                                  completed: checked,
                                                }
                                              : s,
                                          ),
                                        })
                                      }
                                    />
                                  </li>
                                ))}
                              </ul>
                            )}
                          </article>
                        ))}
                      </section>
                    );
                  })}
                </div>
              )}
              {data && !dashboardColumn && (data.total > data.limit || page > 1) && (
                <div className="flex items-center justify-between border-t border-border pt-4 text-xs text-muted-foreground">
                  <span>
                    {data.total} todos · Page {page} of {Math.ceil(data.total / data.limit)}
                  </span>
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page === 1}
                      onClick={() => {
                        setPage(page - 1);
                        clearSelection();
                      }}
                    >
                      Previous
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={page * data.limit >= data.total}
                      onClick={() => {
                        setPage(page + 1);
                        clearSelection();
                      }}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
  return (
    <section
      aria-label="Personal todo planner"
      className={cn(
        "personal-workspace",
        dashboardColumn ? "min-w-0" : "flex min-w-0 flex-col gap-4",
      )}
    >
      {dashboardColumn ? (
        <section
          className="overflow-hidden rounded-2xl bg-card shadow-[inset_0_0_0_1px_var(--border)]"
          aria-labelledby="dashboard-personal-tasks-heading"
        >
          <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-4 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <span
                aria-hidden="true"
                className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary"
              >
                <PlainIcon name="check" size={16} />
              </span>
              <div className="min-w-0">
                <h2
                  id="dashboard-personal-tasks-heading"
                  className="font-serif text-[1.1875rem] font-medium leading-tight tracking-[-0.02em] text-foreground"
                >
                  Personal tasks
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Your own work for the selected day.
                </p>
              </div>
            </div>
            <div className="ml-auto flex shrink-0 items-center gap-1.5">
              {onOpenAi && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-8"
                  aria-label="Plan personal tasks with AI"
                  title="Plan personal tasks with AI"
                  onClick={onOpenAi}
                >
                  <PlainIcon name="sparkles" size={14} />
                </Button>
              )}
              <a
                href="/my-tasks"
                className="inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-medium text-foreground shadow-[inset_0_0_0_1px_var(--border)] transition-colors hover:bg-accent"
              >
                <PlainIcon name="list" size={13} />
                All tasks
              </a>
            </div>
          </header>

          <div className="border-b border-border bg-muted/30 px-4 py-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              <p className="font-medium text-foreground" aria-live="polite">
                {data
                  ? `${dashboardCompleted} of ${data.total} complete`
                  : "Loading task progress…"}
              </p>
              <p className="tabular-nums text-muted-foreground">{dashboardProgress}%</p>
            </div>
            <div
              className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-label="Selected day task completion"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={dashboardProgress}
            >
              <span
                className="block h-full rounded-full bg-primary tonal-track transition-[width] duration-200 motion-reduce:transition-none"
                style={{ width: `${dashboardProgress}%` }}
              />
            </div>
          </div>

          <div className="px-4 py-4" aria-labelledby="dashboard-personal-date">
            {body}
          </div>
        </section>
      ) : (
        body
      )}
      {creating && (
        <TaskEditor
          key="create"
          todo={{
            id: "",
            title: "",
            dueDate: date,
            notes: null,
            priority: "normal",
            status: "todo",
            groupId: groupId || null,
            subtasks: [],
            version: 1,
            deletedAt: null,
          }}
          groups={visibleGroups}
          busy={busy}
          error={error}
          onClose={() => setCreating(false)}
          onSave={async (body) => {
            const ok = await mutate("/api/todos", "POST", body);
            if (ok) setCreating(false);
            return ok;
          }}
        />
      )}
      {confirmTrash && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setConfirmTrash(null);
          }}
        >
          <DialogContent size="md">
            <DialogHeader>
              <DialogTitle>Move to Trash?</DialogTitle>
              <DialogDescription>
                {confirmTrash.title} and its subtasks can be restored later.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" disabled={busy} onClick={() => setConfirmTrash(null)}>
                Cancel
              </Button>
              <Button
                disabled={busy}
                onClick={async () => {
                  if (
                    await mutate(`/api/todos/${confirmTrash.id}`, "DELETE", {
                      version: confirmTrash.version,
                    })
                  )
                    setConfirmTrash(null);
                }}
              >
                Move to Trash
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {bulkConfirm && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setBulkConfirm(null);
          }}
        >
          <DialogContent size="md">
            <DialogHeader>
              <DialogTitle>
                {bulkConfirm === "selected"
                  ? `Move ${visibleSelected.length} selected ${
                      visibleSelected.length === 1 ? "todo" : "todos"
                    } to Trash?`
                  : `Move all ${data?.total ?? 0} ${
                      (data?.total ?? 0) === 1 ? "todo" : "todos"
                    } to Trash?`}
              </DialogTitle>
              <DialogDescription>
                {bulkConfirm === "selected"
                  ? "Selected todos and their subtasks can be restored later."
                  : "Applies to everything matching the current view, search, and filters. You can restore them from Trash."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" disabled={busy} onClick={() => setBulkConfirm(null)}>
                Cancel
              </Button>
              <Button variant="destructive" disabled={busy} onClick={() => void runBulkDelete()}>
                Move to Trash
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {rescheduling && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setRescheduling(null);
          }}
        >
          <DialogContent size="md">
            <DialogHeader>
              <DialogTitle>Reschedule task</DialogTitle>
              <DialogDescription>
                {rescheduling.title}. Subtasks move with this task.
              </DialogDescription>
            </DialogHeader>
            {/* The form owns both regions, so the footer's button still submits it
              while the body stays the one scroll region. */}
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={async (e) => {
                e.preventDefault();
                if (
                  await mutate(`/api/todos/${rescheduling.id}`, "PATCH", {
                    version: rescheduling.version,
                    dueDate: newDate,
                  })
                )
                  setRescheduling(null);
              }}
            >
              <DialogBody className="flex flex-col gap-3">
                <Input
                  label="New date"
                  type="date"
                  required
                  value={newDate}
                  onChange={(e) => setNewDate(e.target.value)}
                />
                {error && (
                  <p role="alert" className="text-xs text-destructive">
                    {error}
                  </p>
                )}
              </DialogBody>
              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => setRescheduling(null)}
                >
                  Cancel
                </Button>
                <Button disabled={busy}>Reschedule</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
      {editing && (
        <TaskEditor
          key={editing.id}
          todo={editing}
          groups={visibleGroups}
          busy={busy}
          error={error}
          onClose={() => setEditing(null)}
          onSave={async (body) => {
            const ok = await mutate(`/api/todos/${editing.id}`, "PATCH", {
              version: editing.version,
              ...body,
            });
            if (ok) setEditing(null);
            return ok;
          }}
        />
      )}
    </section>
  );
}

/** Kanban board (reference): Pending → Completed columns. Cards move via the
 * row checkbox toggle; the query loads every open todo so both columns fill
 * from one fetch. Drag-and-drop is deliberately not built — the checkbox is
 * the same mutation the list uses, so state stays single-source. */
function KanbanBoard({
  date,
  busy,
  onEdit,
  groupsOpen,
  onToggleGroups,
}: {
  date: string;
  busy: boolean;
  onEdit: (todo: Todo) => void;
  groupsOpen: boolean;
  onToggleGroups: () => void;
}) {
  const { data, error, loading, refresh } = useTodoList<Response>(
    `view=day&date=${date}&limit=100`,
  );
  const { mutateTodoRequest } = useTodoMutations();
  const open = (data?.items ?? []).filter((t) => t.status !== "completed");
  const done = (data?.items ?? []).filter((t) => t.status === "completed");
  const columns: { label: string; count: number; items: Todo[]; tint: string }[] = [
    { label: "Pending", count: open.length, items: open, tint: "bg-primary" },
    { label: "Completed", count: done.length, items: done, tint: "bg-success" },
  ];
  return (
    <div className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Drag-free board: toggle a card&apos;s checkbox to move it across.
        </p>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          onClick={onToggleGroups}
          aria-expanded={groupsOpen}
        >
          Manage groups
        </Button>
      </div>
      {error && (
        <p role="alert" className="mb-3 text-xs text-destructive">
          {error}{" "}
          <button type="button" className="underline" onClick={refresh}>
            Retry
          </button>
        </p>
      )}
      {loading ? (
        <div className="grid gap-3 sm:grid-cols-2" role="status" aria-label="Loading your board">
          <span className="sr-only">Loading your board…</span>
          {Array.from({ length: 2 }, (_, column) => (
            <div
              key={column}
              className="flex flex-col gap-2 rounded-2xl bg-muted/40 p-2.5 shadow-[inset_0_0_0_1px_var(--border)]"
            >
              {Array.from({ length: 3 }, (_, row) => (
                <Skeleton key={row} className="rounded-xl" height={56} />
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {columns.map((column) => (
            <section
              key={column.label}
              aria-label={`${column.label} tasks`}
              className="rounded-2xl bg-muted/40 p-2.5 shadow-[inset_0_0_0_1px_var(--border)]"
            >
              <p className="mb-2.5 flex items-center gap-2 px-1 text-xs font-medium text-foreground">
                <span className={cn("size-2 rounded-full", column.tint)} aria-hidden="true" />
                {column.label}
                <span className="text-muted-foreground tabular-nums">{column.count}</span>
              </p>
              <ul className="flex min-h-24 flex-col gap-2">
                {column.items.length === 0 && (
                  <li className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                    Nothing here yet.
                  </li>
                )}
                {column.items.map((todo) => (
                  <li
                    key={todo.id}
                    className="rounded-xl bg-card px-3 py-2.5 shadow-[inset_0_0_0_1px_var(--border)]"
                  >
                    <div className="flex items-start gap-2.5">
                      <Checkbox
                        size="sm"
                        className="mt-0.5"
                        aria-label={`Move ${todo.title} to ${todo.status === "completed" ? "Pending" : "Completed"}`}
                        checked={todo.status === "completed"}
                        disabled={busy}
                        onCheckedChange={async (checked) => {
                          await mutateTodoRequest(`/api/todos/${todo.id}`, "PATCH", {
                            version: todo.version,
                            completed: checked,
                          });
                          refresh();
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => onEdit(todo)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <span
                          className={cn(
                            "block break-words text-[13px] font-medium text-foreground",
                            todo.status === "completed" && "text-muted-foreground line-through",
                          )}
                        >
                          {todo.title}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 shadow-[inset_0_0_0_1px_var(--border)]">
                            <span
                              className={cn(
                                "size-2.5 rounded-[var(--radius-xs)]",
                                categoryMeta(todo.category ?? "other").tile,
                              )}
                              aria-hidden="true"
                            />
                            {categoryMeta(todo.category ?? "other").label}
                          </span>
                          {todo.dueDate && (
                            <span className="tabular-nums">{dateLabel(todo.dueDate)}</span>
                          )}
                          {todo.priority === "high" && (
                            <span className="font-medium text-primary">High</span>
                          )}
                        </span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function OverdueTodoPreview({
  selectedDate,
  onEdit,
}: {
  selectedDate: string;
  onEdit: (todo: Todo) => void;
}) {
  const { data, error, refresh } = useTodoList<Response>(
    `view=overdue&limit=3&excludeDate=${selectedDate}`,
  );
  if (error)
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-2 border-y border-destructive/30 bg-destructive/10 px-3 py-2.5 text-xs text-destructive"
      >
        <p>{error}</p>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
          onClick={refresh}
        >
          Retry
        </Button>
      </div>
    );
  if (!data?.total) return null;
  return (
    <section
      aria-label="Overdue personal tasks"
      className="border-y border-destructive/30 bg-destructive/5 px-3 py-3"
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-xs font-semibold text-destructive">
          <PlainIcon name="warning" size={13} />
          {data.total} overdue {data.total === 1 ? "task" : "tasks"}
        </h3>
        <a
          href="/my-tasks"
          className="text-xs font-medium text-destructive underline underline-offset-4"
        >
          Review all
        </a>
      </div>
      <ul className="mt-2 divide-y divide-destructive/20">
        {data.items.map((todo) => (
          <li key={todo.id}>
            <button
              type="button"
              onClick={() => onEdit(todo)}
              className="flex min-h-10 w-full items-center justify-between gap-3 py-2 text-left text-xs text-foreground hover:text-destructive"
            >
              <span className="min-w-0 break-words">{todo.title}</span>
              <span className="shrink-0 tabular-nums text-destructive">
                {todo.dueDate && dateLabel(todo.dueDate)}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function GroupRow({
  group,
  busy,
  mutate,
  onDelete,
}: {
  group: Group;
  busy: boolean;
  mutate: (path: string, method: string, body?: unknown) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [name, setName] = useState(group.name);
  return (
    <div className="flex flex-wrap gap-2 border-t border-border pt-3">
      <Input
        aria-label={`Rename ${group.name}`}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={80}
        className="min-w-0 flex-1 basis-40"
      />
      <Button
        variant="outline"
        size="sm"
        disabled={busy || !name.trim() || name === group.name}
        onClick={() =>
          void mutate(`/api/todos/groups/${group.id}`, "PATCH", {
            name: name.trim(),
          })
        }
      >
        Rename
      </Button>
      <Button
        variant="ghost"
        size="sm"
        disabled={busy}
        onClick={async () => {
          if (await mutate(`/api/todos/groups/${group.id}`, "DELETE")) onDelete();
        }}
      >
        Remove group
      </Button>
    </div>
  );
}

/** The AI todo planner lives in components/tasks/ai-composer.tsx; this
 * re-export keeps the AI sheet import stable. */
export { TodoAiComposer };
