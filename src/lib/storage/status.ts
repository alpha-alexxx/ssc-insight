import "server-only";
import { objectExists } from "./client";
import { storageConfig } from "./config";
import { StorageError } from "./errors";
import { objectKeyPrefix } from "./keys-core";
import type { StorageReason } from "./config-core";

/**
 * "Is the storage backend actually working?"
 *
 * The question a status indicator has to answer is NOT "are the environment
 * variables set" — the page already knows that. It is "can this deployment
 * reach its bucket with these credentials, right now?" The only honest way to
 * answer that is a real signed request, so this probes one object path:
 *
 *  - **connected** — the bucket answered. A 404 counts: it proves the request
 *    was signed correctly, authorised and routed, because an unauthorised
 *    caller would have been refused instead.
 *  - **credentials** — the bucket answered and refused us. The fix is in the
 *    key pair or its capabilities, not in the network or the code.
 *  - **unreachable** — no answer at all (timeout, DNS, provider 5xx).
 *  - **unconfigured** — nothing to probe.
 *
 * The key is under the caller's own prefix and, when they have a file, IS one of
 * their files: probing an object that exists covers the read path they will
 * actually use, not just a dummy path.
 */

export type StorageConnectionState =
  | "connected"
  | "checking"
  | "credentials"
  | "unreachable"
  | "unconfigured";

export type StorageStatus = {
  state: StorageConnectionState;
  /** Which config state the deployment is in, independent of reachability. */
  reason: StorageReason;
  /** Round-trip time of the probe, when one ran. */
  latencyMs: number | null;
  /** The server's own sentence; safe to show and never leaks a credential. */
  message: string;
  /** ISO instant of the check. */
  checkedAt: string;
};

/** A key that is certainly absent, but still inside this owner's prefix. */
function probeKey(userId: string, existingKey: string | null): string {
  return existingKey ?? `${objectKeyPrefix(userId)}00000000-0000-0000-0000-000000000000`;
}

export async function probeStorage(input: {
  userId: string;
  /** One of the caller's existing object keys, when they have a file. */
  existingKey: string | null;
  now?: Date;
}): Promise<StorageStatus> {
  const now = input.now ?? new Date();
  const config = storageConfig();

  if (!config.enabled) {
    return {
      state: "unconfigured",
      reason: config.reason,
      latencyMs: null,
      message:
        config.reason === "incomplete"
          ? "Some STORAGE_* variables are set but not all five, so the bucket cannot be opened."
          : config.reason === "disabled"
            ? "Storage is switched off by STORAGE_DISABLED."
            : "Cloud storage is not configured on this deployment.",
      checkedAt: now.toISOString(),
    };
  }

  const started = Date.now();
  try {
    // A false result is a SUCCESS: the object is absent and the bucket still
    // answered us correctly, which is exactly what a health check needs.
    await objectExists(probeKey(input.userId, input.existingKey));
    return {
      state: "connected",
      reason: "ready",
      latencyMs: Date.now() - started,
      message: "Cloud storage is connected and responding.",
      checkedAt: now.toISOString(),
    };
  } catch (error) {
    const latencyMs = Date.now() - started;
    if (
      error instanceof StorageError &&
      error.code === "STORAGE_CREDENTIALS_REJECTED"
    ) {
      return {
        state: "credentials",
        reason: "ready",
        latencyMs,
        message:
          "The bucket answered but refused these credentials. Uploads and previews will fail until STORAGE_KEY_ID and STORAGE_APPLICATION_KEY are corrected.",
        checkedAt: now.toISOString(),
      };
    }
    if (error instanceof StorageError && error.code === "STORAGE_BUCKET_NOT_FOUND") {
      return {
        state: "credentials",
        reason: "ready",
        latencyMs,
        message:
          "The bucket named by STORAGE_BUCKET does not exist at this endpoint and region. Check the three against the bucket page.",
        checkedAt: now.toISOString(),
      };
    }
    return {
      state: "unreachable",
      reason: "ready",
      latencyMs,
      message:
        "Cloud storage is not responding right now. Your files are safe — try again in a moment.",
      checkedAt: now.toISOString(),
    };
  }
}
