import "server-only";
import { readAiEmbeddingConfig, type AiConfig } from "@/features/ai/config-core";
import { getAiCredential } from "@/features/ai/credentials";
import { resolveAiConfig } from "@/features/ai/resolve";
import { personalLimitsConfig } from "@/features/ai/resolve-core";
import { assertSafeBaseUrl } from "@/features/ai/ssrf";
import type { AiAuthMode } from "@/features/ai/protocols";
import { serverEnv } from "@/platform/env";

export type EmbeddingStatus = {
  configured: boolean;
  model: string | null;
  source: "user" | "env" | null;
  baseUrl: string | null;
  /** True when the embedding call reuses the user's chat provider endpoint. */
  inherited: boolean;
  reason: "missing-key" | "invalid-endpoint" | null;
};

export type ResolvedEmbedding = {
  status: EmbeddingStatus;
  config: AiConfig | null;
  model: string | null;
  source: "user" | "env" | null;
};

function isLocalBaseUrl(baseUrl: string): boolean {
  try {
    const url = new URL(baseUrl);
    return (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]" ||
      url.hostname === "::1"
    );
  } catch {
    return false;
  }
}

function embeddingConfig(input: {
  provider: string;
  authMode: AiAuthMode;
  baseUrl: string;
  apiKey: string;
  model: string;
  allowHttp: boolean;
  allowPrivate: boolean;
  requests: number;
  tokens: number;
}): AiConfig {
  return {
    provider: input.provider,
    protocol: "openai-chat",
    authMode: input.authMode,
    baseUrl: input.baseUrl,
    generationPath: "embeddings",
    modelsPath: null,
    apiKey: input.apiKey,
    model: input.model,
    jsonMode: true,
    allowHttp: input.allowHttp,
    allowPrivate: input.allowPrivate,
    dailyRequestLimit: input.requests,
    dailyTokenLimit: input.tokens,
    timeoutMs: 30_000,
    firstTokenTimeoutMs: 30_000,
    thinking: "default",
    visionEnabled: false,
  };
}

function unconfigured(reason: EmbeddingStatus["reason"] = null): ResolvedEmbedding {
  return {
    status: {
      configured: false,
      model: null,
      source: null,
      baseUrl: null,
      inherited: false,
      reason,
    },
    config: null,
    model: null,
    source: null,
  };
}

/**
 * Resolves the embedding configuration used by owner-scoped RAG.
 *
 * Precedence:
 * 1. The user's own embedding override (`AiCredential.embeddingModel`). A
 *    separate `embeddingBaseUrl` uses the separately encrypted
 *    `embeddingApiKey`; the chat key is never sent to a different host. With
 *    no separate base URL, the user's chat endpoint and key are inherited.
 * 2. The deployment embedding config (`AI_EMBEDDING_MODEL`,
 *    `AI_EMBEDDING_BASE_URL`, `AI_EMBEDDING_API_KEY`, `AI_EMBEDDING_AUTH_MODE`).
 * 3. Unconfigured — RAG falls back to deterministic lexical search.
 */
export async function resolveEmbedding(userId: string): Promise<ResolvedEmbedding> {
  const env = serverEnv();
  const embeddingEnv = readAiEmbeddingConfig(env);
  const [resolvedChat, credential] = await Promise.all([
    resolveAiConfig(userId).catch(() => null),
    getAiCredential(userId).catch(() => null),
  ]);

  if (credential && credential !== "invalid") {
    const userModel = credential.embeddingModel?.trim() ?? "";
    if (userModel) {
      const separateBase = credential.embeddingBaseUrl?.trim() ?? "";
      if (separateBase) {
        // Re-derive local permissions at use time so a stored flag can never
        // bypass DNS SSRF checks for a non-local host.
        const localBase = isLocalBaseUrl(separateBase);
        const allowPrivate = localBase && credential.embeddingAllowPrivate;
        const allowHttp = localBase && credential.embeddingAllowHttp;
        const baseUrl = await assertSafeBaseUrl(separateBase, {
          allowHttp,
          allowPrivate,
        }).catch(() => null);
        if (!baseUrl) return unconfigured("invalid-endpoint");
        const apiKey = credential.embeddingApiKey?.trim() ?? "";
        const local = isLocalBaseUrl(baseUrl);
        let authMode: AiAuthMode;
        if (apiKey) authMode = "bearer";
        else if (local || credential.embeddingAllowPrivate) authMode = "none";
        else return unconfigured("missing-key");
        const personalLimits = personalLimitsConfig();
        const requests = resolvedChat?.config.dailyRequestLimit ?? personalLimits.dailyRequestLimit;
        const tokens = resolvedChat?.config.dailyTokenLimit ?? personalLimits.dailyTokenLimit;
        return {
          status: {
            configured: true,
            model: userModel,
            source: "user",
            baseUrl,
            inherited: false,
            reason: null,
          },
          config: embeddingConfig({
            provider: "user-embedding",
            authMode,
            baseUrl,
            apiKey,
            model: userModel,
            allowHttp,
            allowPrivate,
            requests,
            tokens,
          }),
          model: userModel,
          source: "user",
        };
      }
      if (resolvedChat) {
        const config: AiConfig = { ...resolvedChat.config, model: userModel };
        return {
          status: {
            configured: true,
            model: userModel,
            source: "user",
            baseUrl: resolvedChat.config.baseUrl,
            inherited: true,
            reason: null,
          },
          config,
          model: userModel,
          source: "user",
        };
      }
    }
  }

  if (embeddingEnv) {
    return {
      status: {
        configured: true,
        model: embeddingEnv.model,
        source: "env",
        baseUrl: embeddingEnv.baseUrl,
        inherited: false,
        reason: null,
      },
      config: embeddingConfig({
        provider: embeddingEnv.provider,
        authMode: embeddingEnv.authMode,
        baseUrl: embeddingEnv.baseUrl,
        apiKey: embeddingEnv.apiKey,
        model: embeddingEnv.model,
        allowHttp: embeddingEnv.allowHttp,
        allowPrivate: embeddingEnv.allowPrivate,
        requests: embeddingEnv.dailyRequestLimit,
        tokens: embeddingEnv.dailyTokenLimit,
      }),
      model: embeddingEnv.model,
      source: "env",
    };
  }

  // No embedding model anywhere is a supported lexical-only state.
  return unconfigured(null);
}
