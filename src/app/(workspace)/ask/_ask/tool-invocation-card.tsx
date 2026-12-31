"use client";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import type { ChatToolCall } from "@/features/ai/client-types";

const LABELS: Record<string, string> = {
  getTrackerSummary: "Tracker summary",
  getSubjectPerformance: "Subject performance",
  getRecentFullMocks: "Recent full mocks",
  calculateForecast: "Next-mock forecast",
  summarizeWeakAreas: "Weak-area summary",
  proposeTodoReview: "Suggested to-dos",
  findStudyPlanTasks: "Study plan search",
};

export type ReviewableTodoSuggestion = {
  title: string;
  notes: string;
  priority: "low" | "normal" | "high";
};

export function extractTodoReviewSuggestions(output: unknown): ReviewableTodoSuggestion[] {
  if (!output || typeof output !== "object" || Array.isArray(output)) return [];
  const record = output as Record<string, unknown>;
  if (record.kind !== "todo-review-proposal" || !Array.isArray(record.suggestions)) return [];
  const suggestions: ReviewableTodoSuggestion[] = [];
  for (const item of record.suggestions) {
    if (!item || typeof item !== "object" || Array.isArray(item)) continue;
    const candidate = item as Record<string, unknown>;
    if (typeof candidate.title !== "string" || !candidate.title.trim()) continue;
    const priority =
      candidate.priority === "low" ||
      candidate.priority === "high" ||
      candidate.priority === "normal"
        ? candidate.priority
        : "normal";
    suggestions.push({
      title: candidate.title.trim().slice(0, 200),
      notes: typeof candidate.notes === "string" ? candidate.notes.trim().slice(0, 500) : "",
      priority,
    });
  }
  return suggestions;
}

function pretty(value: unknown): string {
  try {
    const text = JSON.stringify(value, null, 2);
    if (!text) return "";
    return text.length > 2400 ? `${text.slice(0, 2400)}…` : text;
  } catch {
    return "";
  }
}

function statusLabel(status: ChatToolCall["status"]) {
  return status === "running" ? "Running" : status === "error" ? "Failed" : "Done";
}

/** One unboxed read-only tool invocation row with expandable details. */
export function ToolInvocationCard({
  call,
  live,
  onReviewTodos,
}: {
  call: ChatToolCall;
  live: boolean;
  onReviewTodos?: (suggestions: ReviewableTodoSuggestion[]) => void;
}) {
  const label = LABELS[call.name] ?? call.name;
  const suggestions = call.status === "done" ? extractTodoReviewSuggestions(call.output) : [];
  const details = [
    call.input !== undefined ? `Input\n${pretty(call.input)}` : "",
    call.output !== undefined ? `Output\n${pretty(call.output)}` : "",
  ]
    .filter(Boolean)
    .join("\n\n");
  return (
    <section
      aria-label={`Tool: ${label}`}
      data-tool-call={call.name}
      className="rounded-xl bg-muted/40 px-3 py-2.5 text-xs leading-relaxed text-foreground shadow-[inset_0_0_0_1px_var(--border)]"
    >
      <div className="flex items-center gap-2">
        <Icon name="listChecks" size={14} className="shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 font-medium">{label}</span>
        <span
          className={
            call.status === "error"
              ? "text-warning"
              : call.status === "running"
                ? "text-muted-foreground"
                : "text-success"
          }
        >
          {statusLabel(call.status)}
        </span>
      </div>
      {call.status === "error" && call.message ? (
        <p role="alert" className="mt-1.5 text-xs leading-relaxed text-warning">
          {call.message}
        </p>
      ) : null}
      {suggestions.length && onReviewTodos ? (
        <div className="mt-2 flex flex-col gap-1.5">
          <ul className="flex flex-col gap-1 pl-4 text-xs text-muted-foreground list-disc">
            {suggestions.map((suggestion) => (
              <li key={suggestion.title}>{suggestion.title}</li>
            ))}
          </ul>
          <div>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={live}
              onClick={() => onReviewTodos(suggestions)}
            >
              Review in Plan Todo
            </Button>
          </div>
        </div>
      ) : null}
      {details ? (
        <details className="mt-1.5">
          <summary className="cursor-pointer text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/40">
            Details
          </summary>
          <pre className="mt-1.5 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-muted-foreground">
            {details}
          </pre>
        </details>
      ) : null}
    </section>
  );
}
