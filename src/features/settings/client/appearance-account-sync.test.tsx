// @vitest-environment jsdom

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeStyleProvider, useThemePrefs } from "@/components/ui/theme-style-provider";
import type { AppearancePreferences } from "@/platform/theme-style";
import { APPEARANCE_SAVE_DEBOUNCE_MS, writePendingAppearance } from "./appearance-sync-state";
import { AppearanceAccountSync } from "./appearance-sync";

const apiMock = vi.hoisted(() => vi.fn());

vi.mock("@/platform/http/browser-api-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/platform/http/browser-api-client")>();
  return { ...actual, api: apiMock };
});

const light: AppearancePreferences = {
  theme: "graphite",
  appearance: "flat",
  density: "compact",
  mode: "light",
};

const dark: AppearancePreferences = { ...light, mode: "dark" };

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function Harness() {
  const { mode, setMode } = useThemePrefs();
  return (
    <>
      <button type="button" onClick={() => setMode("dark")}>
        Dark
      </button>
      <output>{mode}</output>
      <AppearanceAccountSync userId="user-a" />
    </>
  );
}

describe("AppearanceAccountSync", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    localStorage.clear();
    const root = document.documentElement;
    root.className = "";
    root.removeAttribute("data-theme");
    root.removeAttribute("data-appearance");
    root.removeAttribute("data-density");
    root.removeAttribute("data-color-mode");
    root.style.removeProperty("color-scheme");
    window.matchMedia = vi.fn().mockReturnValue({
      matches: false,
      media: "(prefers-color-scheme: dark)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }) as unknown as typeof window.matchMedia;
  });

  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("does not let a delayed account GET revert a mode clicked while it was loading", async () => {
    const response = deferred<{ appearance: AppearancePreferences }>();
    apiMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        return Promise.resolve({ appearance: JSON.parse(String(init.body)) });
      }
      return response.promise;
    });

    render(
      <ThemeStyleProvider>
        <Harness />
      </ThemeStyleProvider>,
    );
    expect(apiMock).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(screen.getByText("dark")).toBeInTheDocument();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("ssc.theme")).toBe("dark");

    await act(async () => response.resolve({ appearance: light }));
    expect(screen.getByText("dark")).toBeInTheDocument();
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    await act(async () => vi.advanceTimersByTimeAsync(APPEARANCE_SAVE_DEBOUNCE_MS));
    const put = apiMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(put).toBeTruthy();
    expect(JSON.parse(String(put?.[1]?.body))).toEqual(dark);
  });

  it("resumes an unfinished local save without reading the older account row", async () => {
    writePendingAppearance("user-a", dark);
    apiMock.mockImplementation((_url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        return Promise.resolve({ appearance: JSON.parse(String(init.body)) });
      }
      throw new Error("GET should not run while a local save is pending");
    });

    render(
      <ThemeStyleProvider>
        <Harness />
      </ThemeStyleProvider>,
    );
    await act(async () => {});
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(apiMock).not.toHaveBeenCalled();

    await act(async () => vi.advanceTimersByTimeAsync(APPEARANCE_SAVE_DEBOUNCE_MS));
    expect(apiMock).toHaveBeenCalledTimes(1);
    expect(apiMock.mock.calls[0]?.[1]?.method).toBe("PUT");
    expect(JSON.parse(String(apiMock.mock.calls[0]?.[1]?.body))).toEqual(dark);
  });
});
