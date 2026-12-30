import "server-only";
import { start } from "workflow/api";
import { runAiWorkflow } from "@/features/ai/workflows/ai-run";
import { attachWorkflowRun, createQueuedRun, failRun } from "@/features/ai/run-repository";
import { releaseSafely } from "@/features/ai/usage";
import { audit } from "@/platform/audit";
import type { AiRunFeature } from "@/features/ai/runs";
import type { AiRunWorkflowInput } from "@/features/ai/run-workflow-types";

export type LaunchAiRunInput = {
  userId: string;
  feature: AiRunFeature;
  request: unknown;
  usageId: string;
  reservedTokens: number;
  conversationKey?: string | null;
  assistantMessageKey?: string | null;
};

export type LaunchAiRunEnvelope = {
  kind: "run";
  runId: string;
  status: "queued";
  resumePath: string;
};

/** Create the owner-scoped run row and enqueue the durable workflow. A start
 * failure fails the row and releases the pending quota reservation. */
export async function launchAiRun(input: LaunchAiRunInput): Promise<LaunchAiRunEnvelope> {
  const row = await createQueuedRun(input.userId, {
    feature: input.feature,
    usageId: input.usageId,
    conversationKey: input.conversationKey,
    assistantMessageKey: input.assistantMessageKey,
  });
  const workflowInput: AiRunWorkflowInput = {
    runId: row.id,
    userId: input.userId,
    feature: input.feature,
    reservedTokens: input.reservedTokens,
    usageId: input.usageId,
    request: input.request,
  };
  try {
    const run = await start(runAiWorkflow, [workflowInput]);
    const attached = await attachWorkflowRun(row.id, input.userId, run.runId);
    if (!attached) {
      await run.cancel().catch(() => undefined);
      throw new Error("Could not attach the AI workflow run.");
    }
    audit("ai.run.start", input.userId, {
      sid: row.id,
      meta: { feature: input.feature },
    });
    return {
      kind: "run",
      runId: row.id,
      status: "queued",
      resumePath: `/api/ai/runs/${row.id}/stream`,
    };
  } catch (error) {
    await failRun(row.id, input.userId, "AI_START_FAILED", "Could not start the AI run.").catch(
      () => false,
    );
    await releaseSafely(input.usageId, input.userId, "AI_START_FAILED");
    throw error;
  }
}
