"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/button";
import { Checkbox } from "@/components/checkbox";
import { Input } from "@/components/input";
import { PlainIcon } from "@/components/icon";
import {
  DateRangePicker,
  type DateRange,
  type DateRangePreset,
} from "@/components/date-range-picker";
import { Select } from "@/components/select";
import { Textarea } from "@/components/textarea";
import { Plan } from "@/components/plan";
import { TaskProgress } from "@/components/task-progress";
import { ThinkingTrace } from "@/components/thinking-trace";
import { ClarifyingQuestion } from "@/components/clarifying-question";
import { AiSettingsForm } from "@/components/ai-settings-form";
import { api, apiStream, ApiError } from "@/lib/api-client";
import {
  MAX_TODO_PROMPT_CHARS,
  type AiCredentialSummary,
} from "@/lib/ai/client-types";
import { addIsoDays, istTodayIso } from "@/lib/plan/view-model";
import { weekdayDate, shortDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useInvalidateTodos, useTodoList } from "@/components/use-todos-data";
import type { Task, TaskDraft, TaskListResponse, Subtask } from "./types";

/**
 * A run the host's composer submitted: `id` changes per send (so the same
 * prompt can run twice) and `signal` is the host's Stop button.
 */
export type TodoToolRun = {
  id: string;
  prompt: string;
  date?: string;
  endDate?: string;
  signal?: AbortSignal;
};

/** One row per sentence of live reasoning; empty text renders nothing. */
function reasoningSteps(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map((label) => ({ label }));
}

/** The planning window a host's composer pill is showing. */
export type TodoWindow = { date: string; endDate: string };

/** "Mon 3 Nov" — the compact date the ledger rows lead with. */
function weekdayDateLabel(iso: string): string {
  if (!iso) return "Needs date";
  const weekday = weekdayDate(iso).split(",")[0] ?? "";
  return `${weekday.slice(0, 3)} ${shortDate(iso)}`;
}

const fieldLabel =
  "text-[11px] font-medium uppercase tracking-[0.06em] text-muted-foreground";

/** Calendar dates stay independent of the browser's UTC offset. */
export function isoToCalendarDate(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function calendarDateToIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function addCalendarDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

export const PLANNING_DATE_PRESETS: DateRangePreset[] = [
  { label: "Today", range: (today) => ({ start: today, end: today }) },
  ...[7, 14, 30].map((days) => ({
    label: `Next ${days} days`,
    range: (today: Date) => ({
      start: today,
      end: addCalendarDays(today, days - 1),
    }),
  })),
];

/** The answers offered when the model has to ask which range to plan for. */
const DATE_CHOICES = [
  { id: "today", label: "Today", days: 1, description: "Just today's work" },
  { id: "next-7", label: "Next 7 days", days: 7, description: "This week" },
  { id: "next-14", label: "Next 14 days", days: 14, description: "A fortnight" },
  { id: "next-30", label: "Next 30 days", days: 30, description: "A month" },
] as const;

/** The range behind one clarifying answer, from today. */
function dateRangeForChoice(id: string | undefined, from = new Date()): DateRange | null {
  const choice = DATE_CHOICES.find((item) => item.id === id);
  if (!choice) return null;
  const start = new Date(from.getFullYear(), from.getMonth(), from.getDate());
  return { start, end: addCalendarDays(start, choice.days - 1) };
}

type Proposal = {
  type: "create" | "update" | "delete";
  id?: string;
  version?: number;
  data?: TaskDraft;
};

type DraftResponse = {
  needsDates: boolean;
  question?: string;
  operations: Proposal[];
  before?: Record<string, Task>;
  contextTruncated?: boolean;
  /** Group name a chat suggestion echoed; resolved against the real roster. */
  suggestedGroupName?: string;
};

const STATUS_LABELS: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  completed: "Done",
};

/** One line naming what a proposal does, e.g. "Add Revise geometry". */
function operationLabel(op: Proposal, before?: Task | null): string {
  const verb =
    op.type === "delete" ? "Trash" : op.type === "create" ? "Add" : "Change";
  const title = op.data?.title ?? before?.title ?? "untitled task";
  return `${verb} ${title}`;
}

type InitialSuggestion = {
  title: string;
  dueDate?: string;
  priority?: "low" | "normal" | "high";
  status?: "todo" | "in_progress" | "completed";
  notes?: string;
  /** Group name echoed by the chat card; resolved against the real roster. */
  groupName?: string;
};

function suggestionDraft(suggestion: InitialSuggestion): DraftResponse {
  return {
    needsDates: false,
    suggestedGroupName: suggestion.groupName,
    operations: [
      {
        type: "create",
        data: {
          title: suggestion.title,
          dueDate: suggestion.dueDate ?? "",
          priority: suggestion.priority ?? "normal",
          ...(suggestion.status ? { status: suggestion.status } : {}),
          notes: suggestion.notes ?? "",
        },
      },
    ],
  };
}

export function TodoAiComposer({
  onChanged,
  compact = false,
  variant = "compact",
  configured,
  onAiConfigured,
  onTakeoverChange,
  onApplied,
  initialSuggestion,
  onDirtyChange,
  run,
  range,
  onRangeChange,
  onBusyChange,
}: {
  onChanged?: () => void;
  compact?: boolean;
  /** "page" renders the slim prompt + the takeover ledger for the /ask
   * composer; "panel" is output only — the /ask composer owns the prompt, the
   * window and the send, and this renders just the run's progress, questions
   * and review ledger; "compact" is the sheet/planner behavior. */
  variant?: "compact" | "page" | "panel";
  /** Live AI status; when false in sheet/dialog mode, shows provider setup. */
  configured?: boolean;
  /** Notifies the host so AI status can be refetched after setup. */
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  /** Fires whenever the takeover state flips (a parsed draft opens or closes). */
  onTakeoverChange?: (active: boolean) => void;
  /** Fires after Apply succeeds with the number of applied changes and a
   * short label for each, so a host can show what actually landed. */
  onApplied?: (count: number, labels: string[]) => void;
  /** A chat suggestion to seed into the normal editable review flow. */
  initialSuggestion?: InitialSuggestion;
  /** Reports whether the tool contains unapplied prompt or review work. */
  onDirtyChange?: (dirty: boolean) => void;
  /** A run submitted from the host's composer. */
  run?: TodoToolRun | null;
  /** The window the host's composer pill is showing (panel variant). */
  range?: TodoWindow;
  /** Reports a window picked here — the clarifying answer — back to the pill. */
  onRangeChange?: (window: TodoWindow) => void;
  /** Reports the generation/apply state so a host can own the send button. */
  onBusyChange?: (busy: boolean) => void;
}) {
  const slim = compact || variant === "page" || variant === "panel";

  if (slim && configured === false) {
    return (
      <section
        className="flex flex-col gap-4 py-2"
        aria-label="AI todo assistant"
      >
        <div>
          {variant === "compact" && (
            <h3 className="font-serif text-[1.375rem] font-medium leading-tight text-foreground">
              Plan your study todos
            </h3>
          )}
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Todo planning runs on AI. Set up a provider to draft revision todos
            and reschedules here — manual entry stays available in My Tasks.
          </p>
        </div>
        <div className="rounded-xl bg-muted/40 p-4 shadow-[inset_0_0_0_1px_var(--border)]">
          <AiSettingsForm
            variant="panel"
            showHeading={false}
            onChanged={onAiConfigured}
          />
        </div>
      </section>
    );
  }

  return (
    <TodoAiComposerInner
      onChanged={onChanged}
      compact={compact}
      variant={variant}
      onTakeoverChange={onTakeoverChange}
      onApplied={onApplied}
      initialSuggestion={initialSuggestion}
      onDirtyChange={onDirtyChange}
      run={run}
      range={range}
      onRangeChange={onRangeChange}
      onBusyChange={onBusyChange}
    />
  );
}

function TodoAiComposerInner({
  onChanged,
  compact = false,
  variant = "compact",
  onTakeoverChange,
  onApplied,
  initialSuggestion,
  onDirtyChange,
  run,
  range,
  onRangeChange,
  onBusyChange,
}: {
  onChanged?: () => void;
  compact?: boolean;
  variant?: "compact" | "page" | "panel";
  onTakeoverChange?: (active: boolean) => void;
  onApplied?: (count: number, labels: string[]) => void;
  initialSuggestion?: InitialSuggestion;
  onDirtyChange?: (dirty: boolean) => void;
  run?: TodoToolRun | null;
  range?: TodoWindow;
  onRangeChange?: (window: TodoWindow) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const page = variant === "page";
  const panel = variant === "panel";
  const slim = compact || page || panel;

  const [open, setOpen] = useState(slim);
  const [prompt, setPrompt] = useState(initialSuggestion?.title ?? "");
  const [ownWindow, setOwnWindow] = useState<TodoWindow>({
    date: initialSuggestion?.dueDate ?? "",
    endDate: "",
  });
  // The host's composer pill owns the window when there is one; the clarifying
  // answer writes through both, so the pill and this engine never disagree.
  // An empty host window is not a window: `??` would let "" shadow the
  // engine's own date and silently drop a suggestion's dueDate.
  const date = range?.date || ownWindow.date;
  const endDate = range?.endDate || ownWindow.endDate;
  const startCalendarDate = isoToCalendarDate(date);
  const selectedRange =
    startCalendarDate === null
      ? null
      : {
          start: startCalendarDate,
          end: isoToCalendarDate(endDate) ?? startCalendarDate,
        };
  const [draft, setDraft] = useState<DraftResponse | null>(() =>
    initialSuggestion ? suggestionDraft(initialSuggestion) : null,
  );
  const [reviewing, setReviewing] = useState(Boolean(initialSuggestion));
  const [selected, setSelected] = useState<number[]>(
    initialSuggestion ? [0] : [],
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  /** When the current generation started, so the progress card can time it. */
  const [startedAt, setStartedAt] = useState<number | null>(null);
  /** Live reasoning from a thinking model; empty when it emits none. */
  const [reasoning, setReasoning] = useState("");
  /** The generation failed, rather than the apply — they read differently. */
  const [genFailed, setGenFailed] = useState(false);
  /** The apply is in flight: the plan's rows tick from pending to running. */
  const [applying, setApplying] = useState(false);

  const token = useRef(crypto.randomUUID());
  const abortRef = useRef<AbortController | null>(null);
  /** The last host run this engine started, so a repeat send starts a new one. */
  const lastRun = useRef<string | null>(null);
  /**
   * The prompt the last run actually used. In the /ask panel the host owns the
   * field, so the engine's own `prompt` state is empty; a clarifying answer
   * re-asks from this ref instead of sending an empty prompt.
   */
  const promptRef = useRef(initialSuggestion?.title ?? "");

  useEffect(() => () => abortRef.current?.abort(), []);

  const showLedger = Boolean(reviewing && draft && !draft.needsDates);
  const takeover = page && showLedger;
  // In the /ask panel the prompt and the window belong to the composer, so the
  // only thing that could be lost is a parsed draft awaiting review.
  const dirty = panel ? Boolean(draft) : Boolean(prompt || date || endDate || draft);

  /** The picked clarifying answer, so the card keeps showing what was chosen. */
  const clarifyingAnswer = !date
    ? null
    : (() => {
        const span = selectedRange
          ? Math.round(
              (selectedRange.end.getTime() - selectedRange.start.getTime()) /
                86_400_000,
            ) + 1
          : 1;
        const choice = DATE_CHOICES.find((item) => item.days === span);
        if (choice) return { ids: [choice.id], labels: [choice.label] };
        return {
          ids: ["custom"],
          labels: [
            endDate && endDate !== date
              ? `${shortDate(date)} – ${shortDate(endDate)}`
              : shortDate(date),
          ],
        };
      })();

  useLayoutEffect(() => {
    onTakeoverChange?.(takeover);
  }, [takeover, onTakeoverChange]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  // A send from the host's composer. The host owns the text, the window and the
  // abort; this only runs the request it asked for.
  useEffect(() => {
    if (!run || run.id === lastRun.current) return;
    lastRun.current = run.id;
    promptRef.current = run.prompt;
    void generate({
      prompt: run.prompt,
      date: run.date,
      endDate: run.endDate,
      signal: run.signal,
    });
    // Keyed on the run object alone: generate reads the run it is handed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

  /** One writer for the window, so the host's pill and this engine agree. */
  function setWindow(next: TodoWindow) {
    setOwnWindow(next);
    onRangeChange?.(next);
  }

  function selectDateRange(picked: DateRange) {
    setWindow({
      date: calendarDateToIso(picked.start),
      endDate: calendarDateToIso(picked.end),
    });
  }

  function reset() {
    abortRef.current?.abort();
    setPrompt("");
    setWindow({ date: "", endDate: "" });
    setDraft(null);
    setReviewing(false);
    setSelected([]);
    setExpanded({});
    setError("");
    setSuccess("");
    setGenFailed(false);
    setReasoning("");
    setStartedAt(null);
  }

  const reference = useTodoList<TaskListResponse>("limit=100&view=all");
  const invalidateTodos = useInvalidateTodos();
  const groups = reference.data?.groups ?? [];
  const existingTodos = reference.data?.items ?? [];
  const duplicateLookupTruncated =
    (reference.data?.total ?? 0) > existingTodos.length;
  const loadTodoReference = reference.refresh;

  async function generate(overrides?: {
    prompt?: string;
    date?: string;
    endDate?: string;
    signal?: AbortSignal;
  }) {
    // A clarifying answer sets the range and re-asks in the same tick, so the
    // date travels with the call instead of being read from stale state; a run
    // from the host's composer carries its prompt the same way.
    const askPrompt = overrides?.prompt ?? (prompt || promptRef.current);
    const askDate = overrides?.date ?? date;
    const askEndDate = overrides?.endDate ?? endDate;
    if (overrides?.signal?.aborted) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    // The host's Stop is one more way to abort this request, so the composer's
    // send button and the progress card's Cancel both land on the same fetch.
    overrides?.signal?.addEventListener("abort", () => controller.abort(), {
      once: true,
    });
    setBusy(true);
    setError("");
    setSuccess("");
    setGenFailed(false);
    setReasoning("");
    setStartedAt(Date.now());
    // No client-side timer: the route owns its own deadline (inside maxDuration)
    // and answers with a classified AI_TIMEOUT. A timer here could only fire
    // after the platform had already killed the function, and it labelled its
    // own abort as a timeout even when the connection dropped.
    try {
      const result = await apiStream<DraftResponse>(
        "/api/ai/todos",
        {
          method: "POST",
          signal: controller.signal,
          body: JSON.stringify({
            prompt: askPrompt,
            date: askDate || undefined,
            endDate: askEndDate || undefined,
          }),
        },
        {
          onReasoning: (text) => setReasoning((prev) => prev + text),
        },
      );
      if (controller.signal.aborted) return;
      // A new todo starts as "to do" and takes the priority the model judged
      // for it; an update keeps whatever it proposes for the existing task.
      // Every row stays editable in the ledger below.
      const proposed: DraftResponse = panel
        ? {
            ...result,
            operations: result.operations.map((op) =>
              op.type === "create"
                ? {
                    ...op,
                    data: {
                      ...op.data,
                      status: "todo" as TaskDraft["status"],
                    },
                  }
                : op,
            ),
          }
        : result;
      setDraft(proposed);
      setSelected(proposed.operations.map((_, i) => i));
      setExpanded({});
      setReviewing(!proposed.needsDates);
      token.current = crypto.randomUUID();
      void loadTodoReference();
    } catch (cause) {
      if (controller.signal.aborted) return;
      // The server's message already says what happened (deadline, provider
      // rate limit, bad model); retryAfterSeconds is the one thing it cannot
      // put in prose, so it is appended here.
      setGenFailed(true);
      const wait =
        cause instanceof ApiError && cause.retryAfterSeconds
          ? ` Try again in ${Math.max(1, Math.ceil(cause.retryAfterSeconds))}s.`
          : "";
      setError(
        cause instanceof Error
          ? `${cause.message}${wait}`
          : "Could not prepare todos. Your existing todos are unchanged.",
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setBusy(false);
    }
  }

  function changeOperation(index: number, patch: TaskDraft) {
    setDraft((current) =>
      current
        ? {
            ...current,
            operations: current.operations.map((op, i) =>
              i === index ? { ...op, data: { ...op.data, ...patch } } : op,
            ),
          }
        : null,
    );
    token.current = crypto.randomUUID();
  }

  function proposedValue(op: Proposal, before: Task | null) {
    const rawSubtasks: Subtask[] = op.data?.subtasks ?? before?.subtasks ?? [];
    const explicitCompletion = op.data?.completed;
    const completed =
      explicitCompletion !== undefined
        ? explicitCompletion
        : rawSubtasks.length
          ? rawSubtasks.every((subtask) => subtask.completed)
          : before?.status === "completed";
    const subtasks =
      explicitCompletion === undefined
        ? rawSubtasks
        : rawSubtasks.map((subtask) => ({
            ...subtask,
            completed: explicitCompletion,
          }));
    return {
      title: op.data?.title ?? before?.title ?? "",
      dueDate: op.data?.dueDate ?? before?.dueDate ?? "",
      priority: op.data?.priority ?? before?.priority ?? "normal",
      status: op.data?.status ?? before?.status ?? "todo",
      subtasks,
      completed,
    };
  }

  function duplicateWarning(index: number, op: Proposal, before: Task | null) {
    if (op.type === "delete") return "";
    const value = proposedValue(op, before);
    const title = value.title.trim().toLocaleLowerCase();
    if (!title || !value.dueDate) return "";
    const existing = existingTodos.some(
      (todo) =>
        todo.id !== op.id &&
        todo.dueDate === value.dueDate &&
        todo.title.trim().toLocaleLowerCase() === title,
    );
    const proposed = draft?.operations.some((other, otherIndex) => {
      if (otherIndex === index || other.type === "delete") return false;
      const otherBefore = other.id ? (draft.before?.[other.id] ?? null) : null;
      const otherValue = proposedValue(other, otherBefore);
      return (
        otherValue.dueDate === value.dueDate &&
        otherValue.title.trim().toLocaleLowerCase() === title
      );
    });
    return existing || proposed
      ? "Likely duplicate: another todo has the same title and date. You can still apply it."
      : "";
  }

  async function apply() {
    if (!draft) return;
    const picked = draft.operations.filter((_, i) => selected.includes(i));
    setBusy(true);
    setApplying(true);
    setError("");
    try {
      await api("/api/todos/apply", {
        method: "POST",
        body: JSON.stringify({
          idempotencyKey: token.current,
          operations: picked,
        }),
      });
      await invalidateTodos();
      onChanged?.();
      onApplied?.(picked.length, picked.map((op) => operationLabel(op)));
      reset();
      setSuccess("Your selected changes were applied.");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not apply your changes. Your draft is still here.",
      );
    } finally {
      setApplying(false);
      setBusy(false);
    }
  }

  // ── Step 2: Review Ledger (matches SubjectRoster in LogMockFlow) ──
  if (showLedger && draft) {
    const hasInvalidSelection = draft.operations.some(
      (op, i) =>
        selected.includes(i) &&
        op.type !== "delete" &&
        (!(op.data?.title ?? draft.before?.[op.id ?? ""]?.title)?.trim() ||
          !(op.data?.dueDate ?? draft.before?.[op.id ?? ""]?.dueDate) ||
          (op.data?.subtasks ?? []).some((sub) => !sub.title.trim())),
    );

    return (
      <section
        className={cn(
          "flex flex-col",
          !slim &&
            "rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]",
        )}
        aria-label="Review proposed todos"
      >
        {reasoning && (
          <ThinkingTrace
            variant="reasoning"
            status={busy ? "running" : genFailed ? "error" : "done"}
            startedAt={startedAt ?? undefined}
            steps={reasoningSteps(reasoning)}
            className="mb-2.5 text-[12.5px] [&_svg]:size-3.5"
          />
        )}
        {/* Header */}
        <div className="shrink-0 border-b border-border pb-3 pt-1">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 className="font-serif text-[1.25rem] font-medium leading-tight text-foreground">
              Proposed todos
            </h3>
            <span className={fieldLabel}>
              {selected.length} of {draft.operations.length} selected
            </span>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            Only checked rows are applied. Click Edit on any row to adjust its
            title, date, priority, status, or subtasks.
          </p>
        </div>

        {/* The same operations as a checklist: what this run intends to do,
            and — while Apply is in flight — what it is doing right now. */}
        {draft.operations.length > 0 && (
          <Plan
            className="my-2"
            title="Proposed changes"
            collapseWhenDone={false}
            tasks={draft.operations.map((op, index) => {
              const before = op.id ? (draft.before?.[op.id] ?? null) : null;
              const after = proposedValue(op, before);
              return {
                id: String(index),
                label: operationLabel(op, before),
                detail:
                  op.type === "delete"
                    ? "Removes this task"
                    : after.dueDate
                      ? weekdayDateLabel(after.dueDate)
                      : "Needs a date",
                status: !selected.includes(index)
                  ? ("skipped" as const)
                  : applying
                    ? ("running" as const)
                    : ("pending" as const),
              };
            })}
          />
        )}

        {/* Ledger Rows */}
        <div className="py-1">
          {draft.contextTruncated && (
            <p className="my-2 border-l-2 border-l-warning pl-2.5 text-[11px] leading-relaxed text-warning">
              Only part of your task history fitted in the AI context. Review
              suggestions against the rest of your planner.
            </p>
          )}

          {!draft.operations.length ? (
            <p className="py-6 text-sm text-muted-foreground">
              No changes proposed. Go back and try a more specific instruction.
            </p>
          ) : (
            <ul className="divide-y divide-border border-b border-border">
              {draft.operations.map((op, index) => {
                const before = op.id ? (draft.before?.[op.id] ?? null) : null;
                const after = proposedValue(op, before ?? null);
                const duplicate = duplicateWarning(index, op, before ?? null);
                const checked = selected.includes(index);
                const rowOpen = expanded[index] ?? false;
                const dateLabel = after.dueDate
                  ? weekdayDateLabel(after.dueDate)
                  : "Needs date";

                return (
                  <li key={index} className="py-2.5">
                    <div className="flex items-start gap-2.5">
                      <Checkbox
                        size="sm"
                        className="mt-1"
                        checked={checked}
                        disabled={busy}
                        aria-label={`${
                          op.type === "delete"
                            ? "Trash"
                            : op.type === "create"
                              ? "Add"
                              : "Update"
                        } ${after.title || "proposal"}`}
                        onCheckedChange={(value) => {
                          setSelected(
                            value
                              ? [...selected, index]
                              : selected.filter((i) => i !== index),
                          );
                          token.current = crypto.randomUUID();
                        }}
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          "w-3 shrink-0 font-serif text-base leading-6",
                          op.type === "delete"
                            ? "text-destructive"
                            : op.type === "create"
                              ? "text-success"
                              : "text-primary",
                        )}
                      >
                        {op.type === "delete"
                          ? "−"
                          : op.type === "create"
                            ? "+"
                            : "~"}
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className={fieldLabel}>
                          {op.type === "delete"
                            ? "Trash"
                            : op.type === "create"
                              ? "Add"
                              : "Change"}{" "}
                          · {dateLabel}
                        </p>
                        <p
                          className={cn(
                            "break-words text-sm font-medium leading-snug",
                            op.type === "delete"
                              ? "text-destructive line-through"
                              : "text-foreground",
                          )}
                        >
                          {after.title || "(untitled)"}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-muted-foreground">
                          <span className="capitalize">
                            {after.priority} priority
                          </span>
                          <span>
                            {STATUS_LABELS[after.status] ?? after.status}
                          </span>
                          {before &&
                            before.dueDate &&
                            before.dueDate !== after.dueDate && (
                              <span className="line-through">
                                was {weekdayDateLabel(before.dueDate)}
                              </span>
                            )}
                          {before &&
                            op.data?.status &&
                            before.status !== after.status && (
                              <span className="line-through">
                                was{" "}
                                {STATUS_LABELS[before.status] ?? before.status}
                              </span>
                            )}
                          {after.subtasks.length > 0 && (
                            <span>
                              {after.subtasks.filter((s) => s.completed).length}
                              /{after.subtasks.length} subtasks
                            </span>
                          )}
                        </p>

                        {op.type === "create" &&
                          !op.data?.groupId &&
                          draft.suggestedGroupName && (
                            <p className="mt-1.5 text-[11px] text-muted-foreground">
                              Suggested group:{" "}
                              <span className="font-medium text-foreground">
                                {draft.suggestedGroupName}
                              </span>{" "}
                              — pick it in Edit if it matches one of yours.
                            </p>
                          )}

                        {duplicate && (
                          <p
                            role="status"
                            className="mt-1.5 border-l-2 border-l-warning pl-2 text-[11px] leading-relaxed text-warning"
                          >
                            {duplicate}
                          </p>
                        )}

                        {rowOpen && op.type !== "delete" && (
                          <div className="mt-3 space-y-2.5 border-l border-border pl-3">
                            <Input
                              label="Title"
                              size="sm"
                              required
                              maxLength={200}
                              value={op.data?.title ?? before?.title ?? ""}
                              onChange={(e) =>
                                changeOperation(index, {
                                  title: e.target.value,
                                })
                              }
                              disabled={busy}
                            />
                            <div className="grid grid-cols-2 gap-2">
                              <Input
                                label="Date"
                                type="date"
                                size="sm"
                                required
                                value={
                                  op.data?.dueDate ?? before?.dueDate ?? ""
                                }
                                onChange={(e) =>
                                  changeOperation(index, {
                                    dueDate: e.target.value,
                                  })
                                }
                                disabled={busy}
                              />
                              <Select
                                label="Priority"
                                value={
                                  op.data?.priority ??
                                  before?.priority ??
                                  "normal"
                                }
                                onValueChange={(value) =>
                                  changeOperation(index, { priority: value })
                                }
                                disabled={busy}
                                options={[
                                  { value: "high", label: "High" },
                                  { value: "normal", label: "Normal" },
                                  { value: "low", label: "Low" },
                                ]}
                              />
                              <Select
                                label="Status"
                                value={
                                  op.data?.status ?? before?.status ?? "todo"
                                }
                                onValueChange={(value) =>
                                  changeOperation(index, {
                                    status: value as TaskDraft["status"],
                                  })
                                }
                                disabled={busy}
                                options={[
                                  { value: "todo", label: "To do" },
                                  { value: "in_progress", label: "In progress" },
                                  { value: "completed", label: "Done" },
                                ]}
                              />
                            </div>
                            <Select
                              label="Group"
                              value={
                                op.data?.groupId !== undefined
                                  ? (op.data.groupId ?? "")
                                  : (before?.groupId ?? "")
                              }
                              disabled={busy}
                              onValueChange={(value) =>
                                changeOperation(index, {
                                  groupId: value || null,
                                })
                              }
                              options={[
                                { value: "", label: "Ungrouped" },
                                ...groups.map((group) => ({
                                  value: group.id,
                                  label: group.name,
                                })),
                              ]}
                            />
                            <Textarea
                              label="Notes"
                              minRows={2}
                              maxRows={6}
                              maxLength={2000}
                              value={op.data?.notes ?? before?.notes ?? ""}
                              onChange={(e) =>
                                changeOperation(index, {
                                  notes: e.target.value,
                                })
                              }
                              disabled={busy}
                            />
                            <Checkbox
                              size="sm"
                              checked={after.completed}
                              disabled={busy}
                              label="Complete with all subtasks"
                              onCheckedChange={(value) => {
                                const completed = Boolean(value);
                                changeOperation(index, {
                                  completed,
                                  subtasks: after.subtasks.map((subtask) => ({
                                    ...subtask,
                                    completed,
                                  })),
                                });
                              }}
                            />
                            {after.subtasks.map((sub, i) => (
                              <div
                                key={sub.id ?? i}
                                className="flex items-center gap-2"
                              >
                                <Checkbox
                                  size="sm"
                                  checked={sub.completed}
                                  disabled={busy}
                                  aria-label={`Complete proposed subtask ${i + 1}`}
                                  onCheckedChange={(value) =>
                                    changeOperation(index, {
                                      subtasks: after.subtasks.map((item, n) =>
                                        n === i
                                          ? {
                                              ...item,
                                              completed: Boolean(value),
                                            }
                                          : item,
                                      ),
                                      completed: undefined,
                                    })
                                  }
                                />
                                <Input
                                  aria-label={`Subtask ${i + 1} title`}
                                  size="sm"
                                  className="min-w-0 flex-1"
                                  maxLength={200}
                                  value={sub.title}
                                  disabled={busy}
                                  onChange={(event) =>
                                    changeOperation(index, {
                                      subtasks: after.subtasks.map((item, n) =>
                                        n === i
                                          ? {
                                              ...item,
                                              title: event.target.value,
                                            }
                                          : item,
                                      ),
                                      completed: undefined,
                                    })
                                  }
                                />
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  disabled={busy}
                                  aria-label={`Remove proposed subtask ${i + 1}`}
                                  onClick={() =>
                                    changeOperation(index, {
                                      subtasks: after.subtasks.filter(
                                        (_, n) => n !== i,
                                      ),
                                      completed: undefined,
                                    })
                                  }
                                >
                                  <PlainIcon name="close" size={14} />
                                </Button>
                              </div>
                            ))}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={busy}
                              onClick={() =>
                                changeOperation(index, {
                                  subtasks: [
                                    ...after.subtasks,
                                    {
                                      id: crypto.randomUUID(),
                                      title: "",
                                      completed: false,
                                    },
                                  ],
                                  completed: undefined,
                                })
                              }
                            >
                              Add subtask
                            </Button>
                          </div>
                        )}
                      </div>

                      {op.type !== "delete" && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpanded((current) => ({
                              ...current,
                              [index]: !current[index],
                            }))
                          }
                          aria-expanded={rowOpen}
                          className="shrink-0 pt-1 text-[11px] font-medium text-primary hover:text-primary/80"
                        >
                          {rowOpen ? "Done" : "Edit"}
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {duplicateLookupTruncated && (
            <p className="mt-2 text-[11px] text-muted-foreground">
              Duplicate hints compare this draft with the first 100 active
              todos.
            </p>
          )}

          {error && (
            <p
              role="alert"
              className="mt-3 border-l-2 border-l-destructive bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive"
            >
              {error}
            </p>
          )}
        </div>

        {/* Footer Actions */}
        <div className="shrink-0 border-t border-border bg-background pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => {
                setReviewing(false);
                setError("");
              }}
            >
              Back
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={busy}
              onClick={reset}
            >
              Discard
            </Button>
            <Button
              type="button"
              size="sm"
              className="ml-auto"
              disabled={busy || !selected.length || hasInvalidSelection}
              onClick={() => void apply()}
            >
              {busy ? "Applying…" : `Apply ${selected.length}`}
            </Button>
          </div>
        </div>
      </section>
    );
  }

  // ── /ask panel: output only ──
  // The composer owns the prompt, the window pill and the Send, so this renders
  // just what the run produced: its progress, the one question it asked, and
  // the classified failure. Nothing here asks for a date again or for a
  // priority — the window lives in the composer and the model picks priority.
  if (panel) {
    if (!busy && !error && !success && !reasoning && !draft?.needsDates) return null;

    return (
      <section className="flex flex-col gap-3" aria-label="AI todo run">
        {draft?.needsDates && (
          <ClarifyingQuestion
            question={
              draft.question ?? "Which date or date range should these todos use?"
            }
            detail="Pick a window and the draft is prepared again with it."
            options={DATE_CHOICES.map((choice) => ({
              id: choice.id,
              label: choice.label,
              description: choice.description,
            }))}
            allowOther
            otherLabel="Use the window I picked above"
            answer={clarifyingAnswer}
            onAnswer={(chosen) => {
              const picked = dateRangeForChoice(chosen.ids[0]);
              if (picked) selectDateRange(picked);
              // "Other" hands over no preset: it means the window already set
              // in the composer above, not a discarded prompt. With no window
              // at all, fall back to today *and show it* instead of looping on
              // this card with an empty date.
              const nextDate = picked ? calendarDateToIso(picked.start) : date;
              const nextEnd = picked
                ? calendarDateToIso(picked.end ?? picked.start)
                : endDate || nextDate;
              if (!nextDate) {
                const today = istTodayIso();
                setWindow({ date: today, endDate: today });
                void generate({ date: today, endDate: today });
                return;
              }
              void generate({ date: nextDate, endDate: nextEnd });
            }}
            onSkip={() => {
              const today = istTodayIso();
              setWindow({ date: today, endDate: today });
              void generate({ date: today, endDate: today });
            }}
            skippedText="Using today"
          />
        )}

        {reasoning && (
          <ThinkingTrace
            variant="reasoning"
            status={busy ? "running" : genFailed ? "error" : "done"}
            startedAt={startedAt ?? undefined}
            steps={reasoningSteps(reasoning)}
            className="mb-2.5 text-[12.5px] [&_svg]:size-3.5"
          />
        )}

        {busy && (
          <TaskProgress
            title={draft ? "Revising the draft" : "Preparing a draft"}
            status="running"
            phases={["Reading your request", "Drafting changes"]}
            phase={0}
            startedAt={startedAt ?? undefined}
            message="Nothing is saved until you apply the draft."
            onCancel={busy ? () => abortRef.current?.abort() : undefined}
          />
        )}

        {error && genFailed && (
          <TaskProgress
            title={draft ? "Revising the draft" : "Preparing a draft"}
            status="error"
            phases={["Reading your request", "Drafting changes"]}
            phase={0}
            startedAt={startedAt ?? undefined}
            errorText={error}
            onRetry={() => void generate()}
          />
        )}

        {error && !genFailed && (
          <p
            role="alert"
            className="border-l-2 border-l-destructive bg-destructive/10 px-3 py-2 text-xs leading-relaxed text-destructive"
          >
            {error}
          </p>
        )}

        {success && (
          <p
            role="status"
            className="border-l-2 border-l-success bg-success/10 px-3 py-2 text-xs leading-relaxed text-success"
          >
            {success}
          </p>
        )}
      </section>
    );
  }

  // ── Step 1: Prompt & Dates Compose Step ──
  return (
    <section
      className={cn(
        "flex flex-col gap-4",
        !slim &&
          "rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]",
        slim && "py-1",
      )}
      aria-label="AI todo assistant"
    >
      {compact && !page && (
        <div>
          <h3 className="font-serif text-[1.375rem] font-medium leading-tight text-foreground">
            Plan your study todos
          </h3>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Choose dates and say what you want to plan. You review every
            proposed todo before anything is saved.
          </p>
        </div>
      )}

      {page && (
        <p className="text-sm leading-relaxed text-muted-foreground">
          Choose dates and describe the week. You review every proposed todo
          here before anything is saved.
        </p>
      )}

      {!slim && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-serif text-xl text-foreground">Plan with AI</h3>
            <p className="mt-1 text-xs text-muted-foreground">
              Describe the work. Review every change before it is saved.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(!open)}
            aria-expanded={open}
          >
            {open ? "Close assistant" : "Create with AI"}
          </Button>
        </div>
      )}

      {open && (
        <>
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              void generate();
            }}
          >
            <Textarea
              id="ai-todo-prompt"
              label="What would you like to plan?"
              required
              maxLength={MAX_TODO_PROMPT_CHARS}
              minRows={slim ? 3 : 3}
              maxRows={10}
              showCount
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Create revision todos for my weaker subjects, or reschedule unfinished work…"
              disabled={busy}
            />

            <div className="flex flex-col items-start gap-2">
              <span id="ai-todo-dates-label" className={fieldLabel}>
                Planning dates (optional)
              </span>
              <DateRangePicker
                aria-labelledby="ai-todo-dates-label"
                value={selectedRange}
                onValueChange={selectDateRange}
                presets={PLANNING_DATE_PRESETS}
                locales="en-IN"
                placeholder="Choose dates"
                disabled={busy}
                portal
                className="max-w-full"
              />
            </div>

            {draft?.needsDates && (
              <ClarifyingQuestion
                question={
                  draft.question ??
                  "Which date or date range should these todos use?"
                }
                detail="Pick a range and the draft is prepared again with it."
                options={DATE_CHOICES.map((choice) => ({
                  id: choice.id,
                  label: choice.label,
                  description: choice.description,
                }))}
                allowOther
                otherLabel="Choose a range above"
                answer={clarifyingAnswer}
                onAnswer={(chosen) => {
                  const range = dateRangeForChoice(chosen.ids[0]);
                  if (range) selectDateRange(range);
                  // No preset means the window already chosen above. With none
                  // at all, today is the honest default (and it is shown in
                  // the picker), never an empty date that re-asks forever.
                  const nextDate = range
                    ? calendarDateToIso(range.start)
                    : date;
                  const nextEnd = range
                    ? calendarDateToIso(range.end ?? range.start)
                    : endDate || nextDate;
                  if (!nextDate) {
                    const today = istTodayIso();
                    setWindow({ date: today, endDate: today });
                    void generate({ date: today, endDate: today });
                    return;
                  }
                  void generate({ date: nextDate, endDate: nextEnd });
                }}
                onSkip={() => {
                  // The route needs a date to draft against; "today" is the
                  // honest default when the person declines to pick one.
                  const today = istTodayIso();
                  setWindow({ date: today, endDate: today });
                  void generate({ date: today, endDate: today });
                }}
                skippedText="Using today"
              />
            )}

            {slim && !panel && (
              <div className="border-t border-border pt-3">
                <p className={cn("flex items-center gap-1.5", fieldLabel)}>
                  <PlainIcon
                    name="flash"
                    size={12}
                    className="shrink-0 text-primary"
                  />
                  Start from a template
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => {
                      const today = istTodayIso();
                      selectDateRange({
                        start: isoToCalendarDate(today)!,
                        end: isoToCalendarDate(addIsoDays(today, 6))!,
                      });
                      setPrompt(
                        "Plan my study todos for the next 7 days based on my progress and unfinished work.",
                      );
                    }}
                  >
                    Next 7 days
                  </Button>
                  {[
                    [
                      "Revision plan",
                      "Create revision todos based on my study plan and recent mock performance.",
                    ],
                    [
                      "Weak topics",
                      "Create practice and revision todos for my weaker subjects and topics.",
                    ],
                    [
                      "Finish backlog",
                      "Review my unfinished todos and propose a manageable rescheduling plan.",
                    ],
                  ].map(([label, value]) => (
                    <Button
                      key={label}
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        if (!date) setWindow({ date: istTodayIso(), endDate: endDate || istTodayIso() });
                        setPrompt(value);
                      }}
                    >
                      {label}
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2.5 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <PlainIcon name="info" size={15} className="mt-0.5 shrink-0" />
                <span>
                  Uses your mock performance, study plan, and active tasks.
                  Nothing is saved until you approve.
                </span>
              </p>

              <div className="flex shrink-0 items-center gap-2">
                {draft && !draft.needsDates && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => setReviewing(true)}
                  >
                    Review draft ({draft.operations.length})
                  </Button>
                )}
                <Button
                  type="submit"
                  size="sm"
                  disabled={busy || !prompt.trim()}
                  icon={<PlainIcon name="sparkles" size={14} />}
                >
                  {busy
                    ? "Working…"
                    : draft && !draft.needsDates
                      ? "Regenerate"
                      : "Prepare draft"}
                </Button>
              </div>
            </div>
          </form>

          {reasoning && (
            <ThinkingTrace
              variant="reasoning"
              status={busy ? "running" : genFailed ? "error" : "done"}
              startedAt={startedAt ?? undefined}
              steps={reasoningSteps(reasoning)}
              className="mb-2.5 text-[12.5px] [&_svg]:size-3.5"
            />
          )}

          {busy && (
            <TaskProgress
              title={draft ? "Revising the draft" : "Preparing a draft"}
              status="running"
              phases={["Reading your request", "Drafting changes"]}
              phase={0}
              startedAt={startedAt ?? undefined}
              message="Nothing is saved until you apply the draft."
              onCancel={
                busy ? () => abortRef.current?.abort() : undefined
              }
            />
          )}

          {error && genFailed && (
            <TaskProgress
              title={draft ? "Revising the draft" : "Preparing a draft"}
              status="error"
              phases={["Reading your request", "Drafting changes"]}
              phase={0}
              startedAt={startedAt ?? undefined}
              errorText={error}
              onRetry={() => void generate()}
            />
          )}

          {success && (
            <p
              role="status"
              className="border-l-2 border-l-success bg-success/10 px-3 py-2 text-xs leading-relaxed text-success"
            >
              {success}
            </p>
          )}
        </>
      )}
    </section>
  );
}
