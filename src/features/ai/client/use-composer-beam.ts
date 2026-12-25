"use client";

import * as React from "react";

/** Twenty seconds of rest, not twenty seconds of elapsed wall time. */
export const COMPOSER_BEAM_IDLE_MS = 20_000;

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
 * Show the composer edge immediately while Ask is replying, or after twenty
 * seconds without interaction in an opened conversation. Typing, scrolling
 * and other activity reset that rest period. Disabled/unconfigured Ask stays
 * quiet; changing the draft or conversation changes the quiet-clock key.
 */
export function useComposerBeam({
  frameRef,
  hasConversation,
  replying,
  disabled,
  quietKey,
}: {
  frameRef: React.RefObject<HTMLElement | null>;
  hasConversation: boolean;
  replying: boolean;
  disabled: boolean;
  quietKey: string;
}) {
  const [armed, setArmed] = React.useState({ active: false, quietKey });

  React.useEffect(() => {
    const ownedKey = quietKey;
    // Repeated input must not race the controlled composer's onChange.
    const setBeam = (active: boolean) =>
      setArmed((current) =>
        current.active === active && current.quietKey === ownedKey
          ? current
          : { active, quietKey: ownedKey },
      );

    if (disabled) {
      const timer = window.setTimeout(() => setBeam(false), 0);
      return () => window.clearTimeout(timer);
    }

    // The reply state reads immediately, before this effect arms. Do not let
    // the old idle frame linger for a tick after the last token completes.
    if (replying) {
      const timer = window.setTimeout(() => setBeam(false), 0);
      return () => window.clearTimeout(timer);
    }
    const frame = frameRef.current;
    if (!frame) return;

    let timer = 0;
    const rest = () => {
      setBeam(false);
      if (hasConversation) {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => setBeam(true), COMPOSER_BEAM_IDLE_MS);
      }
    };

    rest();
    const options: AddEventListenerOptions = { capture: true, passive: true };
    for (const event of ACTIVITY_EVENTS) frame.addEventListener(event, rest, options);
    return () => {
      window.clearTimeout(timer);
      for (const event of ACTIVITY_EVENTS) frame.removeEventListener(event, rest, options);
    };
  }, [frameRef, hasConversation, replying, disabled, quietKey]);

  if (disabled) return false;
  return replying || (armed.active && armed.quietKey === quietKey);
}
