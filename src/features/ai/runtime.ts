import "server-only";
import { serverEnv } from "@/platform/env";
import { readAiRuntimeFlags, type AiRuntimeFlags } from "@/features/ai/config-core";
import { createAiProvider, type AiProvider } from "@/features/ai/provider";
import type { AiConfig } from "@/features/ai/config-core";

export function aiRuntimeFlags(): AiRuntimeFlags {
  return readAiRuntimeFlags(serverEnv());
}

/** Runtime-only provider factory: resolves the transport flag through the
 * declared env layer, never process.env in feature code. */
export function createRuntimeAiProvider(
  config: AiConfig,
  fetchImpl: typeof fetch = fetch,
): AiProvider {
  return createAiProvider(config, fetchImpl, { transport: aiRuntimeFlags().transport });
}
