import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readAiEmbeddingConfig } from "../src/features/ai/config-core";
import { aiCredentialSchema } from "../src/features/ai/connection-input";

const root = join(import.meta.dirname, "..");

test("embedding env config requires an explicit model", () => {
  assert.equal(readAiEmbeddingConfig({}), null);
  assert.equal(readAiEmbeddingConfig({ AI_EMBEDDING_MODEL: "   " }), null);
  assert.equal(
    readAiEmbeddingConfig({ AI_EMBEDDING_MODEL: "x".repeat(121), AI_EMBEDDING_API_KEY: "k" }),
    null,
  );
});

test("embedding env config supports a separate provider with its own base URL, key and auth", () => {
  const config = readAiEmbeddingConfig({
    AI_MODEL: "gpt-chat",
    AI_API_KEY: "chat-key",
    AI_BASE_URL: "https://api.openai.com/v1",
    AI_EMBEDDING_MODEL: "gemini-embedding-001",
    AI_EMBEDDING_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai",
    AI_EMBEDDING_API_KEY: "google-key",
    AI_EMBEDDING_AUTH_MODE: "bearer",
  });
  assert.ok(config);
  assert.equal(config.model, "gemini-embedding-001");
  assert.equal(config.baseUrl, "https://generativelanguage.googleapis.com/v1beta/openai");
  assert.equal(config.apiKey, "google-key");
  assert.equal(config.authMode, "bearer");
  assert.equal(config.provider, "env-embedding");
  assert.equal(config.allowHttp, false);
  assert.equal(config.allowPrivate, false);
});

test("embedding env config never sends the chat key to a different embedding host", () => {
  assert.equal(
    readAiEmbeddingConfig({
      AI_MODEL: "gpt-chat",
      AI_API_KEY: "chat-key",
      AI_BASE_URL: "https://api.openai.com/v1",
      AI_EMBEDDING_MODEL: "gemini-embedding-001",
      AI_EMBEDDING_BASE_URL: "https://generativelanguage.googleapis.com/v1beta/openai",
    }),
    null,
  );
});

test("embedding env config inherits the chat env endpoint and key when no separate URL is set", () => {
  const config = readAiEmbeddingConfig({
    AI_API_KEY: "chat-key",
    AI_BASE_URL: "https://api.openai.com/v1",
    AI_EMBEDDING_MODEL: "text-embedding-3-small",
  });
  assert.ok(config);
  assert.equal(config.baseUrl, "https://api.openai.com/v1");
  assert.equal(config.apiKey, "chat-key");
  assert.equal(config.authMode, "bearer");
  assert.equal(config.dailyRequestLimit, 50);
  assert.equal(config.dailyTokenLimit, 800_000);

  const ollama = readAiEmbeddingConfig({
    AI_PROVIDER: "ollama",
    AI_AUTH_MODE: "none",
    AI_BASE_URL: "http://localhost:11434/v1",
    AI_EMBEDDING_MODEL: "nomic-embed-text",
  });
  assert.ok(ollama);
  assert.equal(ollama.authMode, "none");
  assert.equal(ollama.allowHttp, true);
  assert.equal(ollama.allowPrivate, true);
});

test("local embedding endpoints can run keyless while remote endpoints cannot", () => {
  const local = readAiEmbeddingConfig({
    AI_EMBEDDING_MODEL: "nomic-embed-text",
    AI_EMBEDDING_BASE_URL: "http://localhost:11434/v1",
  });
  assert.ok(local);
  assert.equal(local.authMode, "none");
  assert.equal(local.allowHttp, true);
  assert.equal(local.allowPrivate, true);

  assert.equal(
    readAiEmbeddingConfig({
      AI_EMBEDDING_MODEL: "text-embedding-3-small",
      AI_EMBEDDING_BASE_URL: "https://api.openai.com/v1",
    }),
    null,
  );
});

test("embedding env config rejects an invalid auth mode", () => {
  assert.equal(
    readAiEmbeddingConfig({
      AI_EMBEDDING_MODEL: "text-embedding-3-small",
      AI_EMBEDDING_BASE_URL: "https://api.openai.com/v1",
      AI_EMBEDDING_API_KEY: "key",
      AI_EMBEDDING_AUTH_MODE: "carrier-pigeon",
    }),
    null,
  );
});

test("credential schema accepts separate embedding provider fields", () => {
  const parsed = aiCredentialSchema.parse({
    provider: "openai",
    protocol: "openai-responses",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-test",
    embeddingModel: "gemini-embedding-001",
    embeddingBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    embeddingApiKey: "google-key",
    embeddingAllowHttp: false,
    embeddingAllowPrivate: false,
  });
  assert.equal(parsed.embeddingBaseUrl, "https://generativelanguage.googleapis.com/v1beta/openai");
  assert.equal(parsed.embeddingApiKey, "google-key");

  const cleared = aiCredentialSchema.parse({
    provider: "openai",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-test",
    embeddingModel: null,
    embeddingBaseUrl: "  ",
  });
  assert.equal(cleared.embeddingBaseUrl, null);
  assert.equal(cleared.embeddingModel, null);
});

test("embedding provider migration is additive only and credentials stay out of backups", () => {
  const migration = readFileSync(
    join(root, "prisma/migrations/20261231150000_ai_embedding_provider/migration.sql"),
    "utf8",
  );
  assert.match(migration, /ADD COLUMN\s+"embeddingBaseUrl"/);
  assert.match(migration, /ADD COLUMN\s+"embeddingApiKeyEnc"/);
  assert.match(migration, /ADD COLUMN\s+"embeddingKeyHint"/);
  assert.match(migration, /ADD COLUMN\s+"embeddingAllowPrivate"/);
  assert.match(migration, /ADD COLUMN\s+"embeddingAllowHttp"/);
  assert.doesNotMatch(migration, /DROP\s+(TABLE|COLUMN|TYPE)/i);

  const schema = readFileSync(join(root, "prisma/schema.prisma"), "utf8");
  assert.match(schema, /embeddingApiKeyEnc\s+String\?\s+@db\.Text/);
  assert.match(schema, /embeddingBaseUrl\s+String\?\s+@db\.VarChar\(300\)/);
  const backup = readFileSync(join(root, "src/features/backup/backup-plan.ts"), "utf8");
  assert.equal(/aiCredential/i.test(backup), false, "backups never include AiCredential");
});
