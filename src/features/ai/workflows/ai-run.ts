import { executeAiRunStep } from "./run-ai-step";
import { finalizeFailedRunStep } from "./finalize-run";
import type { AiRunWorkflowInput, AiRunWorkflowOutcome } from "@/features/ai/run-workflow-types";

/**
 * One durable workflow per background AI run. The provider work and stream
 * writes happen in the durable step; the workflow keeps the request alive
 * after the browser disconnects and can replay the step's stream from storage.
 */
export async function runAiWorkflow(input: AiRunWorkflowInput): Promise<AiRunWorkflowOutcome> {
  "use workflow";

  try {
    return await executeAiRunStep(input);
  } catch (error) {
    const message =
      error instanceof Error && error.message
        ? error.message.slice(0, 200)
        : "The AI run ended unexpectedly.";
    await finalizeFailedRunStep({
      runId: input.runId,
      userId: input.userId,
      usageId: input.usageId,
      reservedTokens: input.reservedTokens,
      code: "AI_PROVIDER_ERROR",
      message,
    });
    return { ok: false, code: "AI_PROVIDER_ERROR", message };
  }
}
