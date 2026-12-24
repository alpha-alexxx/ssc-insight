import {
  appearanceSignature,
  normalizeAppearancePreferences,
  shouldSaveAppearance,
  type AppearancePreferences,
} from "@/platform/theme-style";
import { ApiError } from "@/platform/http/browser-api-client";

/** The visual update is immediate; this delay only coalesces background saves. */
export const APPEARANCE_SAVE_DEBOUNCE_MS = 800;
export const APPEARANCE_RETRY_BASE_MS = 2_000;
export const APPEARANCE_RETRY_MAX_MS = 30_000;

const PENDING_KEY_PREFIX = "ssc.appearance.pending.v1";

export function pendingAppearanceKey(userId: string): string {
  return `${PENDING_KEY_PREFIX}:${encodeURIComponent(userId)}`;
}

type PendingRecord = {
  userId: string;
  preferences: unknown;
};

function parsePending(raw: string, userId: string): AppearancePreferences | null {
  try {
    const value = JSON.parse(raw) as Partial<PendingRecord>;
    if (value.userId !== userId || !value.preferences) return null;
    return normalizeAppearancePreferences(value.preferences);
  } catch {
    return null;
  }
}

/** Read only this account's unfinished choice; another account's marker is never used. */
export function readPendingAppearance(userId: string): AppearancePreferences | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(pendingAppearanceKey(userId));
    return raw ? parsePending(raw, userId) : null;
  } catch {
    return null;
  }
}

export function writePendingAppearance(userId: string, preferences: AppearancePreferences): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      pendingAppearanceKey(userId),
      JSON.stringify({ userId, preferences } satisfies PendingRecord),
    );
  } catch {
    // Device storage may be unavailable; the in-memory pending value still saves.
  }
}

/** Clear only the confirmation we sent, never a newer choice written mid-request. */
export function clearPendingAppearance(userId: string, confirmed: AppearancePreferences): void {
  if (typeof window === "undefined") return;
  try {
    const key = pendingAppearanceKey(userId);
    const raw = window.localStorage.getItem(key);
    if (!raw) return;
    const current = parsePending(raw, userId);
    if (!current) {
      window.localStorage.removeItem(key);
      return;
    }
    if (appearanceSignature(current) !== appearanceSignature(confirmed)) return;
    window.localStorage.removeItem(key);
  } catch {
    // A failed clear leaves a harmless pending marker for the next mount.
  }
}

export function retryDelayForAttempt(attempt: number, retryAfterMs?: number): number {
  if (retryAfterMs !== undefined) return Math.max(0, retryAfterMs);
  const exponent = Math.max(0, Math.min(attempt, 5));
  return Math.min(APPEARANCE_RETRY_MAX_MS, APPEARANCE_RETRY_BASE_MS * 2 ** exponent);
}

export type AppearancePutFailure = {
  kind: "failed";
  retryable: boolean;
  retryAfterMs?: number;
};

/** Network, timeout, rate-limit and server failures retry; auth/validation stay pending. */
export function classifyAppearancePutFailure(error: unknown): AppearancePutFailure {
  if (!(error instanceof ApiError)) return { kind: "failed", retryable: true };
  if (error.status === 429) {
    return {
      kind: "failed",
      retryable: true,
      retryAfterMs: error.retryAfterSeconds ? error.retryAfterSeconds * 1_000 : undefined,
    };
  }
  const retryable =
    error.status === 0 || error.status === 408 || error.status === 425 || error.status >= 500;
  return { kind: "failed", retryable };
}

export type AppearanceSaveResult =
  { kind: "saved"; preferences: AppearancePreferences } | AppearancePutFailure;

type AppearanceSaverOptions = {
  userId: string;
  send: (preferences: AppearancePreferences) => Promise<AppearanceSaveResult>;
  getLatest: () => AppearancePreferences;
};

/**
 * One serialized background writer for account appearance choices.
 *
 * The queue debounces bursts, never overlaps PUTs, keeps a newer edit queued
 * while an older PUT is in flight, and retains the pending marker until the
 * exact latest choice is confirmed.
 */
export class AppearanceSaveController {
  private savedSignature: string | null = null;
  private pending: AppearancePreferences | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private inFlight = false;
  private attempts = 0;
  private disposed = false;

  constructor(private readonly options: AppearanceSaverOptions) {}

  adoptServer(preferences: AppearancePreferences): void {
    const normalized = normalizeAppearancePreferences(preferences);
    this.savedSignature = appearanceSignature(normalized);
    this.pending = null;
    clearPendingAppearance(this.options.userId, normalized);
    this.clearTimer();
  }

  setBaseline(preferences: AppearancePreferences): void {
    this.savedSignature = appearanceSignature(normalizeAppearancePreferences(preferences));
  }

  needsSave(preferences: AppearancePreferences): boolean {
    if (this.pending) return true;
    return shouldSaveAppearance(preferences, this.savedSignature);
  }

  resume(preferences: AppearancePreferences): void {
    const normalized = normalizeAppearancePreferences(preferences);
    this.pending = normalized;
    writePendingAppearance(this.options.userId, normalized);
    this.schedule(APPEARANCE_SAVE_DEBOUNCE_MS);
  }

  queue(preferences: AppearancePreferences, delay = APPEARANCE_SAVE_DEBOUNCE_MS): void {
    const normalized = normalizeAppearancePreferences(preferences);
    const signature = appearanceSignature(normalized);
    if (
      this.pending &&
      appearanceSignature(this.pending) === signature &&
      (this.inFlight || this.timer)
    ) {
      return;
    }
    this.pending = normalized;
    writePendingAppearance(this.options.userId, normalized);
    this.schedule(delay);
  }

  retryNow(): void {
    if (this.disposed || this.inFlight || !this.pending) return;
    this.schedule(0);
  }

  dispose(): void {
    this.disposed = true;
    this.clearTimer();
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private schedule(delay: number): void {
    if (this.disposed) return;
    if (this.inFlight) return;
    this.clearTimer();
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, delay);
  }

  private async flush(): Promise<void> {
    if (this.disposed || this.inFlight || !this.pending) return;
    const target = this.pending;
    const targetSignature = appearanceSignature(target);
    this.inFlight = true;
    let result: AppearanceSaveResult;
    try {
      result = await this.options.send(target);
    } catch {
      result = { kind: "failed", retryable: true };
    }
    this.inFlight = false;

    if (result.kind === "saved") {
      this.attempts = 0;
      this.savedSignature = appearanceSignature(result.preferences);
      const latest = this.options.getLatest();
      if (appearanceSignature(latest) === targetSignature) {
        this.pending = null;
        clearPendingAppearance(this.options.userId, target);
        return;
      }
      this.pending = latest;
      writePendingAppearance(this.options.userId, latest);
      this.schedule(0);
      return;
    }

    if (!result.retryable) return;
    const latest = this.options.getLatest();
    this.pending = latest;
    writePendingAppearance(this.options.userId, latest);
    const delay = retryDelayForAttempt(this.attempts, result.retryAfterMs);
    this.attempts += 1;
    this.schedule(delay);
  }
}
