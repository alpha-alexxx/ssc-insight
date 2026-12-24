// @vitest-environment jsdom

import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  APPEARANCE_STORAGE_KEY,
  COLOR_MODE_STORAGE_KEY,
  DENSITY_STORAGE_KEY,
  PALETTE_STORAGE_KEY,
} from "@/platform/theme-style";
import { ThemeStyleProvider, useThemePrefs } from "./theme-style-provider";

type Listener = (event: MediaQueryListEvent) => void;

function stubSystemMode(initialDark: boolean) {
  let dark = initialDark;
  const listeners = new Set<Listener>();
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: query === "(prefers-color-scheme: dark)" ? dark : false,
    media: query,
    addEventListener: (_type: string, listener: Listener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: Listener) => listeners.delete(listener),
  })) as unknown as typeof window.matchMedia;
  return {
    setDark(next: boolean) {
      dark = next;
      listeners.forEach((listener) => listener({ matches: next } as MediaQueryListEvent));
    },
  };
}

function resetDocument() {
  const root = document.documentElement;
  root.className = "";
  root.removeAttribute("data-theme");
  root.removeAttribute("data-appearance");
  root.removeAttribute("data-density");
  root.removeAttribute("data-color-mode");
  root.style.removeProperty("color-scheme");
}

describe("ThemeStyleProvider", () => {
  beforeEach(() => {
    resetDocument();
    localStorage.clear();
    stubSystemMode(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("changes color mode synchronously in state, DOM and device storage", () => {
    const { result } = renderHook(() => useThemePrefs(), { wrapper: ThemeStyleProvider });
    const revision = result.current.getPreferenceRevision();

    act(() => result.current.setMode("dark"));
    expect(result.current.mode).toBe("dark");
    expect(result.current.resolvedMode).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.dataset.colorMode).toBe("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");
    expect(localStorage.getItem(COLOR_MODE_STORAGE_KEY)).toBe("dark");
    expect(result.current.getPreferenceRevision()).toBeGreaterThan(revision);

    act(() => result.current.setMode("light"));
    expect(result.current.mode).toBe("light");
    expect(result.current.resolvedMode).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.dataset.colorMode).toBe("light");
    expect(document.documentElement.style.colorScheme).toBe("light");
    expect(localStorage.getItem(COLOR_MODE_STORAGE_KEY)).toBe("light");
  });

  it("paints palette, surface and density in the same setter that updates state", () => {
    const { result } = renderHook(() => useThemePrefs(), { wrapper: ThemeStyleProvider });
    act(() => {
      result.current.setTheme("violet");
      result.current.setAppearance("expressive");
      result.current.setDensity("roomy");
    });
    expect(document.documentElement.dataset.theme).toBe("violet");
    expect(document.documentElement.dataset.appearance).toBe("expressive");
    expect(document.documentElement.dataset.density).toBe("roomy");
    expect(localStorage.getItem(PALETTE_STORAGE_KEY)).toBe("violet");
    expect(localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe("expressive");
    expect(localStorage.getItem(DENSITY_STORAGE_KEY)).toBe("roomy");
  });

  it("follows the OS only while the saved mode is system", () => {
    const system = stubSystemMode(false);
    const { result } = renderHook(() => useThemePrefs(), { wrapper: ThemeStyleProvider });
    act(() => result.current.setMode("system"));
    expect(result.current.resolvedMode).toBe("light");

    act(() => system.setDark(true));
    expect(result.current.resolvedMode).toBe("dark");
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    act(() => result.current.setMode("light"));
    act(() => system.setDark(false));
    act(() => system.setDark(true));
    expect(result.current.resolvedMode).toBe("light");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("adopts account values without counting them as a user edit", () => {
    const { result } = renderHook(() => useThemePrefs(), { wrapper: ThemeStyleProvider });
    const revision = result.current.getPreferenceRevision();
    act(() =>
      result.current.applyPreferences({
        theme: "rose",
        appearance: "subtle",
        density: "roomy",
        mode: "dark",
      }),
    );
    expect(result.current.theme).toBe("rose");
    expect(result.current.mode).toBe("dark");
    expect(result.current.getPreferenceRevision()).toBe(revision);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });
});
