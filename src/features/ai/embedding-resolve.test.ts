import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AiConfig } from "@/features/ai/config-core";

const { serverEnv, getAiCredential, resolveAiConfig, assertSafeBaseUrl } = vi.hoisted(() => ({
  serverEnv: vi.fn(),
  getAiCredential: vi.fn(),
  resolveAiConfig: vi.fn(),
  assertSafeBaseUrl: vi.fn(),
}));

vi.mock("@/platform/env", () => ({ serverEnv }));
vi.mock("@/features/ai/credentials", () => ({ getAiCredential }));
vi.mock("@/features/ai/resolve", () => ({ resolveAiConfig }));
vi.mock("@/features/ai/ssrf", () => ({ assertSafeBaseUrl }));

import { resolveEmbedding } from "./embedding-resolve";

const chatConfig: AiConfig = {
  provider: "openai",
  protocol: "openai-responses",
  authMode: "bearer",
  baseUrl: "https://api.openai.com/v1",
  generationPath: "responses",
  modelsPath: "models",
  apiKey: "chat-key",
  model: "gpt-4o-mini",
  jsonMode: true,
  allowHttp: false,
  allowPrivate: false,
  dailyRequestLimit: 400,
  dailyTokenLimit: Infinity,
  timeoutMs: 120_000,
  firstTokenTimeoutMs: 120_000,
  thinking: "default",
  visionEnabled: false,
};

function credential(overrides: Record<string, unknown> = {}) {
  return {
    provider: "openai",
    protocol: "openai-responses",
    authMode: "bearer",
    baseUrl: "https://api.openai.com/v1",
    generationPath: null,
    modelsPath: null,
    apiKey: "chat-key",
    model: "gpt-4o-mini",
    jsonMode: true,
    allowHttp: false,
    allowPrivate: false,
    thinking: "default",
    historyTurns: null,
    visionEnabled: false,
    embeddingModel: null,
    embeddingBaseUrl: null,
    embeddingApiKey: null,
    embeddingAllowHttp: false,
    embeddingAllowPrivate: false,
    ...overrides,
  };
}

beforeEach(() => {
  serverEnv.mockReset();
  getAiCredential.mockReset();
  resolveAiConfig.mockReset();
  assertSafeBaseUrl.mockReset();
  serverEnv.mockReturnValue({});
  getAiCredential.mockResolvedValue(null);
  resolveAiConfig.mockResolvedValue({ source: "user", config: chatConfig });
  assertSafeBaseUrl.mockImplementation(async (value: string) => value.replace(/\/+$/, ""));
});

describe("resolveEmbedding precedence", () => {
  it("uses a user's separate embedding provider and never the chat key", async () => {
    getAiCredential.mockResolvedValue(
      credential({
        embeddingModel: "gemini-embedding-001",
        embeddingBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
        embeddingApiKey: "google-key",
      }),
    );
    const resolved = await resolveEmbedding("user-1");
    expect(resolved.status).toMatchObject({
      configured: true,
      model: "gemini-embedding-001",
      source: "user",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      inherited: false,
      reason: null,
    });
    expect(resolved.config).toMatchObject({
      provider: "user-embedding",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
      apiKey: "google-key",
      model: "gemini-embedding-001",
      authMode: "bearer",
    });
    expect(resolved.config?.apiKey).not.toBe("chat-key");
    expect(assertSafeBaseUrl).toHaveBeenCalledWith(
      "https://generativelanguage.googleapis.com/v1beta/openai/",
      { allowHttp: false, allowPrivate: false },
    );
  });

  it("refuses a separate remote embedding endpoint without its own key", async () => {
    getAiCredential.mockResolvedValue(
      credential({
        embeddingModel: "gemini-embedding-001",
        embeddingBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
        embeddingApiKey: null,
      }),
    );
    const resolved = await resolveEmbedding("user-1");
    expect(resolved.config).toBeNull();
    expect(resolved.status).toMatchObject({
      configured: false,
      model: null,
      source: null,
      reason: "missing-key",
    });
  });

  it("allows a keyless local embedding endpoint", async () => {
    getAiCredential.mockResolvedValue(
      credential({
        embeddingModel: "nomic-embed-text",
        embeddingBaseUrl: "http://localhost:11434/v1",
        embeddingApiKey: null,
        embeddingAllowHttp: true,
        embeddingAllowPrivate: true,
      }),
    );
    const resolved = await resolveEmbedding("user-1");
    expect(resolved.status).toMatchObject({
      configured: true,
      model: "nomic-embed-text",
      source: "user",
      inherited: false,
      reason: null,
    });
    expect(resolved.config).toMatchObject({
      authMode: "none",
      allowHttp: true,
      allowPrivate: true,
    });
  });

  it("inherits the user's chat endpoint and key when no separate embedding URL is set", async () => {
    getAiCredential.mockResolvedValue(credential({ embeddingModel: "text-embedding-3-small" }));
    const resolved = await resolveEmbedding("user-1");
    expect(resolved.status).toMatchObject({
      configured: true,
      model: "text-embedding-3-small",
      source: "user",
      baseUrl: "https://api.openai.com/v1",
      inherited: true,
    });
    expect(resolved.config).toMatchObject({
      provider: "openai",
      apiKey: "chat-key",
      model: "text-embedding-3-small",
    });
  });

  it("falls back to the deployment embedding provider with its own key, not the user's chat key", async () => {
    getAiCredential.mockResolvedValue(credential({ embeddingModel: null }));
    serverEnv.mockReturnValue({
      AI_EMBEDDING_MODEL: "gemini-embedding-001",
      AI_EMBEDDING_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai",
      AI_EMBEDDING_API_KEY: "env-google-key",
      AI_EMBEDDING_AUTH_MODE: "bearer",
    });
    const resolved = await resolveEmbedding("user-1");
    expect(resolved.status).toMatchObject({
      configured: true,
      model: "gemini-embedding-001",
      source: "env",
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    });
    expect(resolved.config).toMatchObject({
      provider: "env-embedding",
      apiKey: "env-google-key",
      model: "gemini-embedding-001",
    });
    expect(resolved.config?.apiKey).not.toBe("chat-key");
  });

  it("returns unconfigured when no embedding model is set anywhere", async () => {
    const resolved = await resolveEmbedding("user-1");
    expect(resolved.config).toBeNull();
    expect(resolved.status).toEqual({
      configured: false,
      model: null,
      source: null,
      baseUrl: null,
      inherited: false,
      reason: null,
    });
  });

  it("falls back to the env embedding provider when the stored credential is invalid", async () => {
    getAiCredential.mockResolvedValue("invalid");
    resolveAiConfig.mockResolvedValue(null);
    serverEnv.mockReturnValue({
      AI_EMBEDDING_MODEL: "text-embedding-3-small",
      AI_EMBEDDING_BASE_URL: "https://api.openai.com/v1",
      AI_EMBEDDING_API_KEY: "env-embedding-key",
    });
    const resolved = await resolveEmbedding("user-1");
    expect(resolved.status).toMatchObject({ configured: true, source: "env" });
    expect(resolved.config?.apiKey).toBe("env-embedding-key");
  });

  it("reports an unsafe separate embedding endpoint without calling it", async () => {
    getAiCredential.mockResolvedValue(
      credential({
        embeddingModel: "text-embedding-3-small",
        embeddingBaseUrl: "https://internal.example/v1",
        embeddingApiKey: "key",
      }),
    );
    assertSafeBaseUrl.mockRejectedValue(new Error("private address"));
    const resolved = await resolveEmbedding("user-1");
    expect(resolved.config).toBeNull();
    expect(resolved.status).toMatchObject({
      configured: false,
      reason: "invalid-endpoint",
    });
  });

  it("restricts stored local permissions to local embedding hosts at use time", async () => {
    getAiCredential.mockResolvedValue(
      credential({
        embeddingModel: "text-embedding-3-small",
        embeddingBaseUrl: "https://embedding.example/v1",
        embeddingApiKey: "key",
        embeddingAllowHttp: true,
        embeddingAllowPrivate: true,
      }),
    );
    await resolveEmbedding("user-1");
    expect(assertSafeBaseUrl).toHaveBeenCalledWith("https://embedding.example/v1", {
      allowHttp: false,
      allowPrivate: false,
    });
  });
});
