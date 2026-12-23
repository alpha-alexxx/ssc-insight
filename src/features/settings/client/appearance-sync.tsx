"use client";

import { useEffect, useRef, useState } from "react";
import { useTheme } from "next-themes";
import { useThemePrefs } from "@/components/ui/theme-style-provider";
import { api } from "@/platform/http/browser-api-client";
import {
  appearanceSignature,
  normalizeAppearancePreferences,
  normalizeColorMode,
  reconcileAppearance,
  shouldSaveAppearance,
  type AppearancePreferences,
} from "@/platform/theme-style";

/**
 * Keeps the signed-in account's appearance preferences in sync with the
 * device cache.
 *
 * The device copy (localStorage) stays the before-paint source: the inline
 * script in the root layout reads it with zero flash. This component then:
 *
 *  1. Loads the account row once per workspace mount.
 *     - Row present → it becomes the truth and is applied to the provider,
 *       next-themes, `<html>` and localStorage.
 *     - Row absent → the device's current choice seeds the account (unless
 *       it is still the plain default, which is not worth storing).
 *  2. Debounces every later change (Settings → Appearance, the header theme
 *     toggle, density) into a full PUT of all four axes.
 *
 * Any request failure leaves the device preference untouched: the UI never
 * blocks on the network and the next change retries the write.
 */

const SAVE_DEBOUNCE_MS = 350;

type AppearanceResponse = { appearance: AppearancePreferences | null };

async function putAppearance(
  preferences: AppearancePreferences,
): Promise<AppearancePreferences | null> {
  try {
    const response = await api<AppearanceResponse>("/api/appearance", {
      method: "PUT",
      body: JSON.stringify(preferences),
    });
    return response.appearance ? normalizeAppearancePreferences(response.appearance) : null;
  } catch {
    return null;
  }
}

function deviceSnapshot(
  theme: AppearancePreferences["theme"],
  appearance: AppearancePreferences["appearance"],
  density: AppearancePreferences["density"],
  mode: string | undefined,
): AppearancePreferences {
  return normalizeAppearancePreferences({
    theme,
    appearance,
    density,
    mode: mode === undefined ? undefined : normalizeColorMode(mode),
  });
}

export function AppearanceAccountSync() {
  const { theme, setTheme, appearance, setAppearance, density, setDensity } = useThemePrefs();
  const { theme: mode, setTheme: setMode } = useTheme();
  const [status, setStatus] = useState<"loading" | "ready" | "unavailable">("loading");
  // next-themes resolves the stored mode in its own mount effect, so the
  // first client render can see `undefined`. Waiting for it avoids treating
  // the fallback "system" as a real change during the account load.
  const modeResolved = mode !== undefined;

  // The preferences signature last known to match the server. `null` means
  // the account has no row yet.
  const savedRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Current device values read from the latest render, so the async loader
  // can tell whether the user changed something while it was in flight.
  const deviceRef = useRef<AppearancePreferences>(
    deviceSnapshot(theme, appearance, density, undefined),
  );
  useEffect(() => {
    deviceRef.current = deviceSnapshot(theme, appearance, density, mode);
  }, [theme, appearance, density, mode]);

  // 1. Load the account row once, after the device mode is known.
  useEffect(() => {
    if (!modeResolved) return;
    const controller = new AbortController();
    let cancelled = false;
    // Snapshot the device choice before the request so a mid-flight edit is
    // detected instead of overwritten.
    const before = appearanceSignature(deviceRef.current);

    async function load() {
      try {
        const response = await api<AppearanceResponse>("/api/appearance", {
          signal: controller.signal,
        });
        if (cancelled) return;

        const device = deviceRef.current;
        const remote = response.appearance
          ? normalizeAppearancePreferences(response.appearance)
          : null;
        const changedDuringLoad = appearanceSignature(device) !== before;
        const action = reconcileAppearance(remote, device, changedDuringLoad);

        if (action.kind === "adopt") {
          savedRef.current = appearanceSignature(action.preferences);
          setTheme(action.preferences.theme);
          setAppearance(action.preferences.appearance);
          setDensity(action.preferences.density);
          setMode(action.preferences.mode);
          setStatus("ready");
          return;
        }
        if (action.kind === "push") {
          const saved = await putAppearance(action.preferences);
          if (cancelled) return;
          if (!saved) {
            setStatus("unavailable");
            return;
          }
          savedRef.current = appearanceSignature(saved);
          setStatus("ready");
          return;
        }
        if (remote) savedRef.current = appearanceSignature(remote);
        setStatus("ready");
      } catch {
        // Offline or database unavailable: keep the device preference and do
        // not attempt writes this session.
        if (!cancelled) setStatus("unavailable");
      }
    }

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [modeResolved, setAppearance, setDensity, setMode, setTheme]);

  // 2. Debounced write-through on every change after the account load settles.
  useEffect(() => {
    if (status !== "ready" || mode === undefined) return;
    const current = deviceSnapshot(theme, appearance, density, mode);
    if (!shouldSaveAppearance(current, savedRef.current)) return;

    if (timerRef.current) clearTimeout(timerRef.current);
    const timer = setTimeout(() => {
      void putAppearance(current).then((saved) => {
        if (saved) savedRef.current = appearanceSignature(saved);
      });
    }, SAVE_DEBOUNCE_MS);
    timerRef.current = timer;
    return () => {
      clearTimeout(timer);
      if (timerRef.current === timer) timerRef.current = null;
    };
  }, [appearance, density, mode, status, theme]);

  return null;
}
