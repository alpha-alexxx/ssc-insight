import "server-only";
import { parseStorageConfig, type StorageConfig } from "@/features/storage/config-core";

/**
 * The one place the environment is read for storage.
 *
 * Parsed once and cached: env does not change while a serverless instance is
 * warm, and parsing on every request would only add work. `server-only` keeps
 * the credentials out of any client bundle that accidentally imports this path.
 */
let cached: StorageConfig | null = null;

export function storageConfig(): StorageConfig {
  cached ??= parseStorageConfig(process.env as Record<string, string | undefined>);
  return cached;
}

export function isStorageEnabled(): boolean {
  return storageConfig().enabled;
}
