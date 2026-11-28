"use client";

import { useEffect, useState } from "react";

/**
 * True only when `active` has stayed on continuously for `delay` ms.
 *
 * Affordances that respond to a background refetch — a dimmed table, an
 * "Updating…" pill — must never appear for the few hundred milliseconds a
 * fast refetch takes: flipping them on and off is itself a flicker. The
 * flag turns on only once the wait is real and clears the moment the fetch
 * ends, so quick loads pass entirely unnoticed.
 */
export function useSlowFlag(active: boolean, delay = 400): boolean {
  const [slow, setSlow] = useState(false);

  // Clearing happens during render (React re-renders immediately before
  // committing), so a fetch that ends within the delay never flashes the
  // flag on at all.
  if (!active && slow) setSlow(false);

  useEffect(() => {
    if (!active) return;
    // A delayed flag is a timer by definition; the callback runs long after
    // the effect itself.
    const timer = window.setTimeout(() => setSlow(true), delay);
    return () => window.clearTimeout(timer);
  }, [active, delay]);

  return slow;
}
