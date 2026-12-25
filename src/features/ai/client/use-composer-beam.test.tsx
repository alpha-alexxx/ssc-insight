// @vitest-environment jsdom

import { createRef } from "react";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPOSER_BEAM_IDLE_MS, useComposerBeam } from "./use-composer-beam";

const options = (overrides: Partial<Parameters<typeof useComposerBeam>[0]> = {}) => ({
  frameRef: createRef<HTMLDivElement>(),
  hasConversation: true,
  replying: false,
  disabled: false,
  quietKey: "chat:new",
  ...overrides,
});

describe("useComposerBeam", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows after twenty seconds of rest, never on an empty new chat", () => {
    expect(COMPOSER_BEAM_IDLE_MS).toBe(20_000);
    const frame = document.createElement("div");
    const frameRef = { current: frame };
    const { result, rerender } = renderHook(
      ({ hasConversation, quietKey }) =>
        useComposerBeam(options({ frameRef, hasConversation, quietKey })),
      { initialProps: { hasConversation: false, quietKey: "chat:new" } },
    );
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS));
    expect(result.current).toBe(false);

    rerender({ hasConversation: true, quietKey: "chat:opened" });
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS - 1));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });

  it("restarts the rest period on activity and on draft changes", () => {
    const frame = document.createElement("div");
    const frameRef = { current: frame };
    const { result, rerender } = renderHook(
      (quietKey: string) => useComposerBeam(options({ frameRef, quietKey })),
      { initialProps: "chat:opened" },
    );
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS));
    expect(result.current).toBe(true);
    act(() => frame.dispatchEvent(new Event("keydown")));
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS - 1));
    expect(result.current).toBe(false);
    rerender("chat:opened:draft");
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS - 1));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });

  it("replays immediately while replying and stays off when unavailable", () => {
    const frame = document.createElement("div");
    const frameRef = { current: frame };
    const { result, rerender } = renderHook(
      ({ replying, disabled }) =>
        useComposerBeam(options({ frameRef, quietKey: "chat", replying, disabled })),
      { initialProps: { replying: true, disabled: false } },
    );
    expect(result.current).toBe(true);
    rerender({ replying: false, disabled: false });
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS));
    expect(result.current).toBe(true);
    rerender({ replying: false, disabled: true });
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS + 1));
    expect(result.current).toBe(false);
    rerender({ replying: true, disabled: true });
    expect(result.current).toBe(false);
  });
});
