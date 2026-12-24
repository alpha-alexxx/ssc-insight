"use client";

import { useEffect, useMemo, useState } from "react";
import { useThemePrefs } from "@/components/ui/theme-style-provider";
import { api } from "@/platform/http/browser-api-client";
import {
  normalizeAppearancePreferences,
  reconcileAppearance,
  type AppearancePreferences,
} from "@/platform/theme-style";
import {
  APPEARANCE_SAVE_DEBOUNCE_MS,
  AppearanceSaveController,
  classifyAppearancePutFailure,
  readPendingAppearance,
  type AppearanceSaveResult,
} from "./appearance-sync-state";

/**
 * Keeps the signed-in account's appearance preferences in sync with the
 * local-first device store.
 *
 * The shared provider already applied and persisted the four visual axes
 * synchronously. This component only handles background durability:
 *
 *  1. Restore an unfinished local save before reading the account, or adopt a
 *     stored account row when no local edit is pending.
 *  2. Keep every later change in the account-scoped pending marker and queue
 *     one serialized PUT after 800ms of quiet. A delayed GET never overwrites
 *     a choice made while it was in flight.
 *  3. Retain failures locally and retry with capped backoff. Visual appearance
 *     never waits for this component.
 */

type AppearanceResponse = { appearance: AppearancePreferences | null };

async function putAppearance(preferences: AppearancePreferences): Promise<AppearanceSaveResult> {
  try {
    const response = await api<AppearanceResponse>("/api/appearance", {
      method: "PUT",
      body: JSON.stringify(preferences),
    });
    if (!response.appearance) return { kind: "failed", retryable: true };
    return {
      kind: "saved",
      preferences: normalizeAppearancePreferences(response.appearance),
    };
  } catch (error) {
    return classifyAppearancePutFailure(error);
  }
}

export function AppearanceAccountSync({ userId }: { userId: string }) {
  const {
    appearance,
    density,
    mode,
    theme,
    applyPreferences,
    getPreferenceRevision,
    getPreferences,
  } = useThemePrefs();
  const [ready, setReady] = useState(false);

  const controller = useMemo(
    () =>
      new AppearanceSaveController({
        userId,
        send: putAppearance,
        getLatest: getPreferences,
      }),
    [getPreferences, userId],
  );

  // 1. Restore a pending local choice or reconcile the account row. Any click
  //    made during the GET advances the synchronous revision and wins.
  useEffect(() => {
    const abort = new AbortController();
    let cancelled = false;
    const revisionBeforeLoad = getPreferenceRevision();

    async function load() {
      const pending = readPendingAppearance(userId);
      if (pending) {
        if (cancelled) return;
        applyPreferences(pending);
        controller.resume(pending);
        setReady(true);
        return;
      }

      try {
        const response = await api<AppearanceResponse>("/api/appearance", {
          signal: abort.signal,
        });
        if (cancelled) return;

        const remote = response.appearance
          ? normalizeAppearancePreferences(response.appearance)
          : null;
        const changedDuringLoad = getPreferenceRevision() !== revisionBeforeLoad;
        const local = getPreferences();

        const action = reconcileAppearance(remote, local, changedDuringLoad);
        if (action.kind === "adopt") {
          applyPreferences(action.preferences);
          controller.adoptServer(action.preferences);
        } else if (action.kind === "push") {
          controller.queue(action.preferences, APPEARANCE_SAVE_DEBOUNCE_MS);
        } else {
          controller.setBaseline(local);
        }
        setReady(true);
      } catch {
        if (cancelled) return;
        const local = getPreferences();
        if (getPreferenceRevision() !== revisionBeforeLoad) {
          controller.queue(local, APPEARANCE_SAVE_DEBOUNCE_MS);
        } else {
          controller.setBaseline(local);
        }
        setReady(true);
      }
    }

    void load();
    return () => {
      cancelled = true;
      abort.abort();
    };
  }, [applyPreferences, controller, getPreferenceRevision, getPreferences, userId]);

  // 2. A real local change marks the latest complete value for durable save.
  useEffect(() => {
    if (!ready) return;
    const current: AppearancePreferences = { theme, appearance, density, mode };
    if (!controller.needsSave(current)) return;
    controller.queue(current, APPEARANCE_SAVE_DEBOUNCE_MS);
  }, [appearance, controller, density, mode, ready, theme]);

  // Wake a failed write when the browser can reach the server again.
  useEffect(() => {
    const wake = () => controller.retryNow();
    const onVisibility = () => {
      if (document.visibilityState === "visible") wake();
    };
    window.addEventListener("online", wake);
    window.addEventListener("focus", wake);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("online", wake);
      window.removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [controller]);

  useEffect(() => () => controller.dispose(), [controller]);

  return null;
}
