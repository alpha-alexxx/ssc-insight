"use client";

import {
  LogMockFlow,
  type LogMockPayload,
  type MockToolRun,
} from "@/components/shared/ai/log-mock-flow";
import {
  TodoAiComposer,
  type TodoToolRun,
  type TodoWindow,
} from "@/components/shared/tasks/ai-composer";
import type { AiCredentialSummary } from "@/lib/ai/client-types";
import type { TaskSuggestion } from "@/lib/ai/task-suggestion";

/* ─────────────────────────────────────────────────────────
 * THE TWO TOOL PANELS ON /ask
 *
 * They host the shared engines (shared/tasks/ai-composer.tsx and
 * shared/ai/log-mock-flow.tsx) as the OUTPUT of a mode, not as its
 * input. The composer above owns one field, one paperclip and one
 * send button for every mode; these adapters hand the engines the
 * run it submitted and take their reports back.
 *
 * Presentation only, and deliberately so:
 *   - neither engine owns a scroller, and neither does this file:
 *     the tool surface renders inside the transcript, which is the
 *     page's one scroll region;
 *   - closing a tool with unapplied work is the host's question to
 *     ask (an ApprovalCard above the composer), never the panel's;
 *   - nothing here writes, approves, or navigates. The engines keep
 *     their own server-confirmed apply and reviewed hand-off.
 * ───────────────────────────────────────────────────────── */

export type { MockToolRun, TodoToolRun, TodoWindow };

export function TodoToolPanel({
  configured,
  suggestion,
  run,
  range,
  onRangeChange,
  onAiConfigured,
  onBusyChange,
  onDirtyChange,
  onApplied,
}: {
  configured: boolean;
  /** A chat task suggestion seeds the normal editable review flow. */
  suggestion?: TaskSuggestion | null;
  /** The run the composer just submitted. */
  run?: TodoToolRun | null;
  /** The window the composer's pill is showing. */
  range?: TodoWindow;
  onRangeChange?: (window: TodoWindow) => void;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onBusyChange: (busy: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
  onApplied: (count: number, labels: string[]) => void;
}) {
  return (
    <div data-ask-tool="todos" className="@container min-w-0">
      <TodoAiComposer
        key={suggestion?.title ?? "todos"}
        variant="panel"
        compact={false}
        configured={configured}
        initialSuggestion={
          suggestion
            ? {
                title: suggestion.title,
                dueDate: suggestion.dueDate ?? undefined,
                priority: suggestion.priority,
                notes: suggestion.notes || undefined,
              }
            : undefined
        }
        run={run}
        range={range}
        onRangeChange={onRangeChange}
        onAiConfigured={onAiConfigured}
        onBusyChange={onBusyChange}
        onDirtyChange={onDirtyChange}
        onApplied={onApplied}
      />
    </div>
  );
}

export function MockToolPanel({
  configured,
  run,
  onAiConfigured,
  onBusyChange,
  onDirtyChange,
  onLogMock,
}: {
  configured: boolean;
  /** The run the composer just submitted: its text and its screenshots. */
  run?: MockToolRun | null;
  onAiConfigured?: (credential: AiCredentialSummary | null) => void;
  onBusyChange: (busy: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
  onLogMock: (draft: LogMockPayload) => void;
}) {
  return (
    <div data-ask-tool="mock" className="@container min-w-0">
      <LogMockFlow
        configured={configured}
        run={run}
        onAiConfigured={onAiConfigured}
        onBusyChange={onBusyChange}
        onDirtyChange={onDirtyChange}
        onLogMock={onLogMock}
      />
    </div>
  );
}
