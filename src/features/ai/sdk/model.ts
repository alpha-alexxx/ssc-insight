import { createAnthropic } from "@ai-sdk/anthropic";
import { createOpenAI } from "@ai-sdk/openai";
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { EmbeddingModel, LanguageModel } from "ai";
import type { AiConfig } from "@/features/ai/config-core";
import {
  ANTHROPIC_VERSION,
  authModeFor,
  generationPathFor,
  joinProviderUrl,
  modelsPathFor,
} from "@/features/ai/protocols";

export function normaliseSdkConfig(config: AiConfig): AiConfig {
  const legacy = config as Partial<AiConfig>;
  const protocol = legacy.protocol ?? "openai-chat";
  return {
    ...config,
    provider: legacy.provider ?? "custom",
    protocol,
    authMode: legacy.authMode ?? authModeFor(protocol, legacy.provider),
    generationPath: legacy.generationPath ?? generationPathFor(protocol),
    modelsPath: legacy.modelsPath === undefined ? modelsPathFor(protocol) : legacy.modelsPath,
    allowHttp: legacy.allowHttp ?? false,
    allowPrivate: legacy.allowPrivate ?? false,
    thinking: legacy.thinking ?? "default",
    firstTokenTimeoutMs: legacy.firstTokenTimeoutMs ?? config.timeoutMs,
  };
}

function authHeaders(config: AiConfig): Record<string, string> {
  if (config.authMode === "bearer") return { Authorization: `Bearer ${config.apiKey}` };
  if (config.authMode === "anthropic-key")
    return { "x-api-key": config.apiKey, "anthropic-version": ANTHROPIC_VERSION };
  return {};
}

function stripAuthHeaders(headers: Headers) {
  headers.delete("authorization");
  headers.delete("x-api-key");
  headers.delete("anthropic-version");
}

/** Fetch wrapper that pins every SDK request to our configured generation URL,
 * enforces redirect:"error", and normalizes auth headers to the user's chosen
 * mode. It never logs URLs or credentials. */
export function sdkFetch(
  config: AiConfig,
  fetchImpl: typeof fetch,
  target: "generation" | "embedding" = "generation",
): typeof fetch {
  const targetUrl =
    target === "embedding"
      ? joinProviderUrl(config.baseUrl, "embeddings")
      : joinProviderUrl(config.baseUrl, config.generationPath);
  return async (input, init) => {
    const headers = new Headers(init?.headers);
    stripAuthHeaders(headers);
    for (const [key, value] of Object.entries(authHeaders(config))) headers.set(key, value);
    if (!headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    const nextInit: RequestInit = {
      ...init,
      headers,
      redirect: "error",
    };
    return fetchImpl(targetUrl, nextInit);
  };
}

function effectiveApiKey(config: AiConfig): string {
  // Providers sometimes reject an empty key before our fetch wrapper runs; for
  // authMode=none the wrapper strips this placeholder before any network call.
  return config.authMode === "none" ? "unused" : config.apiKey || "unused";
}

export function createSdkModel(
  configInput: AiConfig,
  fetchImpl: typeof fetch = fetch,
): LanguageModel {
  const config = normaliseSdkConfig(configInput);
  const fetcher = sdkFetch(config, fetchImpl);
  const apiKey = effectiveApiKey(config);
  const baseURL = config.baseUrl;
  const headers = authHeaders(config);
  const name = /^[a-z0-9_-]+$/i.test(config.provider) ? config.provider : "ssc";

  switch (config.protocol) {
    case "openai-responses": {
      if (config.provider === "openai") {
        return createOpenAI({ apiKey, baseURL, headers, fetch: fetcher, name: "openai" }).responses(
          config.model,
        );
      }
      // Compatible gateways serving the Responses API are routed through the
      // OpenAI provider with a custom fetch URL; request shape remains standard.
      return createOpenAI({ apiKey, baseURL, headers, fetch: fetcher, name }).responses(
        config.model,
      );
    }
    case "openai-completions": {
      const provider = createOpenAICompatible({
        name,
        baseURL,
        apiKey,
        headers,
        includeUsage: true,
        fetch: fetcher,
      });
      return provider.completionModel(config.model);
    }
    case "anthropic-messages": {
      const provider = createAnthropic({
        apiKey:
          config.authMode === "anthropic-key" || config.authMode === "none" ? apiKey : undefined,
        authToken: config.authMode === "bearer" ? apiKey : undefined,
        baseURL,
        headers,
        fetch: fetcher,
        name,
      });
      return provider.messages(config.model);
    }
    case "openai-chat":
    default: {
      const provider = createOpenAICompatible({
        name,
        baseURL,
        apiKey,
        headers,
        includeUsage: true,
        fetch: fetcher,
      });
      return provider.chatModel(config.model);
    }
  }
}

export function createSdkEmbeddingModel(
  configInput: AiConfig,
  embeddingModel: string,
  fetchImpl: typeof fetch = fetch,
): EmbeddingModel {
  const config = normaliseSdkConfig(configInput);
  const baseURL = config.baseUrl;
  const apiKey = effectiveApiKey(config);
  const headers = authHeaders(config);
  const fetcher = sdkFetch(config, fetchImpl, "embedding");
  if (config.protocol === "openai-responses" || config.provider === "openai") {
    return createOpenAI({ apiKey, baseURL, headers, fetch: fetcher, name: "openai" }).embedding(
      embeddingModel,
    );
  }
  const provider = createOpenAICompatible({
    name: /^[a-z0-9_-]+$/i.test(config.provider) ? config.provider : "ssc",
    baseURL,
    apiKey,
    headers,
    includeUsage: true,
    fetch: fetcher,
  });
  return provider.embeddingModel(embeddingModel);
}

/** Whether the optional SDK transport is enabled for createAiProvider. */
export function sdkEnabled(env: Record<string, string | undefined> = process.env): boolean {
  return env.AI_SDK_TRANSPORT?.trim().toLowerCase() === "sdk";
}
