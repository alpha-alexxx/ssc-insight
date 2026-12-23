// @vitest-environment jsdom

import { createRef } from "react";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COMPOSER_BEAM_IDLE_MS, useComposerBeam } from "./use-composer-beam";

describe("useComposerBeam", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("shows immediately on a new chat, then hides on interaction", () => {
    expect(COMPOSER_BEAM_IDLE_MS).toBe(1_500);
    const frame = document.createElement("div");
    const frameRef = createRef<HTMLDivElement>();
    frameRef.current = frame;

    const { result } = renderHook(() =>
      useComposerBeam({ frameRef, hasConversation: false, suppressed: false }),
    );
    act(() => vi.advanceTimersByTime(0));
    expect(result.current).toBe(true);

    act(() => {
      frame.dispatchEvent(new Event("pointerdown"));
    });
    expect(result.current).toBe(false);
  });

  it("waits the short quiet beat in an existing chat and restarts on activity", () => {
    const frame = document.createElement("div");
    const frameRef = createRef<HTMLDivElement>();
    frameRef.current = frame;

    const { result } = renderHook(() =>
      useComposerBeam({ frameRef, hasConversation: true, suppressed: false }),
    );
    expect(result.current).toBe(false);

    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS - 1));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);

    act(() => frame.dispatchEvent(new Event("keydown")));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS - 1));
    expect(result.current).toBe(false);
    act(() => vi.advanceTimersByTime(1));
    expect(result.current).toBe(true);
  });

  it("stays off while Ask is busy and re-arms when work finishes", () => {
    const frame = document.createElement("div");
    const frameRef = createRef<HTMLDivElement>();
    frameRef.current = frame;

    const { result, rerender } = renderHook(
      ({ suppressed }) => useComposerBeam({ frameRef, hasConversation: true, suppressed }),
      { initialProps: { suppressed: true } },
    );
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS * 2));
    expect(result.current).toBe(false);

    rerender({ suppressed: false });
    act(() => vi.advanceTimersByTime(COMPOSER_BEAM_IDLE_MS));
    expect(result.current).toBe(true);
  });
});
