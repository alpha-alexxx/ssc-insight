import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  class MockCredentialCryptoError extends Error {}
  return {
    findUnique: vi.fn(),
    upsert: vi.fn(),
    MockCredentialCryptoError,
  };
});

vi.mock("@/platform/db", () => ({
  database: () => ({ aiCredential: { findUnique: mocks.findUnique, upsert: mocks.upsert } }),
}));
vi.mock("@/platform/env", () => ({
  serverEnv: () => ({ AI_CREDENTIAL_SECRET: "x".repeat(32) }),
}));
vi.mock("@/features/ai/crypto", () => ({
  CredentialCryptoError: mocks.MockCredentialCryptoError,
  credentialKey: () => Buffer.from("test-key"),
  decryptCredential: (value: string) => {
    if (value === "bad") throw new mocks.MockCredentialCryptoError("cannot decrypt");
    return value.replace(/^enc:/, "");
  },
  encryptCredential: (value: string) => `enc:${value}`,
  keyHint: (value: string) => `hint:${value.slice(-4)}`,
}));

import { getAiCredential, saveAiCredential } from "./credentials";

const baseInput = {
  provider: "openai",
  protocol: "openai-responses" as const,
  authMode: "bearer" as const,
  baseUrl: "https://api.openai.com/v1",
  generationPath: "responses",
  modelsPath: "models",
  model: "gpt-4o-mini",
};

function storedRow(overrides: Record<string, unknown> = {}) {
  return {
    provider: "openai",
    protocol: "openai-responses",
    authMode: "bearer",
    baseUrl: "https://api.openai.com/v1",
    generationPath: "responses",
    modelsPath: "models",
    model: "gpt-4o-mini",
    keyHint: "hint:-key",
    jsonMode: true,
    allowHttp: false,
    allowPrivate: false,
    thinking: "default",
    historyTurns: null,
    visionEnabled: false,
    embeddingModel: null,
    embeddingBaseUrl: null,
    embeddingKeyHint: null,
    embeddingAllowHttp: false,
    embeddingAllowPrivate: false,
    embeddingApiKeyEnc: null,
    apiKeyEnc: "enc:chat-key",
    createdAt: new Date("2026-12-31T00:00:00Z"),
    updatedAt: new Date("2026-12-31T00:00:00Z"),
    ...overrides,
  };
}

beforeEach(() => {
  mocks.findUnique.mockReset();
  mocks.upsert.mockReset();
  mocks.upsert.mockImplementation(async ({ create, update }: Record<string, unknown>) => {
    const data = (update ?? create) as Record<string, unknown>;
    return storedRow({ ...data, updatedAt: new Date("2026-12-31T01:00:00Z") });
  });
});

describe("embedding provider credential storage", () => {
  it("rejects local-access flags on a non-local embedding endpoint", async () => {
    await expect(
      saveAiCredential("user-1", {
        ...baseInput,
        apiKey: "chat-key",
        embeddingModel: "text-embedding-3-small",
        embeddingBaseUrl: "https://embedding.example/v1",
        embeddingAllowPrivate: true,
      }),
    ).rejects.toThrow(/Local access is only available for a local embedding endpoint/);
    expect(mocks.upsert).not.toHaveBeenCalled();
  });

  it("stores and encrypts a separate embedding key without touching the chat key", async () => {
    mocks.findUnique.mockResolvedValue({
      apiKeyEnc: "enc:chat-key",
      keyHint: "hint:-key",
      embeddingApiKeyEnc: null,
      embeddingKeyHint: null,
      embeddingBaseUrl: null,
    });
    const saved = await saveAiCredential("user-1", {
      ...baseInput,
      embeddingModel: "gemini-embedding-001",
      embeddingBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/",
      embeddingApiKey: "google-key",
    });
    expect(mocks.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        update: expect.objectContaining({
          apiKeyEnc: "enc:chat-key",
          embeddingApiKeyEnc: "enc:google-key",
          embeddingKeyHint: "hint:-key",
          embeddingBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
        }),
      }),
    );
    expect(saved.embeddingBaseUrl).toBe("https://generativelanguage.googleapis.com/v1beta/openai");
    expect(saved.embeddingKeyHint).toBe("hint:-key");
  });

  it("never reuses an old embedding key against a changed embedding host", async () => {
    mocks.findUnique.mockResolvedValue({
      apiKeyEnc: "enc:chat-key",
      keyHint: "hint:-key",
      embeddingApiKeyEnc: "enc:old-embed-key",
      embeddingKeyHint: "hint:-key",
      embeddingBaseUrl: "https://old.example/v1",
    });
    await saveAiCredential("user-1", {
      ...baseInput,
      embeddingModel: "text-embedding-3-small",
      embeddingBaseUrl: "https://new.example/v1",
    });
    const call = mocks.upsert.mock.calls[0]?.[0] as { update?: Record<string, unknown> };
    expect(call.update?.embeddingApiKeyEnc).toBeNull();
    expect(call.update?.embeddingKeyHint).toBeNull();
    expect(call.update?.embeddingBaseUrl).toBe("https://new.example/v1");
    expect(call.update?.apiKeyEnc).toBe("enc:chat-key");
  });

  it("keeps the saved embedding key when only the embedding model changes", async () => {
    mocks.findUnique.mockResolvedValue({
      apiKeyEnc: "enc:chat-key",
      keyHint: "hint:-key",
      embeddingApiKeyEnc: "enc:old-embed-key",
      embeddingKeyHint: "hint:-key",
      embeddingBaseUrl: "https://embed.example/v1",
    });
    await saveAiCredential("user-1", {
      ...baseInput,
      embeddingModel: "text-embedding-3-large",
      embeddingBaseUrl: "https://embed.example/v1",
    });
    const call = mocks.upsert.mock.calls[0]?.[0] as { update?: Record<string, unknown> };
    expect(call.update?.embeddingApiKeyEnc).toBe("enc:old-embed-key");
    expect(call.update?.embeddingModel).toBe("text-embedding-3-large");
  });

  it("clears an orphaned embedding key when both model and endpoint are removed", async () => {
    mocks.findUnique.mockResolvedValue({
      apiKeyEnc: "enc:chat-key",
      keyHint: "hint:-key",
      embeddingApiKeyEnc: "enc:old-embed-key",
      embeddingKeyHint: "hint:-key",
      embeddingBaseUrl: "https://embed.example/v1",
    });
    await saveAiCredential("user-1", {
      ...baseInput,
      embeddingModel: null,
      embeddingBaseUrl: null,
    });
    const call = mocks.upsert.mock.calls[0]?.[0] as { update?: Record<string, unknown> };
    expect(call.update?.embeddingApiKeyEnc).toBeNull();
    expect(call.update?.embeddingKeyHint).toBeNull();
    expect(call.update?.embeddingBaseUrl).toBeNull();
    expect(call.update?.embeddingModel).toBeNull();
  });

  it("an unreadable embedding key does not break the chat credential read", async () => {
    mocks.findUnique.mockResolvedValue({
      provider: "openai",
      protocol: "openai-responses",
      authMode: "bearer",
      baseUrl: "https://api.openai.com/v1",
      generationPath: "responses",
      modelsPath: "models",
      apiKeyEnc: "enc:chat-key",
      model: "gpt-4o-mini",
      jsonMode: true,
      allowHttp: false,
      allowPrivate: false,
      thinking: "default",
      historyTurns: null,
      visionEnabled: false,
      embeddingModel: "text-embedding-3-small",
      embeddingBaseUrl: "https://embed.example/v1",
      embeddingApiKeyEnc: "bad",
      embeddingAllowHttp: false,
      embeddingAllowPrivate: false,
    });
    const credential = await getAiCredential("user-1");
    expect(credential).not.toBe("invalid");
    if (credential === "invalid" || !credential) throw new Error("expected credential");
    expect(credential.apiKey).toBe("chat-key");
    expect(credential.embeddingApiKey).toBeNull();
    expect(credential.embeddingBaseUrl).toBe("https://embed.example/v1");
  });
});
