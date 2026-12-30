import { settleSafely } from "@/features/ai/usage";
import { failRun } from "@/features/ai/run-repository";

/** Last-resort cleanup if a provider step crashes outside its own catch.
 * Idempotent: only a still-active run is failed, and usage settlement is
 * guarded by the pending status in `settleAiUsage`. */
export async function finalizeFailedRunStep(input: {
  runId: string;
  userId: string;
  usageId: string;
  reservedTokens: number;
  code: string;
  message: string;
}) {
  "use step";

  await failRun(input.runId, input.userId, input.code, input.message).catch(() => false);
  await settleSafely({
    id: input.usageId,
    userId: input.userId,
    status: "error",
    inputTokens: 0,
    outputTokens: 0,
    tokensCharged: input.reservedTokens,
    providerCalls: 1,
    errorCode: input.code,
  });
  return true;
}

(finalizeFailedRunStep as typeof finalizeFailedRunStep & { maxRetries: number }).maxRetries = 0;
