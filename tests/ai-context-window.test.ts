import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { readAiConfig } from "../src/features/ai/config-core";
import {
  DEFAULT_CONTEXT_WINDOW,
  MAX_CONTEXT_WINDOW,
  MIN_CONTEXT_WINDOW,
  contextWindowForStatus,
  contextWindowLabel,
  contextWindowNote,
  formatContextWindow,
  parseContextWindow,
} from "../src/features/ai/context-window";

const root = join(import.meta.dirname, "..");

test("parseContextWindow accepts only bounded whole token counts", () => {
  assert.equal(parseContextWindow("200000"), 200_000);
  assert.equal(parseContextWindow(" 128000 "), 128_000);
  assert.equal(parseContextWindow(String(MIN_CONTEXT_WINDOW)), MIN_CONTEXT_WINDOW);
  assert.equal(parseContextWindow(String(MAX_CONTEXT_WINDOW)), MAX_CONTEXT_WINDOW);
  for (const invalid of [
    "",
    "   ",
    undefined,
    null,
    "abc",
    "128000.5",
    "1e6",
    "-1000",
    "0",
    String(MIN_CONTEXT_WINDOW - 1),
    String(MAX_CONTEXT_WINDOW + 1),
  ]) {
    assert.equal(parseContextWindow(invalid as string | null | undefined), null, String(invalid));
  }
  assert.equal(DEFAULT_CONTEXT_WINDOW, 128_000);
});

test("contextWindowForStatus labels the default estimate and ignores personal overrides", () => {
  assert.equal(contextWindowForStatus(null, 200_000), null);
  assert.deepEqual(contextWindowForStatus("user", 200_000), {
    limit: DEFAULT_CONTEXT_WINDOW,
    estimated: true,
    source: "default",
  });
  assert.deepEqual(contextWindowForStatus("user", null), {
    limit: DEFAULT_CONTEXT_WINDOW,
    estimated: true,
    source: "default",
  });
  assert.deepEqual(contextWindowForStatus("env", 200_000), {
    limit: 200_000,
    estimated: false,
    source: "env",
  });
  assert.deepEqual(contextWindowForStatus("env", null), {
    limit: DEFAULT_CONTEXT_WINDOW,
    estimated: true,
    source: "default",
  });
  assert.deepEqual(contextWindowForStatus("env", Number.NaN), {
    limit: DEFAULT_CONTEXT_WINDOW,
    estimated: true,
    source: "default",
  });
});

test("context window captions distinguish the default estimate from a configured window", () => {
  assert.equal(formatContextWindow(128_000), "128k");
  assert.equal(formatContextWindow(2_000_000), "2m");
  const estimated = contextWindowForStatus("user", null)!;
  assert.equal(contextWindowNote(estimated), "Default 128k estimate");
  assert.match(contextWindowLabel(estimated), /default 128k estimate/i);
  const configured = contextWindowForStatus("env", 200_000)!;
  assert.equal(contextWindowNote(configured), "Configured window (200k)");
  assert.match(contextWindowLabel(configured), /200k configured/);
});

test("readAiConfig reads AI_CONTEXT_WINDOW and degrades invalid values to null", () => {
  // Loaded dynamically so this pure parser test does not pull server-only AI
  // modules beyond the config parser.
  const config = readAiConfigLikeEnv({
    AI_API_KEY: "key",
    AI_MODEL: "model",
    AI_CONTEXT_WINDOW: "200000",
  });
  assert.equal(config, 200_000);
  assert.equal(
    readAiConfigLikeEnv({
      AI_API_KEY: "key",
      AI_MODEL: "model",
      AI_CONTEXT_WINDOW: "not-a-number",
    }),
    null,
  );
  assert.equal(
    readAiConfigLikeEnv({
      AI_API_KEY: "key",
      AI_MODEL: "model",
      AI_CONTEXT_WINDOW: "999999999",
    }),
    null,
  );
  assert.equal(
    readAiConfigLikeEnv({ AI_API_KEY: "key", AI_MODEL: "model", AI_CONTEXT_WINDOW: "  " }),
    null,
  );
});

test("env contract and example declare AI_CONTEXT_WINDOW together", () => {
  const envCore = readFileSync(join(root, "src/platform/env-core.ts"), "utf8");
  const example = readFileSync(join(root, ".env.example"), "utf8");
  assert.match(envCore, /name: "AI_CONTEXT_WINDOW"/);
  assert.match(example, /^AI_CONTEXT_WINDOW=/m);
  const status = readFileSync(join(root, "src/app/api/ai/status/route.ts"), "utf8");
  assert.match(
    status,
    /contextWindowForStatus\("user", null\)/,
    "personal status always uses the labelled default estimate",
  );
  assert.match(
    status,
    /contextWindowForStatus\("env", envConfig\.contextWindow \?\? null\)/,
    "shared status honours the configured env window",
  );
});

function readAiConfigLikeEnv(env: Record<string, string | undefined>) {
  return readAiConfig(env)?.contextWindow ?? null;
}
