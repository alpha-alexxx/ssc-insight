// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppearancePreferences } from "@/platform/theme-style";
import { ApiError } from "@/platform/http/browser-api-client";
import {
  APPEARANCE_RETRY_BASE_MS,
  APPEARANCE_SAVE_DEBOUNCE_MS,
  AppearanceSaveController,
  classifyAppearancePutFailure,
  clearPendingAppearance,
  pendingAppearanceKey,
  readPendingAppearance,
  retryDelayForAttempt,
  writePendingAppearance,
  type AppearanceSaveResult,
} from "./appearance-sync-state";

const first: AppearancePreferences = {
  theme: "graphite",
  appearance: "flat",
  density: "compact",
  mode: "dark",
};

const second: AppearancePreferences = { ...first, mode: "light", theme: "violet" };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("appearance pending state", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("keeps pending choices account-scoped and clears only a matching confirmation", () => {
    writePendingAppearance("user-a", first);
    expect(readPendingAppearance("user-a")).toEqual(first);
    expect(readPendingAppearance("user-b")).toBeNull();

    clearPendingAppearance("user-a", second);
    expect(readPendingAppearance("user-a")).toEqual(first);

    clearPendingAppearance("user-a", first);
    expect(readPendingAppearance("user-a")).toBeNull();
    expect(localStorage.getItem(pendingAppearanceKey("user-a"))).toBeNull();
  });

  it("classifies retryable failures and rates limits", () => {
    expect(classifyAppearancePutFailure(new ApiError("offline", 0, "NETWORK")).retryable).toBe(
      true,
    );
    expect(
      classifyAppearancePutFailure(new ApiError("unavailable", 503, "UNAVAILABLE")).retryable,
    ).toBe(true);
    const limited = classifyAppearancePutFailure(new ApiError("slow down", 429, "RATE_LIMITED", 3));
    expect(limited).toMatchObject({ retryable: true, retryAfterMs: 3_000 });
    expect(classifyAppearancePutFailure(new ApiError("bad", 400, "BAD_REQUEST")).retryable).toBe(
      false,
    );
    expect(retryDelayForAttempt(0)).toBe(APPEARANCE_RETRY_BASE_MS);
    expect(retryDelayForAttempt(9)).toBe(30_000);
  });
});

describe("AppearanceSaveController", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("coalesces rapid changes into one PUT carrying the newest complete value", async () => {
    let latest = first;
    const send = vi.fn(async (preferences: AppearancePreferences) => ({
      kind: "saved" as const,
      preferences,
    }));
    const controller = new AppearanceSaveController({
      userId: "user-a",
      send,
      getLatest: () => latest,
    });
    controller.setBaseline({ ...first, mode: "light" });

    latest = first;
    controller.queue(first);
    await vi.advanceTimersByTimeAsync(400);
    latest = second;
    controller.queue(second);
    await vi.advanceTimersByTimeAsync(APPEARANCE_SAVE_DEBOUNCE_MS - 1);
    expect(send).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(second);
    expect(readPendingAppearance("user-a")).toBeNull();
  });

  it("never overlaps PUTs and sends a trailing write for an edit made in flight", async () => {
    let latest = first;
    const firstResponse = deferred<AppearanceSaveResult>();
    const send = vi
      .fn<(preferences: AppearancePreferences) => Promise<AppearanceSaveResult>>()
      .mockReturnValueOnce(firstResponse.promise)
      .mockImplementation(async (preferences) => ({ kind: "saved", preferences }));
    const controller = new AppearanceSaveController({
      userId: "user-a",
      send,
      getLatest: () => latest,
    });
    controller.setBaseline({ ...first, mode: "light" });

    controller.queue(first);
    await vi.advanceTimersByTimeAsync(APPEARANCE_SAVE_DEBOUNCE_MS);
    expect(send).toHaveBeenCalledTimes(1);

    latest = second;
    controller.queue(second);
    await vi.advanceTimersByTimeAsync(APPEARANCE_SAVE_DEBOUNCE_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(readPendingAppearance("user-a")).toEqual(second);

    firstResponse.resolve({ kind: "saved", preferences: first });
    await vi.runAllTimersAsync();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenLastCalledWith(second);
    expect(readPendingAppearance("user-a")).toBeNull();
  });

  it("retains a failed write and retries with capped backoff", async () => {
    let latest = first;
    const send = vi
      .fn<(preferences: AppearancePreferences) => Promise<AppearanceSaveResult>>()
      .mockResolvedValueOnce({ kind: "failed", retryable: true })
      .mockImplementation(async (preferences) => ({ kind: "saved", preferences }));
    const controller = new AppearanceSaveController({
      userId: "user-a",
      send,
      getLatest: () => latest,
    });
    controller.setBaseline({ ...first, mode: "light" });

    controller.queue(first);
    await vi.advanceTimersByTimeAsync(APPEARANCE_SAVE_DEBOUNCE_MS);
    expect(readPendingAppearance("user-a")).toEqual(first);
    await vi.advanceTimersByTimeAsync(APPEARANCE_RETRY_BASE_MS - 1);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(send).toHaveBeenCalledTimes(2);
    expect(readPendingAppearance("user-a")).toBeNull();
    latest = first;
  });

  it("stays pending without a tight loop after a non-retryable failure", async () => {
    const send = vi.fn(async () => ({ kind: "failed" as const, retryable: false }));
    const controller = new AppearanceSaveController({
      userId: "user-a",
      send,
      getLatest: () => first,
    });
    controller.queue(first);
    await vi.advanceTimersByTimeAsync(APPEARANCE_SAVE_DEBOUNCE_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(readPendingAppearance("user-a")).toEqual(first);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(send).toHaveBeenCalledTimes(1);
  });
});
