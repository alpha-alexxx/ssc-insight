import "server-only";
import { embedMany } from "ai";
import { resolveAiConfig } from "@/features/ai/resolve";
import { getAiCredential } from "@/features/ai/credentials";
import { createSdkEmbeddingModel } from "@/features/ai/sdk/model";
import { aiLimits } from "@/features/ai/server";
import { reserveAiUsage, releaseSafely, settleSafely } from "@/features/ai/usage";
import { envTrimmed } from "@/platform/env-core";
import { serverEnv } from "@/platform/env";

export type EmbeddingStatus = {
  configured: boolean;
  model: string | null;
  source: "user" | "env" | null;
};

/** Resolve the optional embedding model from the user's credential or env.
 * Missing config is a supported state: RAG falls back to lexical search. */
export async function resolveEmbeddingStatus(userId: string): Promise<EmbeddingStatus> {
  const resolved = await resolveAiConfig(userId).catch(() => null);
  if (!resolved) return { configured: false, model: null, source: null };
  const credential = await getAiCredential(userId).catch(() => null);
  const personalModel =
    credential && credential !== "invalid" ? credential.embeddingModel?.trim() : "";
  const envModel = envTrimmed(serverEnv(), "AI_EMBEDDING_MODEL");
  const model = personalModel || envModel || "";
  if (!model) return { configured: false, model: null, source: null };
  return { configured: true, model, source: personalModel ? "user" : "env" };
}

export async function embedTexts(userId: string, values: string[]): Promise<number[][] | null> {
  if (!values.length) return [];
  const status = await resolveEmbeddingStatus(userId);
  if (!status.configured || !status.model) return null;
  const resolved = await resolveAiConfig(userId).catch(() => null);
  if (!resolved) return null;
  const estimatedTokens = Math.ceil(values.join("\n").length / 4);
  let reservation: Awaited<ReturnType<typeof reserveAiUsage>> | null = null;
  try {
    reservation = await reserveAiUsage(userId, {
      feature: "embedding",
      model: status.model,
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
      model: createSdkEmbeddingModel(resolved.config, status.model),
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
