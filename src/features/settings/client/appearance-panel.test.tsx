// @vitest-environment jsdom

import { fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeStyleProvider } from "@/components/ui/theme-style-provider";
import { AppearancePanel } from "./appearance-panel";

function installBrowserStubs() {
  window.matchMedia = vi.fn().mockReturnValue({
    matches: false,
    media: "(prefers-color-scheme: dark)",
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }) as unknown as typeof window.matchMedia;
  class ResizeObserverStub {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = ResizeObserverStub as unknown as typeof ResizeObserver;
  if (!globalThis.CSS?.escape) {
    Object.defineProperty(globalThis, "CSS", {
      configurable: true,
      value: { ...(globalThis.CSS ?? {}), escape: (value: string) => value },
    });
  }
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    callback(0);
    return 0;
  });
  vi.stubGlobal("cancelAnimationFrame", vi.fn());
}

describe("AppearancePanel color mode", () => {
  beforeEach(() => {
    installBrowserStubs();
    localStorage.clear();
    const root = document.documentElement;
    root.className = "";
    root.removeAttribute("data-theme");
    root.removeAttribute("data-appearance");
    root.removeAttribute("data-density");
    root.removeAttribute("data-color-mode");
    root.style.removeProperty("color-scheme");
  });

  it("changes from light to dark on the first pointer click", () => {
    const { container } = render(
      <ThemeStyleProvider>
        <AppearancePanel />
      </ThemeStyleProvider>,
    );
    const dark = container.querySelector<HTMLButtonElement>('[data-segment="dark"]');
    const light = container.querySelector<HTMLButtonElement>('[data-segment="light"]');
    expect(dark).not.toBeNull();
    expect(light).not.toBeNull();

    fireEvent.click(dark!);
    expect(dark).toHaveAttribute("aria-checked", "true");
    expect(light).toHaveAttribute("aria-checked", "false");
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(document.documentElement.dataset.colorMode).toBe("dark");
    expect(localStorage.getItem("ssc.theme")).toBe("dark");

    fireEvent.click(light!);
    expect(light).toHaveAttribute("aria-checked", "true");
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(document.documentElement.dataset.colorMode).toBe("light");
    expect(localStorage.getItem("ssc.theme")).toBe("light");
  });

  it("uses the same immediate path for keyboard selection", () => {
    const { container } = render(
      <ThemeStyleProvider>
        <AppearancePanel />
      </ThemeStyleProvider>,
    );
    const group = container.querySelector<HTMLElement>(
      '[role="radiogroup"][aria-label="Color mode"]',
    );
    const dark = container.querySelector<HTMLButtonElement>('[data-segment="dark"]');
    expect(group).not.toBeNull();
    fireEvent.click(dark!);

    fireEvent.keyDown(group!, { key: "Home" });
    expect(container.querySelector<HTMLButtonElement>('[data-segment="light"]')).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(localStorage.getItem("ssc.theme")).toBe("light");
  });
});
