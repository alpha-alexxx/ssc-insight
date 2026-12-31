"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { PlainIcon, type IconName } from "@/components/ui/icon";
import {
  DateRangePicker,
  type DateRange,
  type DateRangePreset,
} from "@/components/ui/date-range-picker";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Plan } from "@/components/ui/plan";
import { ThinkingTrace } from "@/features/ai/client/thinking-trace";
import { ClarifyingQuestion } from "@/components/ui/clarifying-question";
import { AiSettingsForm } from "@/features/ai/client/ai-settings-form";
import { api, ApiError } from "@/platform/http/browser-api-client";
import { cancelAiRun, followAiRun, getAiRun, startAiRun } from "@/features/ai/client/run-client";
import { rememberLocalRun, updateLocalRun } from "@/features/ai/client/run-registry";
import { partialTodoPreview, type PartialTodoPreview } from "@/features/ai/partial";
import {
  settledRunChecked,
  type TodoHistoryDraft,
  type TodoHistoryRecord,
  type ToolHistorySnapshot,
} from "@/features/ai/tool-history";
import { stagePlanFor } from "@/features/ai/tool-stages";
import { MAX_TODO_PROMPT_CHARS, type AiCredentialSummary } from "@/features/ai/client-types";
import { addIsoDays, istTodayIso } from "@/features/study-plan/view-model";
import { weekdayDate, shortDate } from "@/platform/format";
import { cn } from "@/components/ui/class-names";
import { useInvalidateTodos, useTodoList } from "@/features/tasks/client/use-todos-data";
import type { Task, TaskDraft, TaskListResponse, Subtask } from "@/features/tasks/client/types";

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
  /** When returning to an existing background run, attach instead of POSTing. */
  resumeRunId?: string;
};

/** The planning window a host's composer pill is showing. */
export type TodoWindow = { date: string; endDate: string };

// ─────────────────────────────────────────────────────────────────────────────
// Pure helpers
// ─────────────────────────────────────────────────────────────────────────────

function reasoningSteps(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map((label) => ({ label }));
}

function weekdayDateLabel(iso: string): string {
  if (!iso) return "Needs date";
  const weekday = weekdayDate(iso).split(",")[0] ?? "";
  return `${weekday.slice(0, 3)} ${shortDate(iso)}`;
}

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

const DATE_CHOICES = [
  { id: "today", label: "Today", days: 1, description: "Just today's work" },
  { id: "next-7", label: "Next 7 days", days: 7, description: "This week" },
  { id: "next-14", label: "Next 14 days", days: 14, description: "A fortnight" },
  { id: "next-30", label: "Next 30 days", days: 30, description: "A month" },
] as const;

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
  suggestedGroupName?: string;
};

const STATUS_LABELS: Record<string, string> = {
  todo: "To do",
  in_progress: "In progress",
  completed: "Done",
};

function operationLabel(op: Proposal, before?: Task | null): string {
  const verb = op.type === "delete" ? "Trash" : op.type === "create" ? "Add" : "Change";
  const title = op.data?.title ?? before?.title ?? "untitled task";
  return `${verb} ${title}`;
}

export type InitialSuggestion = {
  title: string;
  dueDate?: string;
  priority?: "low" | "normal" | "high";
  status?: "todo" | "in_progress" | "completed";
  notes?: string;
  groupName?: string;
};

function suggestionOperation(suggestion: InitialSuggestion): Proposal {
  return {
    type: "create",
    data: {
      title: suggestion.title,
      dueDate: suggestion.dueDate ?? "",
      priority: suggestion.priority ?? "normal",
      ...(suggestion.status ? { status: suggestion.status } : {}),
      notes: suggestion.notes ?? "",
    },
  };
}

function suggestionDraft(suggestion: InitialSuggestion): DraftResponse {
  return {
    needsDates: false,
    suggestedGroupName: suggestion.groupName,
    operations: [suggestionOperation(suggestion)],
  };
}

function suggestionsDraft(suggestions: InitialSuggestion[]): DraftResponse {
  return {
    needsDates: false,
    suggestedGroupName: suggestions.find((suggestion) => suggestion.groupName)?.groupName,
    operations: suggestions.map(suggestionOperation),
  };
}

function historyDraftToDraft(draft: TodoHistoryDraft): DraftResponse {
  return {
    needsDates: draft.needsDates,
    ...(draft.question ? { question: draft.question } : {}),
    operations: draft.operations as unknown as Proposal[],
    ...(draft.before ? { before: draft.before as unknown as Record<string, Task> } : {}),
    ...(draft.contextTruncated ? { contextTruncated: true } : {}),
    ...(draft.suggestedGroupName ? { suggestedGroupName: draft.suggestedGroupName } : {}),
  };
}

function draftToHistoryDraft(draft: DraftResponse): TodoHistoryDraft {
  return {
    needsDates: draft.needsDates,
    ...(draft.question ? { question: draft.question } : {}),
    operations: draft.operations as unknown as TodoHistoryDraft["operations"],
    ...(draft.before ? { before: draft.before as unknown as TodoHistoryDraft["before"] } : {}),
    ...(draft.contextTruncated ? { contextTruncated: true } : {}),
    ...(draft.suggestedGroupName ? { suggestedGroupName: draft.suggestedGroupName } : {}),
  };
}

/** The values a proposal will land on, merging the draft over the "before" row. */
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
      : rawSubtasks.map((subtask) => ({ ...subtask, completed: explicitCompletion }));
  return {
    title: op.data?.title ?? before?.title ?? "",
    dueDate: op.data?.dueDate ?? before?.dueDate ?? "",
    priority: op.data?.priority ?? before?.priority ?? "normal",
    status: op.data?.status ?? before?.status ?? "todo",
    subtasks,
    completed,
    groupId: op.data?.groupId !== undefined ? op.data.groupId : (before?.groupId ?? null),
    notes: op.data?.notes ?? before?.notes ?? "",
  };
}

/** True when a selected non-delete row is missing required data. */
function isRowInvalid(op: Proposal, before: Task | null): boolean {
  if (op.type === "delete") return false;
  const title = (op.data?.title ?? before?.title)?.trim();
  const dueDate = op.data?.dueDate ?? before?.dueDate;
  const subtasks = op.data?.subtasks ?? [];
  return !title || !dueDate || subtasks.some((s) => !s.title.trim());
}

/** A short "possible duplicate" hint, or "" when there is nothing to flag. */
function findDuplicateWarning(
  draft: DraftResponse | null,
  existingTodos: Task[],
  index: number,
  op: Proposal,
  before: Task | null,
): string {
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
      otherValue.dueDate === value.dueDate && otherValue.title.trim().toLocaleLowerCase() === title
    );
  });

  return existing || proposed ? "Possible duplicate — same title and date." : "";
}

// ─────────────────────────────────────────────────────────────────────────────
// Style tokens
// ─────────────────────────────────────────────────────────────────────────────

const fieldLabel = "text-xs font-semibold uppercase tracking-[0.06em] text-foreground/70";

// ─────────────────────────────────────────────────────────────────────────────
// UI atoms
// ─────────────────────────────────────────────────────────────────────────────

/** A small, color-coded chip naming what a row does. */
function TypeChip({ type }: { type: Proposal["type"] }) {
  const config = {
    create: { label: "Add", className: "border-success/30 bg-success/10 text-success" },
    update: { label: "Change", className: "border-primary/30 bg-primary/10 text-primary" },
    delete: {
      label: "Remove",
      className: "border-destructive/30 bg-destructive/10 text-destructive",
    },
  }[type];
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-md border px-1.5 py-0.5 text-xs font-semibold uppercase leading-none tracking-wide",
        config.className,
      )}
    >
      {config.label}
    </span>
  );
}

function PriorityDot({ priority }: { priority: string }) {
  const color =
    priority === "high"
      ? "bg-destructive"
      : priority === "low"
        ? "bg-muted-foreground/50"
        : "bg-primary";
  return (
    <span className="inline-flex items-center gap-1.5 capitalize text-muted-foreground">
      <span className={cn("size-1.5 rounded-full", color)} aria-hidden="true" />
      {priority}
    </span>
  );
}

function StatusPill({ status }: { status: string }) {
  const style =
    status === "completed"
      ? "bg-success/10 text-success"
      : status === "in_progress"
        ? "bg-primary/10 text-primary"
        : "bg-muted text-muted-foreground";
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-1.5 py-0.5 text-xs font-medium leading-none",
        style,
      )}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

function SubtaskCount({ subtasks }: { subtasks: Subtask[] }) {
  if (subtasks.length === 0) return null;
  const completed = subtasks.filter((s) => s.completed).length;
  return (
    <span className="text-muted-foreground">
      {completed}/{subtasks.length} subtasks
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared status blocks
// ─────────────────────────────────────────────────────────────────────────────

function ReasoningNote({
  reasoning,
  busy,
  genFailed,
  startedAt,
}: {
  reasoning: string;
  busy: boolean;
  genFailed: boolean;
  startedAt: number | null;
}) {
  if (!reasoning) return null;
  return (
    <ThinkingTrace
      variant="reasoning"
      status={busy ? "running" : genFailed ? "error" : "done"}
      startedAt={startedAt ?? undefined}
      steps={reasoningSteps(reasoning)}
      className="mb-2.5 text-[12.5px] [&_svg]:size-3.5"
    />
  );
}

function GenerationStatus({
  busy,
  genFailed,
  error,
  stages,
  title,
  onRetry,
  onCancel,
}: {
  busy: boolean;
  genFailed: boolean;
  error: string;
  stages: string[];
  title: string;
  onRetry: () => void;
  onCancel: () => void;
}) {
  if (!busy && !(error && genFailed)) return null;
  const tasks = stagePlanFor("todos", stages, {
    busy,
    failed: genFailed,
    error: error || "Could not prepare todos.",
  });
  return (
    <div className="flex flex-col gap-2">
      <Plan title={title} tasks={tasks} />
      {busy ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Nothing is saved until you apply the draft.
        </p>
      ) : null}
      <div className="flex justify-end">
        {busy ? (
          <Button type="button" variant="outline" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            icon={<PlainIcon name="rotateCcw" size={13} />}
            onClick={onRetry}
          >
            Retry
          </Button>
        )}
      </div>
    </div>
  );
}

function StatusCard({
  tone,
  title,
  description,
}: {
  tone: "success" | "error";
  title: string;
  description?: string;
}) {
  const styles =
    tone === "success"
      ? { ring: "border-success/20 bg-success/5", badge: "bg-success/10 text-success", glyph: "✓" }
      : {
          ring: "border-destructive/20 bg-destructive/5",
          badge: "bg-destructive/10 text-destructive",
          glyph: "!",
        };
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border p-3.5", styles.ring)}>
      <span
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold",
          styles.badge,
        )}
        aria-hidden="true"
      >
        {styles.glyph}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{title}</p>
        {description && (
          <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{description}</p>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Clarifying question
// ─────────────────────────────────────────────────────────────────────────────

function ClarifyingCard({
  question,
  detail,
  otherLabel,
  answer,
  onAnswer,
  onSkip,
}: {
  question?: string;
  detail: string;
  otherLabel: string;
  answer: { ids: string[]; labels: string[] } | null;
  onAnswer: (chosen: { ids: string[] }) => void;
  onSkip: () => void;
}) {
  return (
    <ClarifyingQuestion
      question={question ?? "Which date or date range should these todos use?"}
      detail={detail}
      options={DATE_CHOICES.map((choice) => ({
        id: choice.id,
        label: choice.label,
        description: choice.description,
      }))}
      allowOther
      otherLabel={otherLabel}
      answer={answer}
      onAnswer={onAnswer}
      onSkip={onSkip}
      skippedText="Using today"
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Starter templates
// ─────────────────────────────────────────────────────────────────────────────

const TEMPLATES: {
  label: string;
  prompt: string;
  hint: string;
  icon: IconName;
  /** The icon plate's tint. Only the first template follows the palette accent. */
  plate: string;
}[] = [
  {
    label: "Next 7 days",
    prompt: "Plan my study todos for the next 7 days based on my progress and unfinished work.",
    hint: "Set the week and pick this",
    icon: "calendar",
    plate: "bg-primary/10 text-primary",
  },
  {
    label: "Revision plan",
    prompt: "Create revision todos based on my study plan and recent mock performance.",
    hint: "From recent mocks",
    icon: "fileText",
    plate: "bg-violet-500/10 text-violet-600 dark:text-violet-400",
  },
  {
    label: "Weak topics",
    prompt: "Create practice and revision todos for my weaker subjects and topics.",
    hint: "Focus where it counts",
    icon: "target",
    plate: "bg-success/10 text-success",
  },
  {
    label: "Finish backlog",
    prompt: "Review my unfinished todos and propose a manageable rescheduling plan.",
    hint: "Clear the decks",
    icon: "success",
    plate: "bg-chart-2/10 text-chart-2",
  },
];

function TemplateCards({
  busy,
  prompt,
  onPick,
}: {
  busy: boolean;
  prompt: string;
  onPick: (template: (typeof TEMPLATES)[number]) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5 @[32rem]:grid-cols-4">
      {TEMPLATES.map((template) => {
        // The card whose prompt sits in the field reads as the chosen one.
        const chosen = prompt.trim() === template.prompt;
        return (
          <button
            key={template.label}
            type="button"
            disabled={busy}
            aria-current={chosen ? "true" : undefined}
            title={template.hint}
            onClick={() => onPick(template)}
            className={cn(
              "flex items-center gap-2 rounded-[var(--radius-card)] border border-border bg-card px-2 py-1.5 text-left transition-colors",
              "hover:border-primary/40 hover:bg-primary/5",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40",
              "disabled:cursor-not-allowed disabled:opacity-50",
              chosen && "border-primary/40 bg-primary/5",
            )}
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-[var(--radius-card)]",
                template.plate,
              )}
              aria-hidden="true"
            >
              <PlainIcon name={template.icon} size={15} />
            </span>
            <span className="min-w-0">
              <span className="block text-[12px] font-semibold leading-tight text-foreground">
                {template.label}
              </span>
              <span className="mt-0.5 block truncate text-xs leading-tight text-muted-foreground">
                {template.hint}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Review ledger — Step 2
// ─────────────────────────────────────────────────────────────────────────────

function ReviewLedger({
  draft,
  busy,
  selected,
  expanded,
  applying,
  error,
  reasoning,
  genFailed,
  startedAt,
  groups,
  existingTodos,
  duplicateLookupTruncated,
  date,
  endDate,
  onSetSelected,
  onChange,
  onToggleExpanded,
  onBack,
  onDiscard,
  onApply,
}: {
  draft: DraftResponse;
  busy: boolean;
  selected: number[];
  expanded: Record<number, boolean>;
  applying: boolean;
  error: string;
  reasoning: string;
  genFailed: boolean;
  startedAt: number | null;
  groups: { id: string; name: string }[];
  existingTodos: Task[];
  duplicateLookupTruncated: boolean;
  date: string;
  endDate: string;
  onSetSelected: (next: number[]) => void;
  onChange: (index: number, patch: TaskDraft) => void;
  onToggleExpanded: (index: number) => void;
  onBack: () => void;
  onDiscard: () => void;
  onApply: () => void;
}) {
  const selectedInvalid = draft.operations.some(
    (op, i) =>
      selected.includes(i) && isRowInvalid(op, op.id ? (draft.before?.[op.id] ?? null) : null),
  );

  const allSelected = selected.length === draft.operations.length;
  const rangeLabel = date
    ? endDate && endDate !== date
      ? `${shortDate(date)} – ${shortDate(endDate)}`
      : shortDate(date)
    : null;

  const selectAll = () => onSetSelected(draft.operations.map((_, i) => i));
  const clearAll = () => onSetSelected([]);

  return (
    <section className="flex flex-col gap-3" aria-label="Review proposed todos">
      {/* Header — pinned */}
      <header className="shrink-0 border-b border-border pb-3">
        <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
          <div>
            <h3 className="font-serif text-[1.25rem] font-medium leading-tight text-foreground">
              Review changes
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {draft.operations.length} {draft.operations.length === 1 ? "change" : "changes"}
              {rangeLabel ? ` for ${rangeLabel}` : ""}
              {" · "}
              <span className="font-medium text-foreground">{selected.length} selected</span>
            </p>
          </div>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy || allSelected}
              onClick={selectAll}
            >
              Select all
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy || selected.length === 0}
              onClick={clearAll}
            >
              Clear
            </Button>
          </div>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
          Only checked rows are applied. Use{" "}
          <span className="font-medium text-foreground">Edit</span> on any row to adjust its title,
          date, priority, status, or subtasks.
        </p>
      </header>

      <div className="py-2">
        <ReasoningNote
          reasoning={reasoning}
          busy={busy}
          genFailed={genFailed}
          startedAt={startedAt}
        />

        {draft.contextTruncated && (
          <p className="my-2 rounded-r-md border-l-2 border-l-warning bg-warning/5 px-2.5 py-1.5 text-xs leading-relaxed text-warning">
            Only part of your task history fitted in the AI context. Review suggestions against the
            rest of your planner.
          </p>
        )}

        {!draft.operations.length ? (
          <EmptyLedger onBack={onBack} />
        ) : (
          <ul className="flex flex-col gap-1.5">
            {draft.operations.map((op, index) => {
              const before = op.id ? (draft.before?.[op.id] ?? null) : null;
              return (
                <LedgerRow
                  key={index}
                  index={index}
                  op={op}
                  before={before ?? null}
                  duplicate={findDuplicateWarning(draft, existingTodos, index, op, before ?? null)}
                  checked={selected.includes(index)}
                  invalid={selected.includes(index) && isRowInvalid(op, before ?? null)}
                  rowOpen={expanded[index] ?? false}
                  busy={busy}
                  groups={groups}
                  suggestedGroupName={draft.suggestedGroupName}
                  onChange={(patch) => onChange(index, patch)}
                  onToggleSelected={(checked) =>
                    onSetSelected(
                      checked ? [...selected, index] : selected.filter((i) => i !== index),
                    )
                  }
                  onToggleOpen={() => onToggleExpanded(index)}
                />
              );
            })}
          </ul>
        )}

        {duplicateLookupTruncated && (
          <p className="mt-2 text-xs text-muted-foreground">
            Duplicate hints compare this draft with the first 100 active todos.
          </p>
        )}

        {error && (
          <div className="mt-3">
            <StatusCard tone="error" title="Could not apply your changes" description={error} />
          </div>
        )}
      </div>

      <footer className="shrink-0 border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onBack}>
            Back
          </Button>
          <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onDiscard}>
            Discard
          </Button>
          <Button
            type="button"
            size="sm"
            className="ml-auto"
            disabled={busy || !selected.length || selectedInvalid}
            onClick={onApply}
          >
            {busy
              ? "Applying…"
              : selectedInvalid
                ? "Fix selected rows"
                : selected.length === 0
                  ? "Nothing selected"
                  : `Apply ${selected.length} ${selected.length === 1 ? "change" : "changes"}`}
          </Button>
        </div>
      </footer>
    </section>
  );
}

function EmptyLedger({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border py-10 text-center">
      <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <PlainIcon name="info" size={18} />
      </div>
      <div>
        <p className="text-sm font-medium text-foreground">No changes proposed</p>
        <p className="mt-1 text-xs text-muted-foreground">Try a more specific instruction.</p>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={onBack}>
        Try another prompt
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Ledger row — the diff view
// ─────────────────────────────────────────────────────────────────────────────

function LedgerRow({
  index,
  op,
  before,
  duplicate,
  checked,
  invalid,
  rowOpen,
  busy,
  groups,
  suggestedGroupName,
  onChange,
  onToggleSelected,
  onToggleOpen,
}: {
  index: number;
  op: Proposal;
  before: Task | null;
  duplicate: string;
  checked: boolean;
  invalid: boolean;
  rowOpen: boolean;
  busy: boolean;
  groups: { id: string; name: string }[];
  suggestedGroupName?: string;
  onChange: (patch: TaskDraft) => void;
  onToggleSelected: (checked: boolean) => void;
  onToggleOpen: () => void;
}) {
  const after = proposedValue(op, before);
  const verb = op.type === "delete" ? "Trash" : op.type === "create" ? "Add" : "Change";
  const titleChanged = op.type === "update" && before !== null && before.title !== after.title;

  // Changed values, shown inline as strikethrough → bold.
  const dateChanged = op.type === "update" && before?.dueDate !== after.dueDate;
  const priorityChanged = op.type === "update" && before?.priority !== after.priority;
  const statusChanged = op.type === "update" && before?.status !== after.status;

  return (
    <li
      className={cn(
        "rounded-xl border bg-card transition-colors",
        invalid ? "border-destructive/40 ring-1 ring-destructive/20" : "border-border",
        checked && !invalid && "border-primary/30",
        rowOpen && "ring-1 ring-primary/20",
        op.type === "delete" && "bg-destructive/[0.02]",
      )}
    >
      <div className="flex items-start gap-2.5 p-3">
        <Checkbox
          size="sm"
          className="mt-0.5"
          checked={checked}
          disabled={busy}
          aria-label={`${verb} ${after.title || "proposal"}`}
          onCheckedChange={(value) => onToggleSelected(Boolean(value))}
        />

        <div className="min-w-0 flex-1 space-y-1.5">
          {/* Title line */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
              <TypeChip type={op.type} />
              {titleChanged ? (
                <>
                  <span className="truncate text-sm text-muted-foreground line-through">
                    {before!.title}
                  </span>
                  <span className="text-sm text-muted-foreground" aria-hidden="true">
                    →
                  </span>
                  <span className="break-words text-sm font-medium text-foreground">
                    {after.title}
                  </span>
                </>
              ) : (
                <span
                  className={cn(
                    "break-words text-sm font-medium",
                    op.type === "delete" ? "text-destructive line-through" : "text-foreground",
                  )}
                >
                  {after.title || "(untitled)"}
                </span>
              )}
            </div>
            {op.type !== "delete" && (
              <button
                type="button"
                onClick={onToggleOpen}
                aria-expanded={rowOpen}
                className="shrink-0 rounded-md px-1.5 py-0.5 text-xs font-medium text-primary transition-colors hover:bg-primary/10"
              >
                {rowOpen ? "Done" : "Edit"}
              </button>
            )}
          </div>

          {/* Meta line — inline diff when values changed */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
            {dateChanged ? (
              <>
                <span className="text-muted-foreground line-through">
                  {before!.dueDate ? weekdayDateLabel(before!.dueDate) : "No date"}
                </span>
                <span className="font-medium text-foreground">
                  {weekdayDateLabel(after.dueDate)}
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">{weekdayDateLabel(after.dueDate)}</span>
            )}

            {priorityChanged ? (
              <>
                <span className="capitalize text-muted-foreground line-through">
                  {before!.priority}
                </span>
                <PriorityDot priority={after.priority} />
              </>
            ) : (
              op.type !== "delete" && <PriorityDot priority={after.priority} />
            )}

            {statusChanged ? (
              <>
                <span className="text-muted-foreground line-through">
                  {STATUS_LABELS[before!.status] ?? before!.status}
                </span>
                <StatusPill status={after.status} />
              </>
            ) : (
              op.type !== "delete" && <StatusPill status={after.status} />
            )}

            {op.type !== "delete" && <SubtaskCount subtasks={after.subtasks} />}

            {op.type === "delete" && (
              <span className="text-xs italic text-destructive/80">Will be removed</span>
            )}
          </div>

          {/* Suggested group — creates only */}
          {op.type === "create" && !op.data?.groupId && suggestedGroupName && (
            <p className="text-xs text-muted-foreground">
              Suggested group:{" "}
              <span className="font-medium text-foreground">{suggestedGroupName}</span> — pick it in
              Edit if it matches one of yours.
            </p>
          )}

          {/* Duplicate warning */}
          {duplicate && (
            <p className="rounded-r-md border-l-2 border-l-warning bg-warning/5 px-2 py-1 text-xs leading-snug text-warning">
              {duplicate}
            </p>
          )}

          {/* Validation error */}
          {invalid && (
            <p className="rounded-r-md border-l-2 border-l-destructive bg-destructive/5 px-2 py-1 text-xs leading-snug text-destructive">
              A title and date are required before this row can be applied.
            </p>
          )}
        </div>
      </div>

      {/* Expanded edit form */}
      {rowOpen && op.type !== "delete" && (
        <div className="border-t border-border bg-muted/20 px-3 py-3">
          <EditFields
            before={before}
            after={after}
            busy={busy}
            groups={groups}
            onChange={onChange}
          />
        </div>
      )}
    </li>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Edit fields
// ─────────────────────────────────────────────────────────────────────────────

function EditFields({
  before,
  after,
  busy,
  groups,
  onChange,
}: {
  before: Task | null;
  after: ReturnType<typeof proposedValue>;
  busy: boolean;
  groups: { id: string; name: string }[];
  onChange: (patch: TaskDraft) => void;
}) {
  return (
    <div className="space-y-2.5">
      <Input
        label="Title"
        size="sm"
        required
        maxLength={200}
        value={after.title}
        onChange={(e) => onChange({ title: e.target.value })}
        disabled={busy}
      />
      <div className="grid grid-cols-2 gap-2">
        <Input
          label="Date"
          type="date"
          size="sm"
          required
          value={after.dueDate}
          onChange={(e) => onChange({ dueDate: e.target.value })}
          disabled={busy}
        />
        <Select
          label="Priority"
          value={after.priority}
          onValueChange={(value) => onChange({ priority: value })}
          disabled={busy}
          options={[
            { value: "high", label: "High" },
            { value: "normal", label: "Normal" },
            { value: "low", label: "Low" },
          ]}
        />
        <Select
          label="Status"
          value={after.status}
          onValueChange={(value) => onChange({ status: value as TaskDraft["status"] })}
          disabled={busy}
          options={[
            { value: "todo", label: "To do" },
            { value: "in_progress", label: "In progress" },
            { value: "completed", label: "Done" },
          ]}
        />
        <Select
          label="Group"
          value={after.groupId ?? ""}
          disabled={busy}
          onValueChange={(value) => onChange({ groupId: value || null })}
          options={[
            { value: "", label: "Ungrouped" },
            ...groups.map((group) => ({ value: group.id, label: group.name })),
          ]}
        />
      </div>
      <Textarea
        label="Notes"
        minRows={2}
        maxRows={6}
        maxLength={2000}
        value={after.notes}
        onChange={(e) => onChange({ notes: e.target.value })}
        disabled={busy}
      />
      <Checkbox
        size="sm"
        checked={after.completed}
        disabled={busy}
        label="Complete with all subtasks"
        onCheckedChange={(value) => {
          const completed = Boolean(value);
          onChange({
            completed,
            subtasks: after.subtasks.map((subtask) => ({ ...subtask, completed })),
          });
        }}
      />
      {after.subtasks.map((sub, i) => (
        <div key={sub.id ?? i} className="flex items-center gap-2">
          <Checkbox
            size="sm"
            checked={sub.completed}
            disabled={busy}
            aria-label={`Complete proposed subtask ${i + 1}`}
            onCheckedChange={(value) =>
              onChange({
                subtasks: after.subtasks.map((item, n) =>
                  n === i ? { ...item, completed: Boolean(value) } : item,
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
              onChange({
                subtasks: after.subtasks.map((item, n) =>
                  n === i ? { ...item, title: event.target.value } : item,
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
              onChange({
                subtasks: after.subtasks.filter((_, n) => n !== i),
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
          onChange({
            subtasks: [...after.subtasks, { id: crypto.randomUUID(), title: "", completed: false }],
            completed: undefined,
          })
        }
      >
        Add subtask
      </Button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Panel view (output only — /ask)
// ─────────────────────────────────────────────────────────────────────────────

function PanelView({
  busy,
  error,
  success,
  reasoning,
  genFailed,
  stages,
  startedAt,
  draft,
  partialPreview,
  partialContext,
  answering,
  onAnswer,
  onSkip,
  onRetry,
  onCancel,
}: {
  busy: boolean;
  error: string;
  success: string;
  reasoning: string;
  genFailed: boolean;
  stages: string[];
  startedAt: number | null;
  draft: DraftResponse | null;
  partialPreview: PartialTodoPreview | null;
  partialContext: { todoCount: number; groupCount: number } | null;
  answering: { ids: string[]; labels: string[] } | null;
  onAnswer: (chosen: { ids: string[] }) => void;
  onSkip: () => void;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const idle = !busy && !error && !success && !reasoning && !draft?.needsDates;
  if (idle) return null;

  return (
    <section className="flex flex-col gap-3" aria-label="AI todo run">
      {draft?.needsDates && (
        <ClarifyingCard
          question={draft.question}
          detail="Pick a window and the draft is prepared again with it."
          otherLabel="Use the window I picked above"
          answer={answering}
          onAnswer={onAnswer}
          onSkip={onSkip}
        />
      )}

      <ReasoningNote
        reasoning={reasoning}
        busy={busy}
        genFailed={genFailed}
        startedAt={startedAt}
      />

      <GenerationStatus
        busy={busy}
        genFailed={genFailed}
        error={error}
        stages={stages}
        title={draft ? "Revising the draft" : "Preparing a draft"}
        onRetry={onRetry}
        onCancel={onCancel}
      />

      {busy && partialContext ? (
        <p className="text-xs leading-5 text-muted-foreground">
          Read {partialContext.todoCount} active task
          {partialContext.todoCount === 1 ? "" : "s"} and {partialContext.groupCount} group
          {partialContext.groupCount === 1 ? "" : "s"}.
        </p>
      ) : null}
      {busy && partialPreview ? (
        <div className="rounded-xl bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-foreground shadow-[inset_0_0_0_1px_var(--border)]">
          <p className="font-medium">Drafting proposals ({partialPreview.operations.length})</p>
          <ul className="mt-1 flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
            {partialPreview.operations.slice(0, 4).map((op, index) => (
              <li key={`${op.title}-${index}`}>{op.title || op.type}</li>
            ))}
          </ul>
          <p className="mt-1.5 text-muted-foreground">
            Review and Apply unlock after the draft is validated.
          </p>
        </div>
      ) : null}
      {error && !genFailed && (
        <StatusCard tone="error" title="Could not prepare todos" description={error} />
      )}
      {success && <StatusCard tone="success" title="Changes applied" description={success} />}
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Public wrapper
// ─────────────────────────────────────────────────────────────────────────────

export function TodoAiComposer({
  onChanged,
  compact = false,
  variant = "compact",
  configured,
  onAiConfigured,
  onTakeoverChange,
  onApplied,
  initialSuggestion,
  initialSuggestions,
  onDirtyChange,
  run,
  saved,
  onHistorySnapshot,
  range,
  onRangeChange,
  onBusyChange,
}: {
  onChanged?: () => void;
  compact?: boolean;
  variant?: "compact" | "page" | "panel";
  configured?: boolean;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onTakeoverChange?: (active: boolean) => void;
  onApplied?: (count: number, labels: string[]) => void;
  initialSuggestion?: InitialSuggestion;
  initialSuggestions?: InitialSuggestion[];
  onDirtyChange?: (dirty: boolean) => void;
  run?: TodoToolRun | null;
  /** A saved history entry reopened from the rail; it renders without re-running. */
  saved?: TodoHistoryRecord | null;
  onHistorySnapshot?: (snapshot: ToolHistorySnapshot) => void;
  range?: TodoWindow;
  onRangeChange?: (window: TodoWindow) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const slim = compact || variant === "page" || variant === "panel";

  if (slim && configured === false && !saved && !initialSuggestions?.length && !initialSuggestion) {
    return (
      <section className="flex flex-col gap-4 py-2" aria-label="AI todo assistant">
        <div>
          {variant === "compact" && (
            <h3 className="font-serif text-[1.375rem] font-medium leading-tight text-foreground">
              Plan your study todos
            </h3>
          )}
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Todo planning runs on AI. Set up a provider to draft revision todos and reschedules here
            — manual entry stays available in My Tasks.
          </p>
        </div>
        <div className="rounded-xl bg-muted/40 p-4 shadow-[inset_0_0_0_1px_var(--border)]">
          <AiSettingsForm variant="panel" showHeading={false} onChanged={onAiConfigured} />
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
      initialSuggestions={initialSuggestions}
      onDirtyChange={onDirtyChange}
      run={run}
      saved={saved}
      onHistorySnapshot={onHistorySnapshot}
      range={range}
      onRangeChange={onRangeChange}
      onBusyChange={onBusyChange}
    />
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Orchestrator
// ─────────────────────────────────────────────────────────────────────────────

function TodoAiComposerInner({
  onChanged,
  compact = false,
  variant = "compact",
  onTakeoverChange,
  onApplied,
  initialSuggestion,
  initialSuggestions,
  onDirtyChange,
  run,
  saved,
  onHistorySnapshot,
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
  initialSuggestions?: InitialSuggestion[];
  onDirtyChange?: (dirty: boolean) => void;
  run?: TodoToolRun | null;
  saved?: TodoHistoryRecord | null;
  onHistorySnapshot?: (snapshot: ToolHistorySnapshot) => void;
  range?: TodoWindow;
  onRangeChange?: (window: TodoWindow) => void;
  onBusyChange?: (busy: boolean) => void;
}) {
  const page = variant === "page";
  const panel = variant === "panel";
  const slim = compact || page || panel;

  const [open, setOpen] = useState(slim);
  const [prompt, setPrompt] = useState(saved?.prompt ?? initialSuggestion?.title ?? "");
  const [ownWindow, setOwnWindow] = useState<TodoWindow>({
    date: saved?.date ?? initialSuggestion?.dueDate ?? "",
    endDate: saved?.endDate ?? "",
  });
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
    saved?.draft
      ? historyDraftToDraft(saved.draft)
      : initialSuggestions?.length
        ? suggestionsDraft(initialSuggestions)
        : initialSuggestion
          ? suggestionDraft(initialSuggestion)
          : null,
  );
  const [reviewing, setReviewing] = useState(
    Boolean(saved?.draft || initialSuggestions?.length || initialSuggestion),
  );
  const [selected, setSelected] = useState<number[]>(() => {
    if (saved?.draft) return saved.draft.operations.map((_, index) => index);
    if (initialSuggestions?.length) return initialSuggestions.map((_, index) => index);
    return initialSuggestion ? [0] : [];
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() =>
    saved?.status === "failed"
      ? saved.error || "Could not prepare todos. Your existing todos are unchanged."
      : saved?.status === "cancelled"
        ? "The AI run was cancelled. Your existing todos are unchanged."
        : "",
  );
  const [success, setSuccess] = useState("");
  const [expanded, setExpanded] = useState<Record<number, boolean>>({});
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [partialPreview, setPartialPreview] = useState<PartialTodoPreview | null>(null);
  const [partialContext, setPartialContext] = useState<{
    todoCount: number;
    groupCount: number;
  } | null>(null);
  const [reasoning, setReasoning] = useState(saved?.reasoning ?? "");
  /** Real server stage checkpoints reached for this run. */
  const [stages, setStages] = useState<string[]>(saved?.stages ?? []);
  const [genFailed, setGenFailed] = useState(
    saved?.status === "failed" || saved?.status === "cancelled",
  );
  const [applying, setApplying] = useState(false);

  const token = useRef(crypto.randomUUID());
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef<string | null>(null);
  const lastRun = useRef<string | null>(null);
  const promptRef = useRef(saved?.prompt ?? initialSuggestion?.title ?? "");
  const historyRef = useRef(onHistorySnapshot);
  useEffect(() => {
    historyRef.current = onHistorySnapshot;
  }, [onHistorySnapshot]);
  const reasoningRef = useRef(saved?.reasoning ?? "");
  const stagesRef = useRef<string[]>(saved?.stages ?? []);
  const sessionIdRef = useRef<string | null>(saved?.id ?? null);
  const historyMetaRef = useRef<{
    prompt: string;
    date?: string;
    endDate?: string;
  } | null>(saved ? { prompt: saved.prompt, date: saved.date, endDate: saved.endDate } : null);

  useEffect(() => () => abortRef.current?.abort(), []);

  const showLedger = Boolean(reviewing && draft && !draft.needsDates);
  const takeover = page && showLedger;
  const dirty = panel ? Boolean(draft) : Boolean(prompt || date || endDate || draft);

  const clarifyingAnswer = !date
    ? null
    : (() => {
        const span = selectedRange
          ? Math.round((selectedRange.end.getTime() - selectedRange.start.getTime()) / 86_400_000) +
            1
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

  useEffect(() => {
    if (!run || run.id === lastRun.current) return;
    lastRun.current = run.id;
    promptRef.current = run.prompt;
    void generate({
      prompt: run.prompt,
      date: run.date,
      endDate: run.endDate,
      signal: run.signal,
      resumeRunId: run.resumeRunId,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);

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

  function publishHistory(
    status: "completed" | "failed" | "cancelled",
    extra?: {
      draft?: DraftResponse;
      applied?: { count: number; labels: string[] };
      error?: string;
    },
  ) {
    const sessionId = sessionIdRef.current;
    if (!sessionId) return;
    const meta = historyMetaRef.current;
    const latestDraft = extra?.draft ?? draft ?? undefined;
    historyRef.current?.({
      kind: "todos",
      sessionId,
      status,
      prompt: meta?.prompt ?? promptRef.current ?? "",
      checked: extra?.applied ? true : settledRunChecked(status),
      ...(meta?.date ? { date: meta.date } : {}),
      ...(meta?.endDate ? { endDate: meta.endDate } : {}),
      ...(latestDraft ? { draft: draftToHistoryDraft(latestDraft) } : {}),
      ...(extra?.applied ? { applied: extra.applied } : {}),
      ...(reasoningRef.current ? { reasoning: reasoningRef.current } : {}),
      ...(stagesRef.current.length ? { stages: stagesRef.current } : {}),
      ...(extra?.error ? { error: extra.error } : {}),
    });
  }

  function cancelActiveRun() {
    publishHistory("cancelled");
    const activeId = runIdRef.current;
    if (activeId) {
      updateLocalRun(activeId, { status: "cancelled" });
      void cancelAiRun(activeId).catch(() => undefined);
    }
    runIdRef.current = null;
    abortRef.current?.abort();
  }

  function reset() {
    abortRef.current?.abort();
    reasoningRef.current = "";
    stagesRef.current = [];
    sessionIdRef.current = null;
    historyMetaRef.current = null;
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
    setStages([]);
    setStartedAt(null);
  }

  const reference = useTodoList<TaskListResponse>("limit=100&view=all");
  const invalidateTodos = useInvalidateTodos();
  const groups = reference.data?.groups ?? [];
  const existingTodos = reference.data?.items ?? [];
  const duplicateLookupTruncated = (reference.data?.total ?? 0) > existingTodos.length;
  const loadTodoReference = reference.refresh;

  async function generate(overrides?: {
    prompt?: string;
    date?: string;
    endDate?: string;
    signal?: AbortSignal;
    resumeRunId?: string;
  }) {
    const askPrompt = overrides?.prompt ?? (prompt || promptRef.current);
    const askDate = overrides?.date ?? date;
    const askEndDate = overrides?.endDate ?? endDate;
    if (overrides?.signal?.aborted) return;
    reasoningRef.current = "";
    stagesRef.current = [];
    historyMetaRef.current = {
      prompt: askPrompt,
      ...(askDate ? { date: askDate } : {}),
      ...(askEndDate ? { endDate: askEndDate } : {}),
    };
    // A retry keeps its history session so the failed/partial entry is
    // replaced by the completed result; a fresh run starts a new session.
    const knownSession = sessionIdRef.current || overrides?.resumeRunId || null;
    const placeholderSession = knownSession ?? crypto.randomUUID();
    sessionIdRef.current = placeholderSession;
    const usesPlaceholder = !knownSession;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const onHostAbort = () => {
      publishHistory("cancelled");
      const activeId = runIdRef.current;
      if (activeId) {
        updateLocalRun(activeId, { status: "cancelled" });
        void cancelAiRun(activeId).catch(() => undefined);
      }
      controller.abort();
    };
    overrides?.signal?.addEventListener("abort", onHostAbort, { once: true });
    setBusy(true);
    setError("");
    setSuccess("");
    setGenFailed(false);
    setReasoning("");
    setStages([]);
    setStartedAt(Date.now());
    setPartialPreview(null);
    setPartialContext(null);
    let runId = overrides?.resumeRunId ?? null;
    let result: DraftResponse | null = null;
    let streamedResult: unknown;
    let streamError: { code: string; message: string; retryAfter?: number } | null = null;
    try {
      if (!runId) {
        const started = await startAiRun(
          "/api/ai/todos",
          {
            prompt: askPrompt,
            date: askDate || undefined,
            endDate: askEndDate || undefined,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;
        if (started.kind === "result") {
          result = started.data as DraftResponse;
        } else {
          runId = started.runId;
          runIdRef.current = runId;
          if (usesPlaceholder) sessionIdRef.current = runId;
          rememberLocalRun({
            id: runId,
            feature: "todos",
            status: "running",
            prompt: askPrompt,
            date: askDate || undefined,
            endDate: askEndDate || undefined,
          });
        }
      } else {
        runIdRef.current = runId;
        if (usesPlaceholder) sessionIdRef.current = runId;
      }
      if (!result && runId) {
        const outcome = await followAiRun(runId, {
          signal: controller.signal,
          onStage: (stage) => {
            if (stagesRef.current.includes(stage.id)) return;
            stagesRef.current = [...stagesRef.current, stage.id];
            setStages(stagesRef.current);
          },
          onReasoning: (text) => {
            reasoningRef.current += text;
            setReasoning(reasoningRef.current);
          },
          onPartial: (partial) => {
            if (partial.kind === "todo-context") {
              const record = partial.data as Record<string, unknown> | null;
              if (record && typeof record.todoCount === "number")
                setPartialContext({
                  todoCount: record.todoCount,
                  groupCount: typeof record.groupCount === "number" ? record.groupCount : 0,
                });
            }
            if (partial.kind === "todo-draft") {
              const preview = partialTodoPreview(partial.data);
              if (preview.operations.length) setPartialPreview(preview);
            }
          },
          onResult: (data) => {
            streamedResult = data;
          },
          onError: (nextError) => {
            streamError = nextError;
          },
          onEnd: (status) => updateLocalRun(runId!, { status: status as never }),
        });
        if (controller.signal.aborted) return;
        if (streamedResult === undefined && outcome.result !== undefined)
          streamedResult = outcome.result;
        if (streamedResult === undefined && outcome.ended === "completed") {
          const snapshot = await getAiRun(runId).catch(() => null);
          if (snapshot?.result !== undefined) streamedResult = snapshot.result;
        }
        if (streamedResult !== undefined) result = streamedResult as DraftResponse;
        else if (outcome.ended === "cancelled") {
          setGenFailed(true);
          setError("The AI run was cancelled. Your existing todos are unchanged.");
          updateLocalRun(runId, { status: "cancelled" });
          publishHistory("cancelled");
          return;
        } else {
          const failure = streamError as {
            code: string;
            message: string;
            retryAfter?: number;
          } | null;
          if (failure) throw new ApiError(failure.message, 502, failure.code, failure.retryAfter);
          if (!outcome.detached) {
            throw new ApiError(
              "The AI run ended before producing a draft.",
              502,
              "AI_PROVIDER_ERROR",
            );
          }
        }
      }
      if (!result) return;
      if (controller.signal.aborted) return;
      const proposed: DraftResponse = panel
        ? {
            ...result,
            operations: result.operations.map((op) =>
              op.type === "create"
                ? {
                    ...op,
                    data: { ...op.data, status: "todo" as TaskDraft["status"] },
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
      if (runId) updateLocalRun(runId, { status: "completed" });
      publishHistory("completed", { draft: proposed });
      void loadTodoReference();
    } catch (cause) {
      if (controller.signal.aborted) return;
      setGenFailed(true);
      if (runId) updateLocalRun(runId, { status: "failed" });
      const wait =
        cause instanceof ApiError && cause.retryAfterSeconds
          ? ` Try again in ${Math.max(1, Math.ceil(cause.retryAfterSeconds))}s.`
          : "";
      const message =
        cause instanceof Error
          ? `${cause.message}${wait}`
          : "Could not prepare todos. Your existing todos are unchanged.";
      setError(message);
      publishHistory("failed", {
        error: cause instanceof Error ? cause.message : message,
      });
    } finally {
      overrides?.signal?.removeEventListener("abort", onHostAbort);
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

  async function apply() {
    if (!draft) return;
    const picked = draft.operations.filter((_, i) => selected.includes(i));
    setBusy(true);
    setApplying(true);
    setError("");
    try {
      await api("/api/todos/apply", {
        method: "POST",
        body: JSON.stringify({ idempotencyKey: token.current, operations: picked }),
      });
      await invalidateTodos();
      const appliedLabels = picked.map((op) => operationLabel(op));
      publishHistory("completed", {
        draft,
        applied: { count: picked.length, labels: appliedLabels },
      });
      onChanged?.();
      onApplied?.(picked.length, appliedLabels);
      reset();
      setSuccess("Your board reflects it now.");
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

  // ── Step 2: Review ledger ──
  if (showLedger && draft) {
    return (
      <ReviewLedger
        draft={draft}
        busy={busy}
        selected={selected}
        expanded={expanded}
        applying={applying}
        error={error}
        reasoning={reasoning}
        genFailed={genFailed}
        startedAt={startedAt}
        groups={groups}
        existingTodos={existingTodos}
        duplicateLookupTruncated={duplicateLookupTruncated}
        date={date}
        endDate={endDate}
        onSetSelected={(next) => {
          setSelected(next);
          token.current = crypto.randomUUID();
        }}
        onChange={changeOperation}
        onToggleExpanded={(index) =>
          setExpanded((current) => ({ ...current, [index]: !current[index] }))
        }
        onBack={() => {
          setReviewing(false);
          setError("");
        }}
        onDiscard={reset}
        onApply={() => void apply()}
      />
    );
  }

  // ── Panel view: output only ──
  if (panel) {
    const answer = (chosen: { ids: string[] }) => {
      const picked = dateRangeForChoice(chosen.ids[0]);
      if (picked) selectDateRange(picked);
      const nextDate = picked ? calendarDateToIso(picked.start) : date;
      const nextEnd = picked ? calendarDateToIso(picked.end ?? picked.start) : endDate || nextDate;
      if (!nextDate) {
        const today = istTodayIso();
        setWindow({ date: today, endDate: today });
        void generate({ date: today, endDate: today });
        return;
      }
      void generate({ date: nextDate, endDate: nextEnd });
    };

    return (
      <PanelView
        busy={busy}
        error={error}
        success={success}
        reasoning={reasoning}
        genFailed={genFailed}
        stages={stages}
        startedAt={startedAt}
        draft={draft}
        partialPreview={partialPreview}
        partialContext={partialContext}
        answering={clarifyingAnswer}
        onAnswer={answer}
        onSkip={() => {
          const today = istTodayIso();
          setWindow({ date: today, endDate: today });
          void generate({ date: today, endDate: today });
        }}
        onRetry={() => void generate()}
        onCancel={cancelActiveRun}
      />
    );
  }

  // ── Step 1: Compose step ──
  // The dialog's actions are the large pair; the compact card keeps the small ones.
  const actionSize = page ? "lg" : "sm";
  const answer = (chosen: { ids: string[] }) => {
    const picked = dateRangeForChoice(chosen.ids[0]);
    if (picked) selectDateRange(picked);
    const nextDate = picked ? calendarDateToIso(picked.start) : date;
    const nextEnd = picked ? calendarDateToIso(picked.end ?? picked.start) : endDate || nextDate;
    if (!nextDate) {
      const today = istTodayIso();
      setWindow({ date: today, endDate: today });
      void generate({ date: today, endDate: today });
      return;
    }
    void generate({ date: nextDate, endDate: nextEnd });
  };

  return (
    <section
      className={cn(
        "flex flex-col gap-4",
        !slim && "rounded-2xl bg-card p-4 shadow-[inset_0_0_0_1px_var(--border)]",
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
            Choose dates and say what you want to plan. You review every proposed todo before
            anything is saved.
          </p>
        </div>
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
        <form
          className={cn("flex flex-col", !page && "gap-4")}
          onSubmit={(e) => {
            e.preventDefault();
            void generate();
          }}
        >
          <div className={cn("flex flex-col", page ? "gap-6 pb-1" : "gap-4")}>
            {/* The dialog leads with the one promise the step makes */}
            {page && (
              <div className="flex items-center gap-3 rounded-(--radius-panel) bg-primary/[0.07] p-3.5">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary"
                  aria-hidden="true"
                >
                  <PlainIcon name="flash" size={20} />
                </span>
                <div className="min-w-0">
                  <p className="text-[15px] font-medium leading-snug text-foreground">
                    Turn ideas <span className="font-semibold">into a plan</span>
                  </p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-muted-foreground">
                    Pick a planning window, describe the week, and review your plan before saving.
                  </p>
                </div>
              </div>
            )}

            {/* Prompt. The clip keeps the counter's tall digit strips out of the dialog's scroll range. */}
            <div className="-m-1 overflow-clip p-1">
              <Textarea
                id="ai-todo-prompt"
                label="What would you like to plan?"
                required
                maxLength={MAX_TODO_PROMPT_CHARS}
                minRows={3}
                maxRows={10}
                showCount
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Create revision todos for my weaker subjects, or reschedule unfinished work…"
                disabled={busy}
              />
            </div>

            {draft?.needsDates && (
              <ClarifyingCard
                question={draft.question}
                detail="Pick a range and the draft is prepared again with it."
                otherLabel="Choose a range above"
                answer={clarifyingAnswer}
                onAnswer={answer}
                onSkip={() => {
                  const today = istTodayIso();
                  setWindow({ date: today, endDate: today });
                  void generate({ date: today, endDate: today });
                }}
              />
            )}

            {/* Quick start — the window picker and the template chips share
                one row, so neither sits alone on a full-width line. */}
            {slim ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <TemplateCards
                  busy={busy}
                  prompt={prompt}
                  onPick={(template) => {
                    if (template.label === "Next 7 days") {
                      const today = istTodayIso();
                      selectDateRange({
                        start: isoToCalendarDate(today)!,
                        end: isoToCalendarDate(addIsoDays(today, 6))!,
                      });
                    } else if (!date) {
                      setWindow({ date: istTodayIso(), endDate: endDate || istTodayIso() });
                    }
                    setPrompt(template.prompt);
                  }}
                />
                <div className="ml-auto flex items-center gap-1.5">
                  <PlainIcon name="calendar" size={14} className="shrink-0 text-primary" />
                  <span id="ai-todo-dates-label" className={fieldLabel}>
                    Schedule
                  </span>
                  <DateRangePicker
                    aria-labelledby="ai-todo-dates-label"
                    value={selectedRange}
                    onValueChange={selectDateRange}
                    presets={PLANNING_DATE_PRESETS}
                    locales="en-IN"
                    placeholder="Pick dates"
                    disabled={busy}
                    portal
                    className="max-w-full"
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-1.5">
                  <PlainIcon name="calendar" size={14} className="text-primary" />
                  <span id="ai-todo-dates-label" className={fieldLabel}>
                    Planning window
                  </span>
                </div>
                <DateRangePicker
                  aria-labelledby="ai-todo-dates-label"
                  value={selectedRange}
                  onValueChange={selectDateRange}
                  presets={PLANNING_DATE_PRESETS}
                  locales="en-IN"
                  placeholder="Pick a window, or let the AI ask"
                  disabled={busy}
                  portal
                  className="max-w-full"
                />
              </div>
            )}

            <ReasoningNote
              reasoning={reasoning}
              busy={busy}
              genFailed={genFailed}
              startedAt={startedAt}
            />

            <GenerationStatus
              busy={busy}
              genFailed={genFailed}
              error={error}
              stages={stages}
              title={draft ? "Revising the draft" : "Preparing a draft"}
              onRetry={() => void generate()}
              onCancel={cancelActiveRun}
            />

            {busy && partialPreview ? (
              <div className="rounded-xl bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-foreground shadow-[inset_0_0_0_1px_var(--border)]">
                <p className="font-medium">
                  Drafting proposals ({partialPreview.operations.length})
                </p>
                <ul className="mt-1 flex list-disc flex-col gap-1 pl-4 text-muted-foreground">
                  {partialPreview.operations.slice(0, 4).map((op, index) => (
                    <li key={`${op.title}-${index}`}>{op.title || op.type}</li>
                  ))}
                </ul>
                <p className="mt-1.5 text-muted-foreground">
                  Review and Apply unlock after the draft is validated.
                </p>
              </div>
            ) : null}

            {error && !genFailed && (
              <StatusCard tone="error" title="Could not prepare todos" description={error} />
            )}
            {success && <StatusCard tone="success" title="Changes applied" description={success} />}
          </div>

          {/* Pinned footer — pushed to the bottom via mt-auto */}
          <div
            className={cn(
              "flex shrink-0 flex-col gap-2.5 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between",
              page && "mt-4 sm:gap-6 sm:pt-4",
            )}
          >
            <div className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
              <PlainIcon name="info" size={16} className="mt-0.5 shrink-0" />
              <span>
                Uses your mock performance, study plan, and active tasks.{" "}
                {page && <br className="hidden sm:block" />}
                Nothing is saved until you approve.
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {draft && !draft.needsDates && (
                <Button
                  type="button"
                  variant="outline"
                  size={actionSize}
                  disabled={busy}
                  onClick={() => setReviewing(true)}
                >
                  Review draft ({draft.operations.length})
                </Button>
              )}
              <Button
                type="submit"
                size={actionSize}
                disabled={busy || !prompt.trim()}
                icon={<PlainIcon name="sparkles" size={page ? 16 : 14} />}
                trailingIcon={page ? <PlainIcon name="arrowRight" size={16} /> : undefined}
              >
                {busy ? "Working…" : draft && !draft.needsDates ? "Regenerate" : "Prepare draft"}
              </Button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
