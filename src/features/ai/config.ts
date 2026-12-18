import "server-only";
import { aiNotConfigured } from "@/features/ai/errors";
import { readAiConfig, type AiConfig } from "@/features/ai/config-core";

export type { AiConfig } from "@/features/ai/config-core";

export function aiConfigOrNull(): AiConfig | null {
  return readAiConfig(process.env);
}

export function aiConfig(): AiConfig {
  const config = aiConfigOrNull();
  if (!config) throw aiNotConfigured();
  return config;
}
