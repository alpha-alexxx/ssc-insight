"use client";

import * as React from "react";

/** An opened conversation earns the composer beam after a short quiet beat. */
export const COMPOSER_BEAM_IDLE_MS = 1_500;

const ACTIVITY_EVENTS = [
  "pointerdown",
  "touchstart",
  "keydown",
  "wheel",
  "scroll",
  "paste",
  "drop",
] as const;

/**
 * Show the prompt beam immediately on an untouched new chat, then after a short
 * quiet beat in an existing conversation. Any real interaction wakes the
 * composer and starts the beat again; streaming and other work suppress it.
 */
export function useComposerBeam({
  frameRef,
  hasConversation,
  suppressed,
}: {
  frameRef: React.RefObject<HTMLElement | null>;
  hasConversation: boolean;
  suppressed: boolean;
}) {
  const [armed, setArmed] = React.useState({ active: false, hasConversation });

  React.useEffect(() => {
    // Keep the same state object when nothing actually changed. Typing fires
    // repeated capture-phase key events; forcing a re-render on each one can
    // race the composer's controlled input before its onChange settles.
    const setBeam = (active: boolean) =>
      setArmed((current) =>
        current.active === active && current.hasConversation === hasConversation
          ? current
          : { active, hasConversation },
      );

    if (suppressed) {
      const timer = window.setTimeout(() => setBeam(false), 0);
      return () => window.clearTimeout(timer);
    }
    const frame = frameRef.current;
    if (!frame) return;

    let timer = 0;
    const arm = (delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setBeam(true), delay);
    };
    const wake = () => {
      window.clearTimeout(timer);
      setBeam(false);
      arm(COMPOSER_BEAM_IDLE_MS);
    };

    arm(hasConversation ? COMPOSER_BEAM_IDLE_MS : 0);
    const options: AddEventListenerOptions = { capture: true, passive: true };
    for (const event of ACTIVITY_EVENTS) frame.addEventListener(event, wake, options);
    return () => {
      window.clearTimeout(timer);
      for (const event of ACTIVITY_EVENTS) frame.removeEventListener(event, wake, options);
    };
  }, [frameRef, hasConversation, suppressed]);

  return !suppressed && armed.active && armed.hasConversation === hasConversation;
}
