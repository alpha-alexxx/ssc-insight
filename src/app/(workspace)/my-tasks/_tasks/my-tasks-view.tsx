"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DatePicker } from "@/components/ui/date-picker";
import { PageHeader } from "@/components/ui/page-header";
import { Icon, PlainIcon } from "@/components/ui/icon";
import { Sheet } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/components/ui/toast-stack";
import { useUiStore } from "@/stores/ui-store";
import {
  useInvalidateTodos,
  useTodoList,
  useTodoMutations,
  useTodoTasks,
} from "@/features/tasks/client/use-todos-data";
import {
  todoBoardQueryOptions,
  todoGroupsQueryOptions,
  todoStatsQueryOptions,
} from "@/features/tasks/queries";
import { groupColor } from "@/features/tasks/client/group-color";
import { TRASH_RETENTION_DAYS } from "@/features/recovery/retention";
import { addIsoDays, istTodayIso } from "@/features/study-plan/view-model";
import { longDate, weekdayDate } from "@/platform/format";
import type { Task, TaskDraft, TaskListResponse } from "@/features/tasks/client/types";
import { KpiStrip } from "./kpi-strip";
import { QuickAddBar } from "./quick-add-bar";
import { TaskToolbar } from "./task-toolbar";
import { BoardKanban } from "./board-kanban";
import { DayList } from "./day-list";
import { CalendarRail, type GroupStat } from "./calendar-rail";
import { BulkBar } from "./bulk-bar";
import { TaskEditor } from "@/features/tasks/client/task-editor";
import { GroupsManagerDialog } from "@/features/tasks/client/groups-manager";
import { AiTaskDialog } from "./ai-dialog";
import { TasksEmptyState } from "./tasks-empty-state";
import {
  activeFilterEntries,
  filterCount,
  useTasksViewState,
  type TaskFilters,
} from "./use-tasks-view-state";
import { useAiWorkspace } from "@/features/ai/client/use-ai-workspace";

type ApplyOp = {
  type: "update" | "delete" | "restore";
  id: string;
  version: number;
  data?: TaskDraft;
};

type ConfirmState =
  | { kind: "task"; task: Task }
  | { kind: "selected"; count: number }
  | { kind: "scope"; count: number }
  | null;

type RescheduleState = { mode: "single"; task: Task } | { mode: "bulk" } | null;

export function MyTasksView() {
  const today = istTodayIso();
  const { view, selectedDate, filters, setView, setSelectedDate, patchFilters, clearFilters } =
    useTasksViewState(today);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [confirm, setConfirm] = useState<ConfirmState>(null);
  const [rescheduling, setRescheduling] = useState<RescheduleState>(null);
  const [newDate, setNewDate] = useState("");
  const [aiOpen, setAiOpen] = useState(false);
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [groupsOpen, setGroupsOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Optimistic overlay: id → patch applied to rows until fresher data
   * (version greater than the patched row) arrives from the refetch. Kept in
   * a ref — it is render input, not render output — and pruned lazily. */
  const overlayRef = useRef(new Map<string, { baseVersion: number; patch: Partial<Task> }>());
  const [pendingIds, setPendingIds] = useState<Set<string>>(new Set());
  const quickAddRef = useRef<HTMLInputElement | null>(null);
  const searchRef = useRef<HTMLInputElement | null>(null);

  // Debounced search: the query key only changes once typing settles, so the
  // shared cache does not grow one entry per keystroke.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput), 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // ---- queries ----------------------------------------------------------
  const { mutateTodoRequest } = useTodoMutations();
  const invalidateTodos = useInvalidateTodos();
  const ai = useAiWorkspace();
  const aiEnabled = Boolean(ai.aiStatus?.enabled);

  const filterSuffix = useMemo(() => {
    const params = new URLSearchParams();
    if (filters.priority !== "all") params.set("priority", filters.priority);
    if (filters.group !== "all") params.set("group", filters.group);
    if (search) params.set("search", search);
    return params.toString() ? `&${params.toString()}` : "";
  }, [filters.priority, filters.group, search]);

  const boardParams = useMemo<Record<string, string>>(
    () => ({
      ...(filters.priority !== "all" ? { priority: filters.priority } : {}),
      ...(filters.group !== "all" ? { group: filters.group } : {}),
      ...(search ? { search } : {}),
    }),
    [filters.priority, filters.group, search],
  );
  const board = useInfiniteQuery(todoBoardQueryOptions<TaskListResponse>(boardParams));
  const dayQuery = useTodoList<TaskListResponse>(
    `view=day&date=${selectedDate}&limit=100&sort=${filters.sort}${filterSuffix}`,
  );
  const stats = useQuery(todoStatsQueryOptions);
  const groupsQuery = useQuery(todoGroupsQueryOptions);
  const pool = useTodoTasks();

  // ---- derived data -----------------------------------------------------
  /** Apply the optimistic patch, dropping the entry once the refetched row
   * carries the mutation (its version moved past the patched one). Reads a
   * ref, so the identity is stable. */
  const withOverlay = useCallback((task: Task): Task => {
    const entry = overlayRef.current.get(task.id);
    if (!entry) return task;
    if (task.version > entry.baseVersion) {
      overlayRef.current.delete(task.id);
      return task;
    }
    return { ...task, ...entry.patch };
  }, []);

  const boardTasks = useMemo(
    () => (board.data?.pages ?? []).flatMap((page) => page.items.map((task) => withOverlay(task))),
    // pendingIds forces the overlay patch to render immediately while a write is in flight.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [board.data, withOverlay, pendingIds],
  );
  const boardTotal = board.data?.pages[0]?.total ?? 0;
  const dayTasks = useMemo(
    () => (dayQuery.data?.items ?? []).map(withOverlay),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dayQuery.data, withOverlay, pendingIds],
  );

  const groups = useMemo(
    () => (groupsQuery.data ?? []).map((g) => ({ id: g.id, name: g.name })),
    [groupsQuery.data],
  );

  const groupName = useCallback(
    (id: string | null) => (id ? groups.find((group) => group.id === id)?.name : undefined),
    [groups],
  );

  /** Per-group open/done counts from the full task pool — the manager's
   * figures and the rail's breakdown read the same source. */
  const groupStats = useMemo<GroupStat[]>(() => {
    const map = new Map<string, { open: number; done: number }>();
    for (const row of pool.data ?? []) {
      if (!row.groupId) continue;
      const entry = map.get(row.groupId) ?? { open: 0, done: 0 };
      if (row.status === "completed") entry.done += 1;
      else entry.open += 1;
      map.set(row.groupId, entry);
    }
    return groups
      .map((group) => ({
        id: group.id,
        name: group.name,
        color: groupColor(group.name),
        ...(map.get(group.id) ?? { open: 0, done: 0 }),
      }))
      .filter((stat) => stat.open > 0 || stat.done > 0);
  }, [groups, pool.data]);

  const managerGroups = useMemo(
    () =>
      groups.map((group) => {
        const stat = groupStats.find((s) => s.id === group.id);
        return {
          ...group,
          count: (stat?.open ?? 0) + (stat?.done ?? 0),
          open: stat?.open ?? 0,
          done: stat?.done ?? 0,
        };
      }),
    [groups, groupStats],
  );

  const visibleTasks = view === "board" ? boardTasks : dayTasks;
  const pageIds = useMemo(() => new Set(visibleTasks.map((task) => task.id)), [visibleTasks]);
  const selectedOnPage = [...selectedIds].filter((id) => pageIds.has(id));

  const loadError = view === "board" ? board.error?.message || "" : dayQuery.error;
  const loading = view === "board" ? board.isPending : dayQuery.loading && !dayQuery.data;
  const firstRun = boardTotal === 0 && !search && filterCount(filters) === 0 && !loading;
  const hasFilters = filterCount(filters) > 0 || Boolean(search);

  // ---- navigation handlers ---------------------------------------------
  function openDate(date: string) {
    setSelectedDate(date);
    setView("list");
    setSelecting(false);
    setSelectedIds(new Set());
  }
  function openToday() {
    setSelectedDate(today);
    setView("list");
    setSelecting(false);
    setSelectedIds(new Set());
  }
  function openBoard() {
    setView("board");
    setSelecting(false);
    setSelectedIds(new Set());
  }

  // ---- mutations --------------------------------------------------------
  async function createTask(draft: TaskDraft): Promise<boolean> {
    setBusy(true);
    try {
      await mutateTodoRequest("/api/todos", "POST", draft);
      toast.success("Task added", {
        description: `${draft.title} · due ${longDate(draft.dueDate ?? today)}`,
      });
      return true;
    } catch (cause) {
      toast.error("Could not add the task", {
        description: cause instanceof Error ? cause.message : "Try again.",
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function patchTask(task: Task, body: TaskDraft, successMessage?: string): Promise<boolean> {
    const id = task.id;
    setPendingIds((prev) => new Set(prev).add(id));
    overlayRef.current.set(id, {
      baseVersion: task.version,
      patch: body as Partial<Task>,
    });
    try {
      await mutateTodoRequest(`/api/todos/${id}`, "PATCH", {
        version: task.version,
        ...body,
      });
      if (successMessage) toast.success(successMessage);
      return true;
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not save. Try again.";
      // Undo the optimistic patch — the refetch after invalidation holds the
      // authoritative row.
      overlayRef.current.delete(id);
      if (message.includes("changed")) {
        void invalidateTodos();
        toast.info("Task was updated elsewhere", {
          description: "Showing the latest version — try again.",
        });
      } else {
        toast.error("Could not update the task", { description: message });
      }
      return false;
    } finally {
      setPendingIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  }

  async function runApplyOps(ops: ApplyOp[], successMessage: string): Promise<boolean> {
    if (!ops.length) return false;
    setBusy(true);
    try {
      for (let index = 0; index < ops.length; index += 25) {
        await mutateTodoRequest("/api/todos/apply", "POST", {
          idempotencyKey: crypto.randomUUID(),
          operations: ops.slice(index, index + 25),
        });
      }
      toast.success(successMessage);
      return true;
    } catch (cause) {
      toast.error("Bulk action did not finish", {
        description: `${cause instanceof Error ? cause.message : "Try again."} Some changes may already be applied.`,
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function trashByIds(ids: string[]): Promise<boolean> {
    setBusy(true);
    try {
      await mutateTodoRequest("/api/todos", "DELETE", { ids });
      return true;
    } catch (cause) {
      toast.error("Could not move tasks to Trash", {
        description: cause instanceof Error ? cause.message : "Try again.",
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  // ---- task actions -----------------------------------------------------
  function cycleStatus(task: Task, next: "todo" | "in_progress" | "completed") {
    void patchTask(
      task,
      { status: next },
      next === "completed"
        ? `“${task.title}” completed`
        : next === "in_progress"
          ? `“${task.title}” in progress`
          : `“${task.title}” reopened`,
    );
  }
  function postpone(task: Task) {
    const base = task.dueDate && task.dueDate >= today ? task.dueDate : today;
    const next = addIsoDays(base, 1);
    void patchTask(task, { dueDate: next }, `Rescheduled to ${longDate(next)}`);
  }
  async function duplicate(task: Task) {
    await createTask({
      title: `${task.title} (copy)`,
      dueDate: task.dueDate ?? today,
      notes: task.notes ?? "",
      url: task.url ?? "",
      resourceLabel: task.resourceLabel ?? null,
      priority: task.priority,
      groupId: task.groupId,
      subtasks: task.subtasks.map((sub) => ({
        ...sub,
        id: crypto.randomUUID(),
        completed: false,
      })),
    });
  }

  // ---- bulk -------------------------------------------------------------
  async function bulkStatus(next: "completed" | "in_progress") {
    const ops: ApplyOp[] = [];
    for (const id of selectedOnPage) {
      const task = visibleTasks.find((t) => t.id === id);
      if (task && !task.deletedAt)
        ops.push({ type: "update", id, version: task.version, data: { status: next } });
    }
    clearSelection();
    await runApplyOps(
      ops,
      next === "completed"
        ? `${ops.length} ${ops.length === 1 ? "task" : "tasks"} completed`
        : `${ops.length} ${ops.length === 1 ? "task" : "tasks"} in progress`,
    );
  }
  async function bulkRescheduleApply() {
    if (!rescheduling || rescheduling.mode !== "bulk" || !newDate) return;
    const ops: ApplyOp[] = [];
    for (const id of selectedOnPage) {
      const task = visibleTasks.find((t) => t.id === id);
      if (task && !task.deletedAt)
        ops.push({ type: "update", id, version: task.version, data: { dueDate: newDate } });
    }
    setRescheduling(null);
    setNewDate("");
    clearSelection();
    await runApplyOps(
      ops,
      `${ops.length} ${ops.length === 1 ? "task" : "tasks"} rescheduled to ${longDate(newDate)}`,
    );
  }
  async function bulkTrashSelected() {
    const ids = [...selectedOnPage];
    clearSelection();
    if (await trashByIds(ids))
      toast.success(`${ids.length} ${ids.length === 1 ? "task" : "tasks"} moved to Trash`, {
        description: `Restore from Trash within ${TRASH_RETENTION_DAYS} days.`,
      });
  }
  async function scopeTrash() {
    if (!confirm || confirm.kind !== "scope") return;
    setBusy(true);
    try {
      await mutateTodoRequest(`/api/todos?view=all${filterSuffix}`, "DELETE", { scope: true });
      toast.success(`${confirm.count} ${confirm.count === 1 ? "task" : "tasks"} moved to Trash`, {
        description: `Everything matching the current search and filters. Restore from Trash within ${TRASH_RETENTION_DAYS} days.`,
      });
    } catch (cause) {
      toast.error("Could not move tasks to Trash", {
        description: cause instanceof Error ? cause.message : "Try again.",
      });
    } finally {
      setBusy(false);
      setConfirm(null);
      setSelectedIds(new Set());
    }
  }

  function clearSelection() {
    setSelectedIds(new Set());
  }
  function toggleSelected(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function toggleSelectMode(next?: boolean) {
    const on = next ?? !selecting;
    setSelecting(on);
    clearSelection();
  }
  function handleView(next: "board" | "list") {
    setView(next);
    setSelecting(false);
    setSelectedIds(new Set());
  }

  /** Persisted group reorder: swap with the neighbor and write both new
   * positions; the roster query refetches and every surface follows. */
  async function moveGroup(id: string, dir: 1 | -1): Promise<boolean> {
    const roster = [...(groupsQuery.data ?? [])];
    const index = roster.findIndex((g) => g.id === id);
    const target = index + dir;
    if (index < 0 || target < 0 || target >= roster.length) return false;
    const a = roster[index];
    const b = roster[target];
    setBusy(true);
    try {
      await Promise.all([
        mutateTodoRequest(`/api/todos/groups/${a.id}`, "PATCH", {
          orderIndex: target + 1,
        }),
        mutateTodoRequest(`/api/todos/groups/${b.id}`, "PATCH", {
          orderIndex: index + 1,
        }),
      ]);
      toast.success("Group order saved");
      return true;
    } catch (cause) {
      toast.error("Could not reorder groups", {
        description: cause instanceof Error ? cause.message : "Try again.",
      });
      return false;
    } finally {
      setBusy(false);
    }
  }

  // ---- keyboard shortcuts ----------------------------------------------
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      // Hairline dialogs are native <dialog open> elements; Radix used
      // [role=dialog]. Both are checked so S never fires under an overlay.
      if (typing || document.querySelector("dialog[open], [role='dialog']")) return;
      if (event.key === "s" || event.key === "S") {
        event.preventDefault();
        setSelecting((value) => !value);
        setSelectedIds(new Set());
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [view]);

  // The shell's `n` shortcut and the palette's "New task" ask for the
  // quick-add bar through the UI store. Consumption is tracked in the store
  // so a remount never re-fires an old request.
  const quickAddNonce = useUiStore((s) => s.quickAddNonce);
  const consumedQuickAddNonce = useUiStore((s) => s.consumedQuickAddNonce);
  const consumeQuickAdd = useUiStore((s) => s.consumeQuickAdd);
  useEffect(() => {
    if (quickAddNonce === consumedQuickAddNonce) return;
    consumeQuickAdd();
    quickAddRef.current?.focus();
    quickAddRef.current?.scrollIntoView({ block: "nearest" });
  }, [consumeQuickAdd, consumedQuickAddNonce, quickAddNonce]);

  // ---- render -----------------------------------------------------------
  const activeEntries = activeFilterEntries(filters);

  const body = (() => {
    if (loadError) {
      return (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-destructive/10 px-3 py-2.5 text-sm text-destructive shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-destructive)_30%,transparent)]"
        >
          <p>{loadError}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void invalidateTodos()}>
            Retry
          </Button>
        </div>
      );
    }
    if (loading) {
      return (
        <div className="space-y-2 py-2" role="status" aria-label="Loading your tasks">
          <span className="sr-only">Loading your tasks…</span>
          {view === "board" ? (
            <div className="flex flex-col gap-3">
              {Array.from({ length: 3 }, (_, group) => (
                <div key={group} className="rounded-2xl border border-border bg-card p-3">
                  <div className="mb-3 flex items-center gap-2">
                    <Skeleton shape="circle" width={8} />
                    <Skeleton width={92} height={13} />
                  </div>
                  <div className="flex flex-col gap-2">
                    {Array.from({ length: group === 1 ? 3 : 2 }, (_, row) => (
                      <Skeleton key={row} height={44} className="rounded-lg" />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            Array.from({ length: 6 }, (_, row) => <Skeleton key={row} height={56} />)
          )}
        </div>
      );
    }
    if (firstRun) {
      return (
        <TasksEmptyState
          title="A clear page for your work"
          detail="Add your first task below, or describe what you need to get done and let AI prepare a draft for you to review."
        >
          <Button size="sm" onClick={() => quickAddRef.current?.focus()}>
            <PlainIcon name="plus" size={14} /> Add your first task
          </Button>
          {aiEnabled && (
            <Button size="sm" variant="outline" onClick={() => setAiOpen(true)}>
              <PlainIcon name="sparkles" size={14} /> Plan with AI
            </Button>
          )}
        </TasksEmptyState>
      );
    }
    if (view === "board") {
      if (boardTasks.length === 0) {
        return (
          <TasksEmptyState
            scene={hasFilters ? "search" : "inbox"}
            title={hasFilters ? "Nothing on the board" : "No tasks yet"}
            detail={
              hasFilters
                ? "No tasks match the current search and filters. Clear them to see the full board."
                : "Add a task to get started, or switch to the day list."
            }
          >
            {hasFilters && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  clearFilters();
                  setSearchInput("");
                }}
              >
                Clear search &amp; filters
              </Button>
            )}
          </TasksEmptyState>
        );
      }
      return (
        <BoardKanban
          tasks={boardTasks}
          today={today}
          groups={groups}
          selecting={selecting}
          selectedIds={selectedIds}
          onToggleSelected={toggleSelected}
          pendingIds={pendingIds}
          hasMore={board.hasNextPage}
          total={boardTotal}
          loaded={boardTasks.length}
          loadingMore={board.isFetchingNextPage}
          onLoadMore={() => void board.fetchNextPage()}
          onStatus={cycleStatus}
          onEdit={setEditing}
          onReschedule={(task) => {
            setNewDate(task.dueDate ?? today);
            setRescheduling({ mode: "single", task });
          }}
          onTrash={(task) => setConfirm({ kind: "task", task })}
        />
      );
    }
    // Day list
    return (
      <DayList
        date={selectedDate}
        today={today}
        tasks={dayTasks}
        groups={groups}
        selecting={selecting}
        selectedIds={selectedIds}
        pendingIds={pendingIds}
        onToggleSelected={toggleSelected}
        onStatus={cycleStatus}
        onEdit={setEditing}
        onReschedule={(task) => {
          setNewDate(task.dueDate ?? today);
          setRescheduling({ mode: "single", task });
        }}
        onPostpone={postpone}
        onDuplicate={(task) => void duplicate(task)}
        onTrash={(task) => setConfirm({ kind: "task", task })}
      />
    );
  })();

  return (
    <section aria-label="My tasks" className="personal-workspace min-w-0 @container/mt-page">
      <PageHeader
        icon={
          <span
            aria-hidden="true"
            className="grid size-11 place-items-center rounded-2xl bg-primary/10 text-primary shadow-[inset_0_0_0_1px_var(--border)]"
          >
            <PlainIcon name="check" size={20} />
          </span>
        }
        title="My tasks"
        description="Your own tasks, separate from the study plan."
        meta={<span>{weekdayDate(today)}</span>}
        actions={
          <>
            <Button type="button" variant="outline" onClick={() => setGroupsOpen(true)}>
              <PlainIcon name="folder" size={14} /> Groups
            </Button>
            {aiEnabled && (
              <Button type="button" variant="outline" onClick={() => setAiOpen(true)}>
                <PlainIcon name="sparkles" size={14} /> AI
              </Button>
            )}
            <Button type="button" onClick={() => setCreating(true)}>
              <Icon name="add" size={14} /> Add task
            </Button>
          </>
        }
      />

      <div className="mt-4">
        <KpiStrip
          stats={stats.data}
          loading={stats.isPending}
          onOpenToday={openToday}
          onOpenOverdue={openBoard}
        />
      </div>

      <div className="mt-5 grid min-w-0 items-start gap-5 @5xl/mt-page:grid-cols-[minmax(0,1fr)_minmax(300px,360px)]">
        <div className="flex min-w-0 flex-col gap-3 @5xl/mt-page:col-start-1 @5xl/mt-page:row-start-1">
          <TaskToolbar
            view={view}
            filters={filters}
            groups={groups}
            search={searchInput}
            onSearch={(value) => setSearchInput(value)}
            onPatchFilters={patchFilters}
            onClearFilters={() => {
              clearFilters();
              setSearchInput("");
            }}
            onView={handleView}
            selecting={selecting}
            hasItems={visibleTasks.length > 0}
            onToggleSelect={() => toggleSelectMode()}
            onOpenCalendar={() => setCalendarOpen(true)}
            searchRef={searchRef}
          />

          <QuickAddBar
            date={selectedDate}
            disabled={busy}
            inputRef={quickAddRef}
            onAdd={(title) =>
              createTask({
                title,
                dueDate: selectedDate,
                priority: "normal",
                groupId:
                  filters.group !== "all" && filters.group !== "ungrouped" ? filters.group : null,
                subtasks: [],
              })
            }
            onDetails={() => setCreating(true)}
          />

          {activeEntries.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {activeEntries.map((entry) => (
                <button
                  key={entry.key}
                  type="button"
                  onClick={() => {
                    patchFilters({ [entry.key]: "all" } as Partial<TaskFilters>);
                  }}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-1 text-xs font-medium text-primary shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_35%,transparent)] transition-colors hover:bg-primary/15"
                  aria-label={`Remove ${entry.key} filter`}
                >
                  {entry.key === "group" && entry.value !== "ungrouped"
                    ? (groupName(entry.value) ?? "Group")
                    : entry.label}
                  <span aria-hidden="true">×</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  clearFilters();
                  setSearchInput("");
                }}
                className="inline-flex min-h-8 items-center text-xs font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground"
              >
                Clear all
              </button>
            </div>
          )}

          {selecting && (
            <BulkBar
              selectedCount={selectedOnPage.length}
              pageTotal={pageIds.size}
              busy={busy}
              scopeTotal={view === "board" ? boardTotal : 0}
              onSelectAll={() => setSelectedIds(new Set(pageIds))}
              onClear={clearSelection}
              onComplete={() => void bulkStatus("completed")}
              onInProgress={() => void bulkStatus("in_progress")}
              onReschedule={() => {
                setNewDate(selectedDate);
                setRescheduling({ mode: "bulk" });
              }}
              onTrash={() => setConfirm({ kind: "selected", count: selectedOnPage.length })}
              onScopeTrash={
                view === "board" && boardTotal > 0
                  ? () => setConfirm({ kind: "scope", count: boardTotal })
                  : undefined
              }
            />
          )}

          {body}
        </div>

        <aside className="hidden min-w-0 flex-col gap-4 @5xl/mt-page:col-start-2 @5xl/mt-page:row-start-1 @5xl/mt-page:flex @5xl/mt-page:sticky @5xl/mt-page:top-4">
          <section className="border-t border-border pt-4" aria-label="Task calendar">
            <CalendarRail
              selected={selectedDate}
              onSelect={openDate}
              variant="rail"
              groupStats={groupStats}
            />
          </section>
        </aside>
      </div>

      {/* Phone: the calendar opens as a bottom sheet. */}
      <Sheet
        open={calendarOpen}
        onOpenChange={setCalendarOpen}
        side="bottom"
        title="Task calendar"
        description="Pick a day — the list follows."
      >
        <CalendarRail
          selected={selectedDate}
          onSelect={(date) => {
            openDate(date);
            setCalendarOpen(false);
          }}
          onAdd={(date) => {
            setSelectedDate(date);
            setCalendarOpen(false);
            setCreating(true);
          }}
          variant="sheet"
        />
      </Sheet>

      {/* ---- overlays ---- */}
      {creating && (
        <TaskEditor
          key="create"
          todo={{
            id: "",
            title: "",
            dueDate: selectedDate,
            notes: null,
            priority: "normal",
            status: "todo",
            groupId:
              filters.group !== "all" && filters.group !== "ungrouped" ? filters.group : null,
            subtasks: [],
            version: 1,
            deletedAt: null,
          }}
          groups={groups}
          busy={busy}
          onSave={async (draft) => createTask(draft)}
          onCreateGroup={async (name) => {
            try {
              const group = await mutateTodoRequest<{ id: string }>("/api/todos/groups", "POST", {
                name,
              });
              return group?.id ?? null;
            } catch {
              return null;
            }
          }}
          onClose={() => setCreating(false)}
        />
      )}
      {editing && (
        <TaskEditor
          key={editing.id}
          todo={editing}
          groups={groups}
          busy={busy}
          onSave={async (draft) => {
            const ok = await patchTask(editing, draft);
            if (ok) setEditing(null);
            return ok;
          }}
          onCreateGroup={async (name) => {
            try {
              const group = await mutateTodoRequest<{ id: string }>("/api/todos/groups", "POST", {
                name,
              });
              return group?.id ?? null;
            } catch {
              return null;
            }
          }}
          onClose={() => setEditing(null)}
        />
      )}
      {confirm?.kind === "task" && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setConfirm(null);
          }}
        >
          <DialogContent size="md">
            <DialogHeader>
              <DialogTitle>Move to Trash?</DialogTitle>
              <DialogDescription>
                “{confirm.task.title}” and its subtasks can be restored later from Trash.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button
                disabled={busy}
                onClick={async () => {
                  const task = confirm.task;
                  setConfirm(null);
                  if (await trashByIds([task.id])) {
                    toast.success(`“${task.title}” moved to Trash`, {
                      description: `Restore it from Trash within ${TRASH_RETENTION_DAYS} days.`,
                    });
                  }
                }}
              >
                Move to Trash
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
      {confirm && confirm.kind !== "task" && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open && !busy) setConfirm(null);
          }}
        >
          <DialogContent size="md">
            <DialogHeader>
              <DialogTitle>
                {confirm.kind === "selected"
                  ? `Move ${confirm.count} ${confirm.count === 1 ? "task" : "tasks"} to Trash?`
                  : `Move all ${confirm.count} matching ${confirm.count === 1 ? "task" : "tasks"} to Trash?`}
              </DialogTitle>
              <DialogDescription>
                {confirm.kind === "selected"
                  ? "Selected tasks and their subtasks can be restored from Trash."
                  : "Applies to everything matching the current board, search, and filters — not just the loaded pages. You can restore them from Trash."}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="ghost" disabled={busy} onClick={() => setConfirm(null)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                disabled={busy}
                onClick={() => {
                  if (confirm.kind === "selected") void bulkTrashSelected();
                  else void scopeTrash();
                  setConfirm(null);
                }}
              >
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
              <DialogTitle>
                {rescheduling.mode === "bulk"
                  ? `Reschedule ${selectedOnPage.length} ${selectedOnPage.length === 1 ? "task" : "tasks"}`
                  : "Reschedule task"}
              </DialogTitle>
              <DialogDescription>
                {rescheduling.mode === "bulk"
                  ? "Every selected task moves to this date. Subtasks move with their tasks."
                  : `“${rescheduling.task.title}”. Subtasks move with this task.`}
              </DialogDescription>
            </DialogHeader>
            {/* The form owns both regions, so the footer's button still submits it
              while the body stays the one scroll region. */}
            <form
              className="flex min-h-0 flex-1 flex-col"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newDate) return;
                if (rescheduling.mode === "bulk") {
                  void bulkRescheduleApply();
                } else {
                  const task = rescheduling.task;
                  setRescheduling(null);
                  void patchTask(task, { dueDate: newDate }, `Rescheduled to ${longDate(newDate)}`);
                }
              }}
            >
              <DialogBody>
                <DatePicker
                  label="New date"
                  value={newDate || null}
                  onValueChange={(value) => setNewDate(value ?? "")}
                />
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
                <Button type="submit" disabled={busy || !newDate}>
                  Reschedule
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      )}
      <GroupsManagerDialog
        open={groupsOpen}
        onOpenChange={setGroupsOpen}
        groups={managerGroups}
        busy={busy}
        onCreate={async (name) => {
          try {
            await mutateTodoRequest("/api/todos/groups", "POST", { name });
            toast.success(`Group “${name}” created`);
            return true;
          } catch {
            return false;
          }
        }}
        onRename={async (id, name) => {
          try {
            await mutateTodoRequest(`/api/todos/groups/${id}`, "PATCH", { name });
            toast.success("Group renamed");
            return true;
          } catch {
            return false;
          }
        }}
        onMove={moveGroup}
        onDelete={async (id) => {
          try {
            await mutateTodoRequest(`/api/todos/groups/${id}`, "DELETE");
            if (filters.group === id) patchFilters({ group: "all" });
            toast.success("Group removed", {
              description: "Its tasks are now Ungrouped.",
            });
            return true;
          } catch {
            return false;
          }
        }}
      />
      <AiTaskDialog open={aiOpen} onOpenChange={setAiOpen} />
    </section>
  );
}
