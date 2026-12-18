"use client";

/* ─────────────────────────────────────────────────────────
 * SAND AWAY: wind takes it, grain by grain
 *
 * One call on any element: `await sandAway(element)`. A front
 * crosses it from the left and every grain it reaches lifts and
 * blows back behind it, carrying the picture's real colours, until
 * nothing is left. The promise resolves and your code removes the
 * item the way it already does. `undoAway(element)` blows it back
 * together, for your own Undo.
 *
 * The everyday removal: about a second on a picture, 0.6s on a row.
 *
 * Nothing about your app is taken over: no list, no toast, no
 * timer, no API. Pictures (an <img>, <canvas> or <video>, or an
 * element holding one) are drawn grain by grain from their real
 * pixels in a layer over the page while the element itself is
 * hidden in place; anything else, or a picture from another
 * origin without CORS, keeps its own element behind a moving
 * mask with grains in its own colours.
 * ───────────────────────────────────────────────────────── */

import { isAway, playAway, undoAway, type AwayOptions } from "./image-grains";

export type { AwayOptions };
export { isAway, undoAway };

/** Removes the element. Resolves true once it has gone (it stays hidden in place until you remove it), or false if undoAway brought it back first. */
export function sandAway(
  element: HTMLElement | null | undefined,
  options?: AwayOptions,
): Promise<boolean> {
  return playAway(element, "sand", options);
}
