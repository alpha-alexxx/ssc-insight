/**
 * Shared, client-safe stage checkpoints for the /ask tool runs.
 *
 * The server emits a `stage` NDJSON event when a real pipeline checkpoint is
 * reached; the client renders the ordered list from these definitions and marks
 * everything before the latest checkpoint done. No timer and no model prose
 * drives this list — it is only the work the route actually reports doing.
 */

export type ToolStageKind = "analyse" | "todos" | "mock";

export type ToolStageDefinition = {
  id: string;
  label: string;
};

export const TOOL_STAGES: Record<ToolStageKind, readonly ToolStageDefinition[]> = {
  analyse: [
    { id: "read", label: "Reading your selected mocks" },
    { id: "measure", label: "Measuring forecast and weak areas" },
    { id: "explain", label: "Writing the explanation" },
    { id: "check", label: "Checking weak areas and suggested to-dos" },
    { id: "ready", label: "Preparing your report" },
  ],
  todos: [
    { id: "read", label: "Reading your request and current tasks" },
    { id: "draft", label: "Drafting proposed changes" },
    { id: "check", label: "Checking dates, groups and conflicts" },
    { id: "ready", label: "Preparing the review" },
  ],
  mock: [
    { id: "read", label: "Reading the scorecard" },
    { id: "match", label: "Matching subjects and marks" },
    { id: "check", label: "Checking totals, pattern and missing fields" },
    { id: "ready", label: "Preparing the editable draft" },
  ],
};

export type ToolStageStatus = "pending" | "running" | "done" | "failed";

export type ToolStageView = {
  id: string;
  label: string;
  status: ToolStageStatus;
  detail?: string;
};

export function toolStage(kind: ToolStageKind, id: string): ToolStageDefinition {
  const stage = TOOL_STAGES[kind].find((candidate) => candidate.id === id);
  if (!stage) throw new Error(`Unknown ${kind} stage: ${id}`);
  return stage;
}

/** Build the wire-safe checkpoint event for one real server stage. */
export function toolStageEvent(kind: ToolStageKind, id: string) {
  const stage = toolStage(kind, id);
  return { type: "stage" as const, id: stage.id, label: stage.label };
}

/**
 * Derive the visible checklist from the checkpoints the server has reported.
 * Before the first private stage arrives, the first stage is the only active
 * row; a failure marks the active row failed and keeps the server's safe detail.
 */
export function stagePlanFor(
  kind: ToolStageKind,
  reached: readonly string[],
  state: { busy: boolean; failed: boolean; error?: string },
): ToolStageView[] {
  const stages = TOOL_STAGES[kind];
  const knownIds = new Set(stages.map((stage) => stage.id));
  const reachedKnown = new Set(reached.filter((id) => knownIds.has(id)));
  let activeIndex = -1;
  stages.forEach((stage, index) => {
    if (reachedKnown.has(stage.id)) activeIndex = index;
  });
  if (activeIndex < 0) activeIndex = 0;
  return stages.map((stage, index) => {
    let status: ToolStageStatus = "pending";
    if (index < activeIndex) status = "done";
    else if (index === activeIndex) {
      if (state.failed) status = "failed";
      else if (state.busy) status = "running";
      else if (reachedKnown.has(stage.id)) status = "done";
    }
    return {
      ...stage,
      status,
      detail: index === activeIndex && state.failed ? state.error : undefined,
    };
  });
}
