"use client";

import { Plan } from "@/components/ui/plan";
import { ThinkingTrace } from "@/features/ai/client/thinking-trace";
import { stagePlanFor, type ToolStageKind } from "@/features/ai/tool-stages";

function reasoningSteps(text: string) {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter(Boolean)
    .map((label) => ({ label }));
}

/** The saved reasoning + stage checkpoints of a reopened tool run, collapsed so the result leads. */
export function SavedToolProcess({
  kind,
  reasoning,
  stages,
  status,
  error,
}: {
  kind: ToolStageKind;
  reasoning?: string;
  stages?: string[];
  status: "completed" | "failed" | "cancelled";
  error?: string;
}) {
  const hasReasoning = Boolean(reasoning?.trim());
  const hasStages = Boolean(stages?.length);
  if (!hasReasoning && !hasStages) return null;
  const tasks = hasStages
    ? stagePlanFor(kind, stages ?? [], {
        busy: false,
        failed: status === "failed",
        error: error || "The run did not finish.",
      })
    : null;
  return (
    <div data-saved-process="" className="flex min-w-0 flex-col gap-2">
      {hasReasoning ? (
        <ThinkingTrace
          variant="reasoning"
          status={status === "failed" ? "error" : "done"}
          defaultOpen={false}
          steps={reasoningSteps(reasoning ?? "")}
          className="text-xs [&_svg]:size-3.5"
        />
      ) : null}
      {tasks ? <Plan title="Run steps" tasks={tasks} defaultOpen={false} /> : null}
    </div>
  );
}
