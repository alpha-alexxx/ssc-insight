import "server-only";
import { embedMany } from "ai";
import { createSdkEmbeddingModel } from "@/features/ai/sdk/model";
import { aiLimits } from "@/features/ai/server";
import { reserveAiUsage, releaseSafely, settleSafely } from "@/features/ai/usage";
import { resolveEmbedding, type EmbeddingStatus } from "@/features/ai/embedding-resolve";

export type { EmbeddingStatus } from "@/features/ai/embedding-resolve";

/** Resolve the optional embedding provider/model. Missing config is a
 * supported state: RAG falls back to deterministic lexical search. */
export async function resolveEmbeddingStatus(userId: string): Promise<EmbeddingStatus> {
  return (await resolveEmbedding(userId)).status;
}

export async function embedTexts(userId: string, values: string[]): Promise<number[][] | null> {
  if (!values.length) return [];
  const resolved = await resolveEmbedding(userId);
  if (!resolved.config || !resolved.model) return null;
  const estimatedTokens = Math.ceil(values.join("\n").length / 4);
  let reservation: Awaited<ReturnType<typeof reserveAiUsage>> | null = null;
  try {
    reservation = await reserveAiUsage(userId, {
      feature: "embedding",
      model: resolved.model,
      provider: resolved.config.provider,
      protocol: resolved.config.protocol,
      limits: aiLimits(resolved.config),
      reservedTokens: estimatedTokens,
    });
  } catch {
    // Quota/rate constraints fall back to lexical search rather than blocking chat.
    return null;
  }
  try {
    const result = await embedMany({
      model: createSdkEmbeddingModel(resolved.config, resolved.model),
      values,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(30_000),
    });
    await settleSafely({
      id: reservation.id,
      userId,
      status: "success",
      inputTokens: result.usage.tokens,
      outputTokens: 0,
      tokensCharged: result.usage.tokens,
      providerCalls: 1,
    });
    return result.embeddings;
  } catch (error) {
    await releaseSafely(reservation.id, userId, "AI_EMBEDDING_FAILED");
    throw error;
  }
}
