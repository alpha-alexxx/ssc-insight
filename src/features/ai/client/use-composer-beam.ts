"use client";

import * as React from "react";

/** An opened conversation earns the composer beam after a quiet minute. */
export const COMPOSER_BEAM_IDLE_MS = 60_000;

const ACTIVITY_EVENTS = [
  "pointerdown",
  "touchstart",
  "keydown",
  "wheel",
  "scroll",
  "input",
] as const;

/**
 * Show the prompt beam immediately on an untouched new chat, then only after a
 * quiet minute in an existing conversation. Any real interaction wakes the
 * composer and starts the minute again; streaming and other work suppress it.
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
    if (suppressed) {
      const timer = window.setTimeout(() => setArmed({ active: false, hasConversation }), 0);
      return () => window.clearTimeout(timer);
    }
    const frame = frameRef.current;
    if (!frame) return;

    let timer = 0;
    const arm = (delay: number) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setArmed({ active: true, hasConversation }), delay);
    };
    const wake = () => {
      window.clearTimeout(timer);
      setArmed({ active: false, hasConversation });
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
